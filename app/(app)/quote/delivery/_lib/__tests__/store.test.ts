import { describe, expect, it } from "vitest";
import { datesOf, diffStore, isEmptyChange, toConfirmations, type StoreSnapshot } from "../store";

// 가짜 견적번호만 쓴다.
const base: StoreSnapshot = {
  dates: { "Q-1": "2099-01-01", "Q-2": "2099-01-01" },
  windows: { "Q-1": { from: 780, to: 870 } },
  locks: {},
  drivers: [{ id: "d1", name: "기사 1", capacityKg: 5000, regions: [], active: true }],
};

describe("배차 저장 (견적번호 기준 DB 동기화)", () => {
  it("바뀐 게 없으면 보내지 않는다", () => {
    expect(isEmptyChange(diffStore(base, structuredClone(base)))).toBe(true);
  });

  it("날짜를 바꾸거나 빼면 그것만 보낸다", () => {
    const next = structuredClone(base);
    next.dates["Q-1"] = "2099-01-02";
    delete next.dates["Q-2"];
    next.dates["Q-3"] = "2099-01-03";
    const c = diffStore(base, next);
    expect(c.dates.set).toEqual([
      { quoteNo: "Q-1", date: "2099-01-02" },
      { quoteNo: "Q-3", date: "2099-01-03" },
    ]);
    expect(c.dates.remove).toEqual(["Q-2"]);
    expect(c.windows.set).toEqual([]);
    expect(c.drivers).toBeNull();
  });

  it("견적번호 없는 줄(row-…)은 저장하지 않는다", () => {
    const next = structuredClone(base);
    next.dates["row-12"] = "2099-01-01";
    next.windows["row-12"] = { from: null, to: 600 };
    expect(isEmptyChange(diffStore(base, next))).toBe(true);
    expect(datesOf({ "row-3": { date: "2099-01-01", at: "" }, "Q-9": { date: "2099-01-04", at: "" } })).toEqual({ "Q-9": "2099-01-04" });
  });

  it("확정 노선은 바뀐 날짜만 통째로, 다 풀면 빈 목록", () => {
    const lock = { truckId: "d1", driverName: "기사 1", capacityKg: 5000, tripNo: 1, regionId: "r", stops: [{ keys: ["Q-1"], pieceKg: 1000 }] };
    const a = { ...structuredClone(base), locks: { "2099-01-01": [lock] } };
    const b = structuredClone(a);
    b.locks["2099-01-01"] = [];
    expect(diffStore(base, a).locks).toEqual({ "2099-01-01": [lock] });
    expect(diffStore(a, b).locks).toEqual({ "2099-01-01": [] });
  });

  it("DB 날짜를 화면 모양으로 바꿀 때 같은 날짜면 원래 확정 시각을 둔다", () => {
    const prev = { "Q-1": { date: "2099-01-01", at: "2098-12-30T00:00:00Z" } };
    const c = toConfirmations({ "Q-1": "2099-01-01", "Q-2": "2099-01-05" }, prev);
    expect(c["Q-1"].at).toBe("2098-12-30T00:00:00Z");
    expect(c["Q-2"].date).toBe("2099-01-05");
  });
});
