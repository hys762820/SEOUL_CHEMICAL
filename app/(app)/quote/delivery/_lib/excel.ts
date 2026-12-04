// 서버에서만 쓴다 (actions.ts). exceljs 는 브라우저로 보내지 않는다.
import ExcelJS from "exceljs";
import type { OrderRow } from "./types";
import { toNumber, unitKgOf } from "./unit";

export { unitKgOf };

// 접수내역 엑셀(구글 시트에서 받은 .xlsx)을 읽는다.
// 칸 위치가 아니라 머리글 이름으로 찾는다. 회사가 칸을 추가하거나 순서를 바꿔도 이름만 같으면 읽힌다.
// 새 양식 머리글 순서: 견적번호 · 접수일 · 발주일 · 납품요청일 · 배송 희망 시간 · 아파트명 · 배송지 담당자 · 배송지 휴대폰 ·
//   배송지 사무실번호 · 주소(도-시-구) · 상세주소 · 품목 · 규격(포당 무게) · 주문수량 · 수작업,지게차 · 지상/지하 · 특이사항 (+ 비고)
// 연락처는 배송지 담당자·휴대폰·사무실번호 세 칸만 읽는다. 팩스·이메일·단가 칸은 읽지 않는다.

const COLUMNS = {
  // '발주' 칸은 이름이 정확히 같을 때만 ('발주일'과 헷갈리지 않게)
  ordered: ["발주"],
  quoteNo: ["견적번호"],
  receivedAt: ["접수일"],
  orderedAt: ["발주일", "발주일자"],
  // 확정된 배송일. 회사 배차 시트의 '납품 요청일' 등 (2차 미팅: 날짜가 적힌 건은 그날 간다)
  deliveryDate: ["납품요청일", "배송확정일", "확정배송일", "배송일", "배차일", "납품일", "출고일"],
  // 전화로 약속한 배송 시간 (예: 10:00~12:00, 오전, 14시까지). 칸이 없으면 메모에서 읽는다.
  timeText: ["약속시간", "배송시간대", "배송시간", "도착시간", "납품시간", "하차시간대", "배송희망시간", "시간대"],
  item: ["품목"],
  unit: ["규격", "규격(포당무게)"],
  bags: ["주문수량", "수량"],
  apartment: ["아파트명", "납품처"],
  contactName: ["배송지담당자", "현장담당자"],
  contactMobile: ["배송지휴대폰", "배송지핸드폰", "현장휴대폰"],
  contactOffice: ["배송지사무실번호", "배송지사무실전화", "현장사무실번호"],
  regionText: ["주소(도-시-구)", "주소"],
  address: ["상세주소"],
  unloadMethod: ["수작업,지게차", "하차방식"],
  unloadPlace: ["지상/지하"],
  specialNote: ["특이사항"],
  remark: ["비고"],
} as const;

type Key = keyof typeof COLUMNS;

const clean = (s: string) => s.replace(/\s+/g, "").replace(/\(.*?\)/g, "");

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v).trim();
}


/** "2026. 9. 1." / "2026-09-01" / 날짜 → "2026-09-01" */
function toDate(v: ExcelJS.CellValue): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = cellText(v).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
}

/** 시간 칸: 구글 시트의 시각은 1899-12-30 날짜로 들어온다 (UTC 기준 시·분) */
function timeCell(v: ExcelJS.CellValue): string {
  if (v instanceof Date) return `${String(v.getUTCHours()).padStart(2, "0")}:${String(v.getUTCMinutes()).padStart(2, "0")}`;
  if (typeof v === "number" && v > 0 && v < 1) {
    const m = Math.round(v * 1440);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }
  if (v && typeof v === "object" && "result" in v) return timeCell(v.result as ExcelJS.CellValue);
  return cellText(v);
}

/** 발주 칸: 구글 시트 체크박스는 TRUE/FALSE, 사람이 쓰면 ✓, O, 발주 등 */
function isChecked(v: ExcelJS.CellValue): boolean {
  if (v === true) return true;
  const t = cellText(v).toUpperCase();
  return ["TRUE", "✓", "✔", "V", "O", "Y", "1", "발주", "완료"].includes(t);
}

