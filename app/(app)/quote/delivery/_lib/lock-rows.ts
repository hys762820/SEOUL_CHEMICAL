// 확정 운행의 곳을 어느 보기에서든 보여 주기 (2026-12-08).
// 확정 운행은 견적번호만 저장한다. 그래서 엑셀로 확정한 뒤 이력관리로 보면(또는 반대) 그 곳을 못 찾아
// '확정한 운행에 들어 있던 곳이 없다'가 떴다. 이제
// - 엑셀에서 가져와 확정한 곳은 그 엑셀 줄을 DB(quote_delivery_lock_rows)에 따로 남기고 (excelRowsToSave)
// - 지금 보기에 없는 확정 곳은 다른 쪽에서 가져와 붙인다 (borrowLocked):
//   이력관리로 볼 때 → 남겨 둔 엑셀 줄 ('엑셀에서 가져옴')
//   엑셀로 볼 때 → 이력관리 줄, 없으면 남겨 둔 엑셀 줄 ('이력관리에서 가져옴' / '엑셀에서 가져옴')
// 좌표는 남기지 않는다 (주소로 다시 찾음).

import type { ParsedSheet } from "./excel";
import { EXCEL_ROW_OFFSET } from "./merge-sheets";
import type { OrderRow } from "./types";

/** 견적번호 → 그 견적의 엑셀 줄들 */
export type LockRows = Record<string, OrderRow[]>;

export type SheetSource = "excel" | "history" | "merged";

/** 가져온 줄의 줄 번호를 지금 보기의 줄 번호와 겹치지 않게 미는 값 */
const BORROW_EXCEL_OFFSET = 2 * EXCEL_ROW_OFFSET;
const BORROW_HISTORY_OFFSET = 3 * EXCEL_ROW_OFFSET;

/** 저장할 때는 보기 표시(합쳐 보기·가져옴)를 떼고 엑셀 원래 줄 번호로 */
function plain(r: OrderRow): OrderRow {
  const { fromExcel, borrowed, ...rest } = r;
  void borrowed;
  return { ...rest, row: fromExcel ? r.row - EXCEL_ROW_OFFSET : r.row };
}

const sameRows = (a: OrderRow[] | undefined, b: OrderRow[]) => !!a && JSON.stringify(a) === JSON.stringify(b);

/**
 * 지금 보기에서 확정 운행에 든 엑셀 줄 중 아직 안 남긴(또는 바뀐) 것.
 * 엑셀만 보기는 모든 줄, 합쳐 보기는 엑셀에서 더한 줄만 엑셀 줄이다. 가져온 줄은 이미 남긴 것이라 뺀다.
 */
export function excelRowsToSave(rows: OrderRow[], source: SheetSource, locked: Set<string>, saved: LockRows): LockRows {
  const byQuote = new Map<string, OrderRow[]>();
  for (const r of rows) {
    if (!r.quoteNo || !locked.has(r.quoteNo) || r.borrowed) continue;
    if (source === "history" || (source === "merged" && !r.fromExcel)) continue;
    byQuote.set(r.quoteNo, [...(byQuote.get(r.quoteNo) ?? []), plain(r)]);
  }
  const out: LockRows = {};
  for (const [q, list] of byQuote) if (!sameRows(saved[q], list)) out[q] = list;
  return out;
}

/** 지금 보기에 없는 확정 곳의 줄을 다른 쪽에서 가져와 붙인다 (가져온 줄에 borrowed 표시) */
export function borrowLocked(view: ParsedSheet, source: SheetSource, locked: Set<string>, pools: { history?: ParsedSheet | null; saved: LockRows }): ParsedSheet {
  const present = new Set(view.rows.map((r) => r.quoteNo).filter(Boolean));
  const need = new Set([...locked].filter((k) => !present.has(k)));
  if (!need.size) return view;
  const added: OrderRow[] = [];
  // 엑셀만 볼 때: 이력관리(DB)에 있으면 그것 (이력관리가 최신)
  if (source === "excel" && pools.history)
    for (const r of pools.history.rows)
      if (r.quoteNo && need.has(r.quoteNo)) added.push({ ...r, row: r.row + BORROW_HISTORY_OFFSET, borrowed: "history" });
  for (const r of added) need.delete(r.quoteNo);
  // 그 밖에는 남겨 둔 엑셀 줄
  for (const q of need) for (const r of pools.saved[q] ?? []) added.push({ ...r, row: r.row + BORROW_EXCEL_OFFSET, borrowed: "excel" });
  if (!added.length) return view;
  return { ...view, rows: [...view.rows, ...added] };
}

/** 확정 운행에 든 견적번호 전부 (모든 날짜) */
export function lockedQuoteNos(locks: Record<string, { stops: { keys: string[] }[] }[]>): Set<string> {
  return new Set(Object.values(locks).flatMap((list) => list.flatMap((l) => l.stops.flatMap((s) => s.keys.filter((k) => k && !k.startsWith("row-"))))));
}
