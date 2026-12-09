import { describe, expect, it } from "vitest";
import { findIssues, newAreaLabel } from "../stops";
import type { Stop } from "../types";

const stopOf = (p: Partial<Stop>): Stop =>
  ({
    id: "s1",
    apartment: "A-1",
    address: "",
    regionText: "",
    orders: [],
    weightKg: 1000,
    weightFixed: true,
    unloadMethod: "지게차",
    regionId: null,
    regionFixed: false,
    geocoded: true,
    coord: { lat: 36.1, lng: 128.4 },
    issues: [],
    ...p,
  }) as Stop;

describe("새 지역 (권역 밖)", () => {
  it("권역 밖 주소도 막지 않는다", () => {
    expect(findIssues(stopOf({ address: "경북 구미시 1공단로 1" }))).toEqual([]);
  });
  it("권역이 없으면 시·도와 함께 '새 지역'", () => {
    expect(newAreaLabel(stopOf({ address: "경북 구미시 1공단로 1" }))).toBe("새 지역 (경북)");
  });
  it("권역이 있거나 주소가 없으면 표시 안 함", () => {
    expect(newAreaLabel(stopOf({ address: "경기도 시흥시 1", regionId: "siheung" }))).toBeNull();
    expect(newAreaLabel(stopOf({ address: "", issues: ["no-address"] }))).toBeNull();
  });
});
