// 접수 이력 화면과 내보내기가 함께 쓰는 검색 조건과 표시 값

import { parseDateInput, phoneDigits, withCommas } from "./format";
import { UNLOAD_METHODS, type UnloadMethod } from "./receipt";
import type { Cell, Sheet } from "./xlsx";

export const PAGE_SIZE = 50;
export const SOURCE_LABEL = { dashboard: "대시보드 입력", excel: "엑셀 이관", sample: "샘플" } as const;

export const FILTER_KEYS = ["q", "from", "to", "product", "spec", "quoted", "ordered", "payment", "contact", "region", "source"] as const;
export type Filters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;

export type ReceiptRecord = {
  id: number;
  customer_id: number;
  quote_no: string;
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
  source: keyof typeof SOURCE_LABEL;
  edited_at: string | null;
  items: {
    line_no: number;
    product_name: string;
    spec_kg: number | null;
    spec_text: string | null;
    qty: number | null;
    unit_price: number | null;
    price_is_temp: boolean;
  }[];
};

export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const filters: Filters = {};
  for (const key of FILTER_KEYS) {
    const raw = params[key];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100);
    if (value) filters[key] = value;
  }
  return filters;
}

export function specLabel(item: ReceiptRecord["items"][number]): string {
  return item.spec_kg !== null ? `${item.spec_kg}kg` : (item.spec_text ?? "");
}

export function amountOf(item: ReceiptRecord["items"][number]): number | null {
  return item.qty !== null && item.unit_price !== null ? item.qty * item.unit_price : null;
}

const regionOf = (r: ReceiptRecord) => [r.sido, r.sigungu].filter(Boolean).join(" ");

/** 통합 검색에서 찾는 말들. 띄어쓰기는 무시한다. */
function searchText(r: ReceiptRecord): string {
  const numbers = (value: number | null) => (value === null ? [] : [String(value), withCommas(String(value))]);
  const phones = [r.mobile, r.office_phone, r.fax].flatMap((phone) => (phone ? [phone, phoneDigits(phone)] : []));
  return [
    r.quote_no,
    r.receipt_date,
    r.apartment_name,
    regionOf(r),
    r.district,
    r.address_detail,
    r.contact_name,
    ...phones,
    r.email,
    r.payment_terms,
    r.special_note,
    r.memo,
    r.floor_info,
    r.unload_method && UNLOAD_METHODS[r.unload_method],
    SOURCE_LABEL[r.source],
    ...r.items.flatMap((item) => [item.product_name, specLabel(item), ...numbers(item.qty), ...numbers(item.unit_price), ...numbers(amountOf(item))]),
  ]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase().replace(/\s+/g, ""))
    // 한 낱말이 두 칸에 걸쳐 맞지 않게 칸 사이를 띄운다.
    .join("\n");
}

