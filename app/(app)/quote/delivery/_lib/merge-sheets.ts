// 이력관리 + 엑셀 합쳐 보기.
// 같은 견적번호는 이력관리 내용을 쓴다 (이력관리가 최신, 담당자가 고치는 곳).
// 이력관리에 없는 견적·견적번호가 빈 줄만 엑셀에서 더한다 (fromExcel 표시).
// 같은 견적인데 내용이 다르면 diffs 로 알려 준다.

import type { ParsedSheet } from "./excel";
import type { OrderRow } from "./types";

/** 엑셀 줄 번호를 이력관리 줄 번호와 겹치지 않게 미는 값 (견적번호 없는 줄의 열쇠가 row-번호라서) */
export const EXCEL_ROW_OFFSET = 1_000_000;

export type MergeDiff = { quoteNo: string; apartment: string; field: string; history: string; excel: string };

export type Merged = {
  sheet: ParsedSheet;
  /** 엑셀에서 더한 줄 */
  added: number;
  /** 이력관리에 이미 있어 건너뛴 엑셀 줄 */
  skipped: number;
  /** 엑셀에 발주 칸이 있을 때 발주 안 된 줄 (이력관리도 발주된 건만이라 뺀다) */
  notOrdered: number;
  diffs: MergeDiff[];
};

const FIELDS: { key: keyof OrderRow; label: string }[] = [
  { key: "apartment", label: "아파트" },
  { key: "address", label: "상세주소" },
  { key: "item", label: "품목" },
  { key: "bags", label: "수량" },
  { key: "unloadMethod", label: "하차" },
];

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

export function mergeSheets(history: ParsedSheet, excel: ParsedSheet): Merged {
  const byQuote = new Map<string, OrderRow[]>();
  for (const r of history.rows) if (r.quoteNo) byQuote.set(r.quoteNo, [...(byQuote.get(r.quoteNo) ?? []), r]);

  const added: OrderRow[] = [];
  const diffs: MergeDiff[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let notOrdered = 0;
  for (const r of excel.rows) {
    if (excel.hasOrderedMarks && !r.ordered) {
      notOrdered++;
      continue;
    }
    const same = r.quoteNo ? byQuote.get(r.quoteNo) : undefined;
    if (!same) {
      added.push({ ...r, row: r.row + EXCEL_ROW_OFFSET, fromExcel: true });
      continue;
    }
    skipped++;
    // 한 견적에 품목이 여러 줄이면 같은 품목 줄끼리 비교한다
    const h = same.find((x) => norm(x.item) === norm(r.item)) ?? same[0];
    for (const f of FIELDS) {
      const a = norm(h[f.key]);
      const b = norm(r[f.key]);
      const id = `${r.quoteNo}|${f.key}|${b}`;
      if (a !== b && b && !seen.has(id)) {
        seen.add(id);
        diffs.push({ quoteNo: r.quoteNo, apartment: h.apartment, field: f.label, history: a || "(비어 있음)", excel: b });
      }
    }
  }

  return {
    sheet: {
      ...history,
      sheetName: `${history.sheetName} + ${excel.sheetName}`,
      rows: [...history.rows, ...added],
      hasOrderedMarks: false,
      deliveryDateColumn: history.deliveryDateColumn ?? excel.deliveryDateColumn,
      timeColumn: history.timeColumn ?? excel.timeColumn,
      missingColumns: [],
    },
    added: added.length,
    skipped,
    notOrdered,
    diffs,
  };
}
