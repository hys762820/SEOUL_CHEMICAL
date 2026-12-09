import { describe, expect, it } from "vitest";
import { cleanHere, distText, judgePlace, parseKm, placeStateOf } from "../place-check";

// 공개된 기준점 근처 가짜 좌표 (위도 0.01도 ≈ 1.11km)
const dest = { lat: 37.5, lng: 127.0 };

describe("judgePlace", () => {
  it("기준 안이면 ok", () => {
    expect(judgePlace(dest, { lat: 37.505, lng: 127.0, accuracy: 30 }, 1500)).toEqual({ kind: "ok" });
  });
  it("기준보다 멀면 far + 직선거리", () => {
    const r = judgePlace(dest, { lat: 37.52, lng: 127.0, accuracy: 30 }, 1500);
    expect(r.kind).toBe("far");
    if (r.kind === "far") expect(r.distM).toBeGreaterThan(2200);
  });
  it("위치를 못 받거나 · 목적지를 모르거나 · 폰 오차가 기준보다 크면 판단 안 함", () => {
    expect(judgePlace(dest, null, 1500).kind).toBe("unknown");
    expect(judgePlace(null, { lat: 37.6, lng: 127, accuracy: 10 }, 1500).kind).toBe("unknown");
    expect(judgePlace(dest, { lat: 37.6, lng: 127, accuracy: 2000 }, 1500).kind).toBe("unknown");
  });
});

describe("입력 정리", () => {
  it("기준 거리 0.3~10km", () => {
    expect(parseKm("1.5")).toBe(1.5);
    expect(parseKm("2 km")).toBe(2);
    expect(parseKm("0.1")).toBeNull();
    expect(parseKm("11")).toBeNull();
    expect(parseKm("abc")).toBeNull();
  });
  it("폰 위치 값 확인", () => {
    expect(cleanHere({ lat: 37.5, lng: 127, accuracy: 20 })).toEqual({ lat: 37.5, lng: 127, accuracy: 20 });
    expect(cleanHere({ lat: 137, lng: 127, accuracy: 20 })).toBeNull();
    expect(cleanHere({ lat: "37", lng: 127, accuracy: 20 })).toBeNull();
    expect(cleanHere(null)).toBeNull();
  });
  it("거리 글", () => {
    expect(distText(2345)).toBe("약 2.3km");
    expect(distText(812)).toBe("약 810m");
  });
});

describe("placeStateOf", () => {
  it("켜짐 + 동의 → 위치 읽음, 켜짐만 → 동의 확인, 꺼짐 → 아무것도 안 함", () => {
    expect(placeStateOf({ arriveCheck: true, locationConsentOn: "2026-12-01" })).toEqual({ check: true, ask: false });
    expect(placeStateOf({ arriveCheck: true })).toEqual({ check: false, ask: true });
    expect(placeStateOf({ arriveCheck: false, locationConsentOn: "2026-12-01" })).toEqual({ check: false, ask: false });
    expect(placeStateOf(null)).toEqual({ check: false, ask: false });
  });
});