export type ParsedSheet = {
  sheetName: string;
  rows: OrderRow[];
  /** 발주 칸에 체크된 줄이 하나라도 있는지 */
  hasOrderedMarks: boolean;
  /** 못 찾은 머리글 */
  missingColumns: string[];
  /** 확정 배송일 칸 이름 (없으면 null) */
  deliveryDateColumn: string | null;
  /** 약속 시간 칸 이름 (없으면 null) */
  timeColumn: string | null;
};

export async function parseReceiptWorkbook(data: ArrayBuffer): Promise<ParsedSheet> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);

  // "견적번호"와 "상세주소" 머리글이 있는 시트를 찾는다.
  for (const ws of wb.worksheets) {
    let headerRow = 0;
    const colOf: Partial<Record<Key, number>> = {};
    for (let r = 1; r <= Math.min(ws.rowCount, 20) && !headerRow; r++) {
      const texts: string[] = [];
      ws.getRow(r).eachCell({ includeEmpty: true }, (cell, col) => (texts[col] = clean(cellText(cell.value))));
      if (!texts.includes("견적번호")) continue;
      headerRow = r;
      for (const key of Object.keys(COLUMNS) as Key[]) {
        for (const name of COLUMNS[key]) {
          // 정확히 같은 이름을 먼저, 없으면 앞부분이 같은 이름 ("규격(kg)" → "규격")
          let col = texts.findIndex((t) => t === clean(name));
          if (col < 0 && key !== "ordered") col = texts.findIndex((t) => t?.startsWith(clean(name)));
          if (col > 0 && !Object.values(colOf).includes(col)) {
            colOf[key] = col;
            break;
          }
        }
      }
    }
    if (!headerRow) continue;

    const rows: OrderRow[] = [];
    let hasOrderedMarks = false;
    // '발주' 칸이 없고 '발주일' 칸이 있으면: 발주일이 적힌 줄 = 발주된 건
    const orderedByDate = !colOf.ordered && !!colOf.orderedAt;
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const get = (k: Key) => (colOf[k] ? row.getCell(colOf[k]!).value : null);
      const quoteNo = cellText(get("quoteNo"));
      const apartment = cellText(get("apartment"));
      if (!quoteNo && !apartment) continue;
      const unitRaw = cellText(get("unit"));
      const orderedAt = toDate(get("orderedAt"));
      const ordered = orderedByDate ? !!orderedAt : isChecked(get("ordered"));
      if (ordered) hasOrderedMarks = true;
      rows.push({
        row: r,
        quoteNo,
        receivedAt: toDate(get("receivedAt")),
        orderedAt,
        deliveryDate: toDate(get("deliveryDate")),
        timeText: timeCell(get("timeText")),
        item: cellText(get("item")),
        unitRaw,
        unitKg: unitKgOf(unitRaw),
        bags: toNumber(cellText(get("bags"))),
        apartment,
        regionText: cellText(get("regionText")),
        address: cellText(get("address")),
        unloadMethod: cellText(get("unloadMethod")),
        unloadPlace: cellText(get("unloadPlace")),
        specialNote: cellText(get("specialNote")),
        remark: cellText(get("remark")),
        ordered,
        contactName: cellText(get("contactName")),
        contactMobile: cellText(get("contactMobile")),
        contactOffice: cellText(get("contactOffice")),
      });
    }
    const required: Key[] = ["quoteNo", "item", "unit", "bags", "apartment", "address"];
    const missingColumns = required.filter((k) => !colOf[k]).map((k) => COLUMNS[k][0]);
    const deliveryDateColumn = colOf.deliveryDate ? cellText(ws.getRow(headerRow).getCell(colOf.deliveryDate).value).replace(/\s+/g, "") : null;
    const timeColumn = colOf.timeText ? cellText(ws.getRow(headerRow).getCell(colOf.timeText).value).replace(/\s+/g, "") : null;
    return { sheetName: ws.name, rows, hasOrderedMarks, missingColumns, deliveryDateColumn, timeColumn };
  }
  throw new Error("'견적번호' 머리글이 있는 시트를 찾지 못했습니다. 접수내역 파일이 맞는지 확인해 주세요.");
}
