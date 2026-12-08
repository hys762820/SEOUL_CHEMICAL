// 회사 접수내역 CSV·엑셀(.xlsx) 을 DB 함수 quote_import_receipts 가 받는 모양으로 바꾼다.

import { parseCsv } from "./csv";
import { formatPhone, parseCount, parseDateInput, phoneDigits } from "./format";
import type { UnloadMethod } from "./receipt";

export type ImportRow = {
  row: number;
  source_ref: string;
  quote_no: string;
  quote_date: string | null;
  quote_seq: number | null;
  receipt_date: string;
  apartment_name: string;
  contact_name: string | null;
  mobile: string | null;
  office_phone: string | null;
  fax: string | null;
  email: string | null;
  sido: string | null;
  sigungu: string | null;
  district: string | null;
  address_detail: string | null;
  is_quoted: boolean;
  is_ordered: boolean;
  unload_method: UnloadMethod | null;
  floor_info: string | null;
  underground_truck_fee: number | null;
  delivery_fee: number | null;
  payment_terms: string | null;
  special_note: string | null;
  memo: string | null;
  product_name: string | null;
  spec_kg: number | null;
  spec_text: string | null;
  qty: number | null;
  unit_price: number | null;
  price_is_temp: boolean;
};

export type ParsedFile = {
  rows: ImportRow[];
  /** 가져오지 못하는 줄과 이유 */
  skipped: { row: number; reason: string }[];
  /** 품목이나 수량이 비어 있는 줄 */
  incompleteRows: number[];
  /** 견적번호가 앞줄과 겹쳐 '(중복)'을 붙인 줄 */
  duplicateRows: number[];
};

const MAX_ROWS = 5000;
const UNLOAD: Record<string, UnloadMethod> = { 수작업: "manual", 지게차: "forklift", 직상: "direct", 택배: "parcel" };

