import { describe, expect, it } from "vitest";
import type { ParsedSheet } from "../excel";
import { EXCEL_ROW_OFFSET, mergeSheets } from "../merge-sheets";
import type { OrderRow } from "../types";

// 가짜 견적만 쓴다.
const row = (row: number, quoteNo: string, over: Partial<OrderRow> = {}): OrderRow => ({
  row, quoteNo, receivedAt: "2026-11-10", orderedAt: "", deliveryDate: "", timeText: "", item: "가짜", unitRaw: "20", unitKg: 20, bags: 10, apartment: "A-1",
  regionText: "", address: "가짜로 1", unloadMethod: "수작업", unloadPlace: "", specialNote: "", remark: "", ordered: true, ...over,
});
const sheet = (name: string, rows: OrderRow[], hasOrderedMarks = false): ParsedSheet => ({
  sheetName: name, rows, hasOrderedMarks, missingColumns: [], deliveryDateColumn: null, timeColumn: null,
});

describe("이력관리 + 엑셀 합치기", () => {
  const history = sheet("이력관리", [row(1, "Q-1"), row(2, "Q-2", { apartment: "A-2", address: "가짜로 2" })]);

  it("같은 견적은 이력관리 것만, 없는 견적·번호 없는 줄은 엑셀에서 더한다", () => {
    const excel = sheet("엑셀", [row(5, "Q-1"), row(6, "Q-9", { apartment: "A-9" }), row(7, "", { apartment: "A-8" })]);
    const m = mergeSheets(history, excel);
    expect(m.sheet.rows.map((r) => r.quoteNo)).toEqual(["Q-1", "Q-2", "Q-9", ""]);
    expect(m.added).toBe(2);
    expect(m.skipped).toBe(1);
    expect(m.sheet.rows[2]).toMatchObject({ row: 6 + EXCEL_ROW_OFFSET, fromExcel: true });
    expect(m.diffs).toEqual([]);
  });

  it("같은 견적인데 내용이 다르면 알려 주고 이력관리 내용을 쓴다", () => {
    const excel = sheet("엑셀", [row(5, "Q-2", { apartment: "A-2", address: "가짜로 22", bags: 12 })]);
    const m = mergeSheets(history, excel);
    expect(m.sheet.rows.find((r) => r.quoteNo === "Q-2")?.address).toBe("가짜로 2");
    expect(m.diffs.map((d) => [d.field, d.history, d.excel])).toEqual([
      ["상세주소", "가짜로 2", "가짜로 22"],
      ["수량", "10", "12"],
    ]);
  });

  it("엑셀에 발주 칸이 있으면 발주된 줄만 더한다", () => {
    const excel = sheet("엑셀", [row(5, "Q-7", { ordered: false }), row(6, "Q-8")], true);
    const m = mergeSheets(history, excel);
    expect(m.added).toBe(1);
    expect(m.notOrdered).toBe(1);
  });
});
