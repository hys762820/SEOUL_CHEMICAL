import { describe, expect, it } from "vitest";
import { truckSpecOf } from "../../_adapters/route/tmap";
import { driverWarnings, formatPhone, largestTruckFor, telOf, truckSizeOf, vehicleLine } from "../drivers";
import type { Driver } from "../fleet";
import { diffStore, isEmptyChange, type StoreSnapshot } from "../store";

// 가짜 기사·번호만 쓴다.
const d = (p: Partial<Driver>): Driver => ({ id: "d1", name: "기사 1", capacityKg: 5000, regions: [], active: true, ...p });

describe("기사 차 크기 → TMAP 화물차 크기", () => {
  it("적어 둔 값이 없으면 톤수 기본값", () => {
    expect(truckSizeOf(d({}))).toBeUndefined();
    expect(truckSpecOf(5000)).toMatchObject({ heightCm: 350, lengthCm: 820, totalKg: 11500 });
    expect(truckSpecOf(4500)).toMatchObject({ heightCm: 350, lengthCm: 750, totalKg: 10000 });
  });

  it("적어 둔 값만 바꾸고 나머지는 기본값", () => {
    expect(truckSpecOf(5000, { heightCm: 380 })).toMatchObject({ heightCm: 380, lengthCm: 820, totalKg: 11500, widthCm: 250 });
    expect(truckSpecOf(5000, truckSizeOf(d({ heightCm: 360, lengthCm: 900, totalKg: 12000 })))).toMatchObject({ heightCm: 360, lengthCm: 900, totalKg: 12000 });
  });

  it("기사가 아직 안 정해진 노선은 오늘 나오는 같은 톤수 이상 차 중 가장 큰 값", () => {
    const drivers = [
      d({ id: "a", heightCm: 340, lengthCm: 820 }),
      d({ id: "b", heightCm: 380 }),
      d({ id: "c", heightCm: 420, active: false }), // 오늘 쉼
      d({ id: "e", capacityKg: 4500, heightCm: 400 }), // 4.5톤 차는 5톤 노선을 못 감
    ];
    expect(largestTruckFor(drivers, 5000)).toEqual({ heightCm: 380, lengthCm: 820, totalKg: undefined });
    expect(largestTruckFor(drivers, 4500)).toEqual({ heightCm: 400, lengthCm: 820, totalKg: undefined });
    expect(largestTruckFor([d({})], 5000)).toBeUndefined();
  });
});

describe("기사 연락처", () => {
  it("휴대폰·위치 동의가 없으면 알려 준다", () => {
    expect(driverWarnings(d({}))).toEqual(["휴대폰 없음", "위치 동의 없음"]);
    expect(driverWarnings(d({ phone: "010-0000-0000", locationConsentOn: "2099-01-01" }))).toEqual([]);
    expect(driverWarnings(d({ phone: "  " }))).toContain("휴대폰 없음");
  });

  it("휴대폰 모양 맞추기, 전화 링크는 숫자만", () => {
    expect(formatPhone("01000000000")).toBe("010-0000-0000");
    expect(formatPhone("010 000 0000")).toBe("010-000-0000");
    expect(formatPhone("내선 12")).toBe("내선 12");
    expect(telOf("010-0000-0000")).toBe("01000000000");
  });

  it("차 정보 한 줄", () => {
    expect(vehicleLine(d({ vehicleType: "윙바디", heightCm: 360, lengthCm: 820 }))).toBe("윙바디 · 높이 3.6m · 길이 8.2m");
    expect(vehicleLine(d({}))).toBe("");
  });
});

describe("기사 목록 DB 동기화", () => {
  const base: StoreSnapshot = { dates: {}, windows: {}, locks: {}, drivers: [d({ id: "a" }), d({ id: "b" })] };

  it("화면에서 지운 기사만 지운다 (다른 화면에서 새로 넣은 기사는 건드리지 않음)", () => {
    const next = { ...base, drivers: [d({ id: "a" })] };
    const c = diffStore(base, next);
    expect(c.driversRemoved).toEqual(["b"]);
    expect(diffStore(base, structuredClone(base)).driversRemoved).toEqual([]);
  });

  it("지우기만 해도 보낼 것이 있다", () => {
    const c = diffStore(base, { ...base, drivers: [d({ id: "a" })] });
    expect(isEmptyChange(c)).toBe(false);
  });
});