/** UTF-8 이 아니면 한글 엑셀의 기본 저장 형식(CP949)으로 읽는다. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

export function parseReceiptCsv(text: string, priceIsTemp: boolean): ParsedFile {
  return parseReceiptTable(parseCsv(text), priceIsTemp);
}

/** 칸 글자의 표(첫 줄부터 차례로). CSV 와 엑셀(.xlsx) 모두 이 모양으로 바꾼 뒤 읽는다. */
export function parseReceiptTable(table: string[][], priceIsTemp: boolean): ParsedFile {
  const squash = (value: string) => value.replace(/\s/g, "");
  const head = table.slice(0, 30).findIndex((r) => r.some((c) => squash(c) === "견적번호"));
  if (head < 0) throw new Error("'견적번호' 열이 있는 머리글 줄을 찾지 못했습니다.");

  // 회사 접수내역 양식은 '아파트명' 열이다. B2B 거래처를 받으면서 화면 이름을 '거래처명'으로 바꿔(2026-12-07), 그 이름의 열도 같은 칸으로 읽는다.
  const names = table[head].map(squash).map((name) => (name === "거래처명" ? "아파트명" : name));
  for (const required of ["견적번호", "접수일", "아파트명"]) {
    if (!names.includes(required)) throw new Error(`'${required === "아파트명" ? "아파트명(거래처명)" : required}' 열이 없습니다.`);
  }

  const result: ParsedFile = { rows: [], skipped: [], incompleteRows: [], duplicateRows: [] };
  const seen = new Map<string, number>();

  table.slice(head + 1).forEach((cells, offset) => {
    if (cells.every((c) => !c.trim())) return;
    const row = head + offset + 2;
    const get = (name: string) => cells[names.indexOf(name)]?.trim() || null;
    const notes: string[] = [];

    const originalNo = get("견적번호");
    const receiptDate = parseDateInput(get("접수일") ?? "");
    const apartment = get("아파트명");
    // 견적번호가 중복인지는 건너뛰는 줄까지 포함해 센다. 다시 가져와도 같은 값이 되게 한다.
    const nth = originalNo ? (seen.get(originalNo) ?? 0) + 1 : 0;
    if (originalNo) seen.set(originalNo, nth);

    const missing = [!originalNo && "견적번호", !receiptDate && "접수일", !apartment && "거래처명"].filter(Boolean);
    if (!originalNo || !receiptDate || !apartment) {
      result.skipped.push({ row, reason: `${missing.join(", ")} 없음` });
      return;
    }
    if (nth > 1) result.duplicateRows.push(row);

    const phone = (name: string) => {
      const raw = get(name);
      if (!raw) return null;
      const first = raw.split(/[,/~\n]/)[0].trim();
      if (/^[\d\s()+-]+$/.test(first) && phoneDigits(first).length >= 8) return formatPhone(first);
      notes.push(`${name} 원본: ${raw}`);
      return null;
    };
    const amount = (name: string, text = get(name)) => {
      const raw = text;
      const value = parseCount(raw ?? "");
      if (value === null || value <= 2_000_000_000) return value;
      notes.push(`${name} 원본: ${raw}`);
      return null;
    };
    const checked = (name: string) => /^(true|o|y|v|✓|✔|1|체크|완료)$/i.test(get(name) ?? "");

    const unload = get("수작업,지게차");
    const method = unload ? (UNLOAD[unload] ?? null) : null;
    if (unload && !method) notes.push(`하차방식 원본: ${unload}`);

    const product = get("품목");
    const spec = get("규격(kg)");
    const specKg = spec && /^\d+(\.\d{1,2})?$/.test(spec) && Number(spec) > 0 && Number(spec) < 1_000_000 ? Number(spec) : null;
    const qtyValue = amount("주문수량(포)");
    const qty = qtyValue && qtyValue > 0 ? qtyValue : null;
    if (!product || qty === null) result.incompleteRows.push(row);

    const [sido = null, sigungu = null, ...rest] = (get("주소(도-시-구)") ?? "").split(/\s+/).filter(Boolean);
    const number = originalNo.match(/^(\d{6})-(\d{1,6})$/);
    const quoteDate = number ? parseDateInput(number[1]) : null;
    const suffix = nth > 2 ? ` (중복${nth - 1})` : nth === 2 ? " (중복)" : "";

    // 단가 칸은 '10,700 (임의단가)'·'10,700원'처럼 글이 붙어 올 때가 있다(이 앱에서 내보낸 엑셀도 이렇게 보인다).
    // 붙은 글을 떼고 숫자만 읽는다. '임의단가'가 적혀 있으면 그 줄은 임의단가로 표시한다.
    const rawPrice = get("단가(포)");
    const markedTemp = /임의\s*단가/.test(rawPrice ?? "");
    const price = rawPrice?.replace(/\(?\s*임의\s*단가\s*\)?/g, "").replace(/원\s*$/, "").trim() || null;

    const values = {
      mobile: phone("핸드폰"),
      office_phone: phone("사무실번호"),
      fax: phone("팩스"),
      underground_truck_fee: amount("지하독차"),
      delivery_fee: amount("배송료"),
      unit_price: amount("단가(포)", price),
    };

    result.rows.push({
      row,
      source_ref: `excel:${originalNo}${nth > 1 ? `#${nth}` : ""}`,
      quote_no: originalNo + suffix,
      quote_date: quoteDate,
      quote_seq: quoteDate && number && Number(number[2]) > 0 ? Number(number[2]) : null,
      receipt_date: receiptDate,
      apartment_name: apartment,
      contact_name: get("담당자"),
      email: get("이메일"),
      sido,
      sigungu,
      district: rest.join(" ") || null,
      address_detail: get("상세주소"),
      is_quoted: checked("견적"),
      is_ordered: checked("발주"),
      unload_method: method,
      floor_info: get("지상/지하"),
      payment_terms: get("결제일"),
      special_note: get("특이사항"),
      product_name: product,
      spec_kg: specKg,
      spec_text: specKg === null ? spec : null,
      qty,
      price_is_temp: (priceIsTemp || markedTemp) && values.unit_price !== null,
      ...values,
      memo: [get("비고"), ...notes].filter(Boolean).join(" / ") || null,
    });
  });

  if (result.rows.length > MAX_ROWS) throw new Error(`한 번에 ${MAX_ROWS}건까지 가져올 수 있습니다.`);
  // 접수일이 이른 것부터 넣어 최근 정보가 거래처에 남게 한다. 같은 날은 파일 순서를 지킨다.
  result.rows.sort((a, b) => a.receipt_date.localeCompare(b.receipt_date) || a.row - b.row);
  return result;
}