/** 조건을 모두 만족하는 접수. 검색어는 띄어 쓴 낱말이 모두 있어야 한다. 순서는 그대로 둔다. */
export function filterReceipts(records: ReceiptRecord[], filters: Filters): ReceiptRecord[] {
  const from = parseDateInput(filters.from ?? "");
  const to = parseDateInput(filters.to ?? "");
  const words = (filters.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const checked = (value: boolean, wanted?: string) => (wanted === "yes" ? value : wanted === "no" ? !value : true);

  return records.filter((r) => {
    if (from && r.receipt_date < from) return false;
    if (to && r.receipt_date > to) return false;
    if (!checked(r.is_quoted, filters.quoted) || !checked(r.is_ordered, filters.ordered)) return false;
    if (filters.payment && r.payment_terms !== filters.payment) return false;
    if (filters.contact && r.contact_name !== filters.contact) return false;
    if (filters.region && regionOf(r) !== filters.region) return false;
    if (filters.source && r.source !== filters.source) return false;
    // 품목과 규격은 같은 품목 줄에서 함께 맞아야 한다.
    if (
      (filters.product || filters.spec) &&
      !r.items.some((i) => (!filters.product || i.product_name === filters.product) && (!filters.spec || specLabel(i) === filters.spec))
    ) {
      return false;
    }
    if (words.length === 0) return true;
    const text = searchText(r);
    return words.every((word) => text.includes(word));
  });
}

/**
 * 진행 단계 바로가기. 새 조건이 아니라 발송·발주 조건을 한 번에 맞추는 묶음이다.
 * 발주 확정은 발송한 뒤에만 체크되므로 발송 조건을 따로 걸지 않는다.
 */
export const STAGES = [
  { key: "toQuote", label: "견적 대기", note: "견적서를 아직 보내지 않은 접수", quoted: "no", ordered: "" },
  { key: "toOrder", label: "발주 대기", note: "견적서를 보냈고 발주를 기다리는 접수", quoted: "yes", ordered: "no" },
  { key: "ordered", label: "발주 확정", note: "발주가 확정된 접수", quoted: "", ordered: "yes" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];

/** 발주 대기가 이 날수 이상이면 다시 연락할 접수로 강조한다. 발송일을 따로 저장하지 않아 접수일부터 센다. */
export const LONG_WAIT_DAYS = 7;

/** 발주 대기 중인 접수가 접수일부터 며칠 지났는지. 발주 대기가 아니면 null */
export function waitingDays(r: ReceiptRecord, today: string): number | null {
  if (!r.is_quoted || r.is_ordered) return null;
  const days = Math.round((Date.parse(today) - Date.parse(r.receipt_date)) / 86_400_000);
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

export type StageCounts = Record<StageKey, number> & { longWait: number };

/** 발송·발주를 뺀 나머지 조건으로 거른 뒤 단계마다 센다. 단계 버튼을 눌러도 다른 단계의 건수가 보인다. */
export function stageCounts(records: ReceiptRecord[], filters: Filters, today: string): StageCounts {
  const base = filterReceipts(records, { ...filters, quoted: undefined, ordered: undefined });
  const counts: StageCounts = { toQuote: 0, toOrder: 0, ordered: 0, longWait: 0 };
  for (const r of base) {
    if (r.is_ordered) counts.ordered += 1;
    else if (r.is_quoted) {
      counts.toOrder += 1;
      if ((waitingDays(r, today) ?? 0) >= LONG_WAIT_DAYS) counts.longWait += 1;
    } else counts.toQuote += 1;
  }
  return counts;
}

export type FilterOptions =Record<"products" | "specs" | "payments" | "contacts" | "regions", string[]>;

/** 고르는 칸에 보여 줄 값. 이력에 실제로 있는 것만 담는다. */
export function filterOptions(records: ReceiptRecord[]): FilterOptions {
  const list = (values: (string | null)[]) =>
    [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  const items = records.flatMap((r) => r.items);
  return {
    products: list(items.map((i) => i.product_name)),
    specs: list(items.map(specLabel)),
    payments: list(records.map((r) => r.payment_terms)),
    contacts: list(records.map((r) => r.contact_name)),
    regions: list(records.map(regionOf)),
  };
}

/** 엑셀 내보내기. 품목 한 줄이 시트의 한 줄이다. */
export function receiptsSheet(records: ReceiptRecord[]): Sheet {
  const header = [
    "견적", "발주", "견적번호", "접수일", "담당자", "품목", "규격(kg)", "주문수량(포)", "단가(포)", "금액",
    "아파트명", "핸드폰", "사무실번호", "팩스", "이메일", "주소(도-시-구)", "상세주소", "하차방식", "지상/지하",
    "지하독차", "배송료", "결제일", "특이사항", "비고", "출처",
  ];
  const text = (value: string | null | undefined): Cell => ({ value: value ?? null, style: "text" });
  const number = (value: number | null | undefined): Cell => ({ value: value ?? null, style: "number" });
  const lines = records.flatMap((r) =>
    (r.items.length > 0 ? r.items : [null]).map((item): Cell[] => [
      text(r.is_quoted ? "O" : ""),
      text(r.is_ordered ? "O" : ""),
      text(r.quote_no),
      text(r.receipt_date),
      text(r.contact_name),
      text(item?.product_name),
      item && item.spec_kg !== null ? number(item.spec_kg) : text(item?.spec_text),
      number(item?.qty),
      // 임의단가는 같은 칸에 표시한다. 값은 숫자 그대로라 계산할 수 있다.
      item?.price_is_temp ? { value: item.unit_price, style: "tempPrice" } : number(item?.unit_price),
      number(item ? amountOf(item) : null),
      text(r.apartment_name),
      text(r.mobile),
      text(r.office_phone),
      text(r.fax),
      text(r.email),
      text([r.sido, r.sigungu, r.district].filter(Boolean).join(" ")),
      text(r.address_detail),
      text(r.unload_method ? UNLOAD_METHODS[r.unload_method] : ""),
      text(r.floor_info),
      number(r.underground_truck_fee),
      number(r.delivery_fee),
      text(r.payment_terms),
      text(r.special_note),
      text(r.memo),
      text(SOURCE_LABEL[r.source]),
    ]),
  );
  return {
    name: "접수 이력",
    rows: [header.map((value): Cell => ({ value, style: "header" })), ...lines],
    widths: [6, 6, 14, 12, 10, 20, 9, 10, 18, 12, 30, 15, 15, 15, 18, 20, 36, 9, 11, 10, 10, 16, 30, 30, 12],
  };
}
