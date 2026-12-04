import { describe, expect, it } from "vitest";
import { outsideChanges, outsideCount, takeFrom, type StoreSnapshot } from "../store";

const snap = (p: Partial<StoreSnapshot>): StoreSnapshot => ({ dates: {}, windows: {}, contacts: {}, locks: {}, drivers: [], ...p });

describe("다른 곳에서 바뀐 납품 일정 알아채기", () => {
  it("바뀐 것·새로 생긴 것·지워진 것을 견적번호로 잡는다", () => {
    const synced = snap({ dates: { "Q-1": "2026-12-05", "Q-2": "2026-12-05" }, windows: { "Q-1": { from: 540, to: 720 } }, contacts: { "Q-1": "가명" } });
    const fresh = snap({ dates: { "Q-1": "2026-12-06", "Q-3": "2026-12-05" }, windows: { "Q-1": { from: 540, to: 720 } }, contacts: {} });
    const c = outsideChanges(synced, fresh);
    expect(c.dates.sort()).toEqual(["Q-1", "Q-2", "Q-3"]);
    expect(c.windows).toEqual([]);
    expect(c.contacts).toEqual(["Q-1"]);
    expect(outsideCount(c)).toBe(3);
  });

  it("같으면 아무것도 없고, 확정 노선·기사 목록 차이는 보지 않는다", () => {
    const a = snap({ dates: { "Q-1": "2026-12-05" } });
    const b = snap({ dates: { "Q-1": "2026-12-05" }, drivers: [{ id: "t1", name: "가명", capacityKg: 1000, regions: [], active: true }] });
    expect(outsideCount(outsideChanges(a, b))).toBe(0);
  });

  it("엑셀 행 번호(row-) 키는 보지 않는다", () => {
    expect(outsideCount(outsideChanges(snap({}), snap({ dates: { "row-3": "2026-12-05" } })))).toBe(0);
  });

  it("바뀐 견적번호만 DB 값으로 바꾸고 나머지 화면 값은 둔다", () => {
    const screen = { "Q-1": "a", "Q-2": "b", "row-1": "c" };
    expect(takeFrom(screen, { "Q-1": "x" }, ["Q-1", "Q-2"])).toEqual({ "Q-1": "x", "row-1": "c" });
  });
});
