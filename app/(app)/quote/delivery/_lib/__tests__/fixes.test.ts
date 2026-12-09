import { describe, expect, it } from "vitest";
import { setSavedFix, withFix } from "../fixes";
import { diffStore, isEmptyChange, type StoreSnapshot } from "../store";
import type { Stop } from "../types";

// 가명·가짜 주소만 쓴다.
const stop = (quoteNos: string[], over: Partial<Stop> = {}): Stop =>
  ({
    id: "s1",
    apartment: "A-1",
    address: "경기 시흥시 가상로 1",
    regionText: "",
    orders: quoteNos.map((q, i) => ({ quoteNo: q, row: i + 2 })),
    weightKg: 1000,
    unloadMethod: "수작업",
    unloadPlace: "지상",
    notes: [],
    unloadMin: 30,
    coord: { lat: 37.4, lng: 126.8 },
    regionId: "siheung",
    regionFixed: false,
    weightFixed: false,
    geocoded: true,
    issues: [],
    timeWindow: null,
    ...over,
  }) as unknown as Stop;
const orig = { address: "경기 시흥시 가상로 1", weightKg: 1000, unloadMethod: "수작업" };

describe("주소 확인 필요에서 고친 값 저장", () => {
  it("고친 칸만 견적번호마다 저장하고, 원래와 같은 칸은 저장하지 않는다", () => {
    const s = stop(["Q-1", "Q-2"]);
    const saved = setSavedFix({}, s, { address: "경기 시흥시 가상로 9", unloadMethod: "수작업", weightKg: null as unknown as undefined }, orig);
    expect(saved).toEqual({ "Q-1": { address: "경기 시흥시 가상로 9" }, "Q-2": { address: "경기 시흥시 가상로 9" } });
  });

  it("원래 값으로 되돌리면 저장한 것을 지운다", () => {
    const s = stop(["Q-1"]);
    const saved = setSavedFix({ "Q-1": { address: "경기 시흥시 가상로 9" } }, s, { address: orig.address, unloadMethod: "수작업" }, orig);
    expect(saved).toEqual({});
  });

  it("다시 불러와도 고친 주소·무게·하차가 입혀지고, 주소가 바뀌면 위치를 다시 찾게 좌표를 비운다", () => {
    const s = stop(["Q-1"]);
    const out = withFix(s, { "Q-1": { address: "경기 시흥시 가상로 9", weightKg: 1500, unloadMethod: "지게차" } });
    expect(out.address).toBe("경기 시흥시 가상로 9");
    expect(out.weightKg).toBe(1500);
    expect(out.weightFixed).toBe(true);
    expect(out.unloadMethod).toBe("지게차");
    expect(out.coord).toBeNull();
    expect(out.geocoded).toBe(false);
  });

  it("이미 입힌 배송지에 다시 입혀도 그대로 (같은 객체)", () => {
    const fixes = { "Q-1": { unloadMethod: "지게차" } };
    const once = withFix(stop(["Q-1"]), fixes);
    expect(withFix(once, fixes)).toBe(once);
    expect(once.coord).not.toBeNull(); // 주소는 그대로라 위치를 다시 찾지 않는다
  });

  it("바뀐 것만 DB 로 보낸다", () => {
    const base: StoreSnapshot = { dates: {}, windows: {}, contacts: {}, fixes: {}, locks: {}, drivers: [] };
    const next: StoreSnapshot = { ...base, fixes: { "Q-1": { address: "경기 시흥시 가상로 9" } } };
    const c = diffStore(base, next);
    expect(c.fixes).toEqual({ set: [{ quoteNo: "Q-1", fix: { address: "경기 시흥시 가상로 9" } }], remove: [] });
    expect(isEmptyChange(c)).toBe(false);
    expect(diffStore(next, base).fixes?.remove).toEqual(["Q-1"]);
    expect(isEmptyChange(diffStore(next, next))).toBe(true);
  });
});
