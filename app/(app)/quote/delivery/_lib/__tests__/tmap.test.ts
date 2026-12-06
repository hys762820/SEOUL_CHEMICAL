import { describe, expect, it } from "vitest";
import { isTmapQuotaError, parseTmapMatrix, parseTmapPassRoute, parseTmapRoute, tmapStartTime, truckSpecOf } from "../../_adapters/route/tmap";

// 실제 응답 모양 (2026-12-02 테스트로 확인한 구조, 값은 줄임)
const ROUTE = {
  type: "FeatureCollection",
  properties: { totalDistance: "50282", totalTime: "11217" },
  features: [
    { type: "Feature", geometry: { type: "Point", coordinates: [126.978, 37.5665] }, properties: { index: "0", viaPointId: "", pointType: "S" } },
    { type: "Feature", geometry: { type: "LineString", coordinates: [[126.978, 37.5665], [126.95, 37.53]] }, properties: { index: "1", viaPointId: "p1", distance: "8488", time: "2088" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [126.925, 37.526] }, properties: { index: "1", viaPointId: "p1", pointType: "B1" } },
    { type: "Feature", geometry: { type: "LineString", coordinates: [[126.925, 37.526], [127.0, 37.5]] }, properties: { index: "2", viaPointId: "p0", distance: "7224", time: "2195" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [127.059, 37.514] }, properties: { index: "2", viaPointId: "p0", pointType: "B2" } },
    { type: "Feature", geometry: { type: "LineString", coordinates: [[127.059, 37.514], [126.978, 37.5665]] }, properties: { index: "3", viaPointId: "", distance: "15589", time: "3600" } },
    { type: "Feature", geometry: { type: "Point", coordinates: [126.978, 37.5665] }, properties: { index: "3", viaPointId: "", pointType: "E" } },
  ],
};

describe("TMAP", () => {
  it("경로 응답: 방문 순서·구간 거리/시간·지도 선", () => {
    const r = parseTmapRoute(ROUTE);
    expect(r.order).toEqual(["p1", "p0"]);
    expect(r.legs).toEqual([
      { distanceM: 8488, durationMin: 35 },
      { distanceM: 7224, durationMin: 37 },
      { distanceM: 15589, durationMin: 60 },
    ]);
    expect(r.path).toHaveLength(6);
  });

  it("경로가 없으면 오류", () => {
    expect(() => parseTmapRoute({ features: [] })).toThrow();
  });

  it("매트릭스 응답 → [출발, 도착, 초] (자기 자신은 뺌)", () => {
    const pts = [{ id: "depot" }, { id: "s1" }];
    const r = parseTmapMatrix(
      {
        matrixRoutes: [
          { originIndex: 0, destinationIndex: 0, duration: 0, distance: 0, status: "Ok" },
          { originIndex: 0, destinationIndex: 1, duration: 600, distance: 5000, status: "Ok" },
          { originIndex: 1, destinationIndex: 0, duration: 650, distance: 5100, status: "Ok" },
          { originIndex: 1, destinationIndex: 1, duration: 0, distance: 0, status: "Ok" },
        ],
      },
      pts,
      pts,
    );
    expect(r).toEqual({ pairs: [["depot", "s1", 600, 5000], ["s1", "depot", 650, 5100]], failed: 0 });
  });

  it("트럭 크기는 차 톤수로", () => {
    expect(truckSpecOf(4500)).toMatchObject({ lengthCm: 750, totalKg: 10000, loadKg: 4500 });
    expect(truckSpecOf(5000)).toMatchObject({ lengthCm: 820, totalKg: 11500, loadKg: 5000 });
    expect(truckSpecOf(4700).heightCm).toBe(350);
  });

  it("출발 시각: 서울 시간 yyyyMMddHHmm, 지난 시각은 지금", () => {
    expect(tmapStartTime("2099-12-03T08:00:00+09:00")).toBe("209912030800");
    expect(tmapStartTime("2000-01-01T00:00:00+09:00")).toMatch(/^20\d{10}$/);
  });
});

// 경로 안내(passList) 응답 모양 (2026-12-06 시험 호출로 확인: 점은 S · N · B1… · E, 끝에 index 없는 B 점이 또 붙는다)
const line = (index: number, distance: number, time: number) => ({ geometry: { type: "LineString", coordinates: [[127, 37], [127.001, 37.001]] }, properties: { index, distance, time } });
const point = (index: number | undefined, pointType: string) => ({ geometry: { type: "Point", coordinates: [127, 37] }, properties: { index, pointType } });
const PASS = {
  features: [
    point(0, "S"),
    line(1, 1000, 120),
    point(2, "N"),
    line(3, 500, 60),
    point(4, "B1"),
    line(5, 2000, 300),
    point(6, "E"),
    point(undefined, "B1"),
  ],
};

describe("parseTmapPassRoute", () => {
  it("경유지 · 도착 점에서 구간을 끊는다", () => {
    const r = parseTmapPassRoute(PASS, 1);
    expect(r.legs).toEqual([
      { distanceM: 1500, durationMin: 3 },
      { distanceM: 2000, durationMin: 5 },
    ]);
    expect(r.path.length).toBe(6);
  });
  it("구간 수가 경유지 수와 안 맞으면 실패", () => {
    expect(() => parseTmapPassRoute(PASS, 2)).toThrow();
  });
});

describe("isTmapQuotaError", () => {
  it("하루 사용량 부족만 골라낸다", () => {
    expect(isTmapQuotaError(new Error("TMAP 실패 (429 QUOTA_EXCEEDED) Limit Exceeded"))).toBe(true);
    expect(isTmapQuotaError(new Error("TMAP 실패 (400) 경로 없음"))).toBe(false);
  });
});
