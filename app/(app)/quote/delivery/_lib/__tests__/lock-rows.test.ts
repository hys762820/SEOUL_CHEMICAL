import { describe, expect, it } from "vitest";
import { borrowLocked, excelRowsToSave, lockedQuoteNos } from "../lock-rows";
import { EXCEL_ROW_OFFSET } from "../merge-sheets";
import type { ParsedSheet } from "../excel";
import type { OrderRow } from "../types";

const row = (quoteNo: string, n: number, extra: Partial<OrderRow> = {}): OrderRow => ({
  row: n,
  quoteNo,
  receivedAt: "",
  orderedAt: "",
  deliveryDate: "2026-12-10",
  timeText: "",
  item: "염화칼슘",
  unitRaw: "25",
  unitKg: 25,
  bags: 40,
  apartment: `A-${n}`,
  regionText: "",
  address: `가짜시 가짜로 ${n}`,
  unloadMethod: "",
  unloadPlace: "",
  specialNote: "",
  remark: "",
  ordered: true,
  ...extra,
});
const sheet = (rows: OrderRow[]): ParsedSheet => ({ sheetName: "s", rows, hasOrderedMarks: false, missingColumns: [], deliveryDateColumn: null, timeColumn: null });
const locks = { "2026-12-10": [{ stops: [{ keys: ["Q1"] }, { keys: ["Q2"] }] }] };

describe("확정 곳 가져오기", () => {
  it("확정한 견적번호를 모은다", () => {
    expect([...lockedQuoteNos(locks)].sort()).toEqual(["Q1", "Q2"]);
  });

  it("엑셀만 보기: 확정에 든 엑셀 줄만 남긴다, 같으면 다시 안 남긴다", () => {
    const rows = [row("Q1", 3), row("Q9", 4)];
    const out = excelRowsToSave(rows, "excel", lockedQuoteNos(locks), {});
    expect(Object.keys(out)).toEqual(["Q1"]);
    expect(excelRowsToSave(rows, "excel", lockedQuoteNos(locks), out)).toEqual({});
  });

  it("합쳐 보기: 엑셀에서 더한 줄만, 원래 줄 번호로", () => {
    const rows = [row("Q1", 3), row("Q2", 5 + EXCEL_ROW_OFFSET, { fromExcel: true })];
    const out = excelRowsToSave(rows, "merged", lockedQuoteNos(locks), {});
    expect(Object.keys(out)).toEqual(["Q2"]);
    expect(out.Q2[0].row).toBe(5);
    expect(out.Q2[0].fromExcel).toBeUndefined();
  });

  it("이력관리 보기는 남기지 않는다", () => {
    expect(excelRowsToSave([row("Q1", 1)], "history", lockedQuoteNos(locks), {})).toEqual({});
  });

  it("엑셀 → 이력관리: 남겨 둔 엑셀 줄을 '엑셀에서 가져옴'으로 붙인다", () => {
    const saved = { Q2: [row("Q2", 5)] };
    const out = borrowLocked(sheet([row("Q1", 1)]), "history", lockedQuoteNos(locks), { saved });
    expect(out.rows).toHaveLength(2);
    expect(out.rows[1].borrowed).toBe("excel");
    expect(out.rows[1].row).not.toBe(5);
  });

  it("이력관리 → 엑셀: 이력관리 줄을 '이력관리에서 가져옴'으로 붙인다", () => {
    const history = sheet([row("Q2", 7)]);
    const out = borrowLocked(sheet([row("Q1", 1)]), "excel", lockedQuoteNos(locks), { history, saved: {} });
    expect(out.rows.map((r) => r.borrowed)).toEqual([undefined, "history"]);
  });

  it("다 있으면 그대로", () => {
    const v = sheet([row("Q1", 1), row("Q2", 2)]);
    expect(borrowLocked(v, "history", lockedQuoteNos(locks), { saved: { Q2: [row("Q2", 9)] } })).toBe(v);
  });
});
