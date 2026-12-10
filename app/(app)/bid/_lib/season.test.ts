import { describe, expect, it } from "vitest";
import { monthlyMedians, pickByFloor, rollingMedian, seasonLabel, seasonSummaries, seasonToDate, seasonYear } from "./season";

const at = (date: string, tonPrice: number, contractMethod: string | null = "제한경쟁") => ({ openedAt: `${date}T02:00:00Z`, tonPrice, contractMethod });

describe("seasonYear", () => {
  it("서울 날짜로 7월부터 새 철이다", () => {
    expect(seasonYear("2026-06-30T14:59:00Z")).toBe(2025); // 서울 6월 30일 23:59
    expect(seasonYear("2026-06-30T15:00:00Z")).toBe(2026); // 서울 7월 1일 0:00
    expect(seasonYear("2027-02-01T00:00:00Z")).toBe(2026);
    expect(seasonLabel(2026)).toBe("2026~27 겨울철");
  });
});

describe("seasonSummaries", () => {
  it("철마다 중앙값, 수의·경쟁 건수, 앞 철 대비 변화를 낸다", () => {
    const rows = seasonSummaries([at("2025-11-01", 100), at("2025-12-01", 120, "수의계약"), at("2026-11-01", 132), at("2026-12-01", 132)]);
    expect(rows.map((row) => [row.year, row.median, row.count, row.privateCount, row.openCount])).toEqual([
      [2025, 110, 2, 1, 1],
      [2026, 132, 2, 0, 2],
    ]);
    expect(rows[1].change).toBeCloseTo(20);
    expect(rows[0].change).toBeNull();
  });

  it("바로 앞 철이 비어 있으면 변화를 내지 않는다", () => {
    const rows = seasonSummaries([at("2023-11-01", 100), at("2025-11-01", 120)]);
    expect(rows[1].change).toBeNull();
  });
});

describe("seasonToDate", () => {
  it("지난 철은 같은 날짜까지만 견준다", () => {
    const points = [at("2025-10-01", 100), at("2026-03-01", 300), at("2026-10-01", 110)];
    const result = seasonToDate(points, new Date("2026-12-09T00:00:00Z"))!;
    expect(result.median).toBe(110);
    expect(result.last).toEqual({ median: 100, count: 1 });
    expect(result.change).toBeCloseTo(10);
  });

  it("이번 철 공고가 없으면 null", () => {
    expect(seasonToDate([at("2025-10-01", 100)], new Date("2026-12-09T00:00:00Z"))).toBeNull();
  });
});

describe("rollingMedian", () => {
  it("count 건이 쌓인 뒤부터 최근 count 건의 중앙값을 낸다", () => {
    const points = [1, 2, 3, 100, 5].map((tonPrice, n) => at(`2026-01-0${n + 1}`, tonPrice));
    expect(rollingMedian(points, 3).map((row) => row.median)).toEqual([2, 3, 5]);
  });
});

describe("pickByFloor", () => {
  it("하한율 있음·없음으로 거른다", () => {
    const points = [{ hasFloor: true }, { hasFloor: false }];
    expect(pickByFloor(points, "all")).toHaveLength(2);
    expect(pickByFloor(points, "no")).toEqual([{ hasFloor: false }]);
  });
});

describe("monthlyMedians", () => {
  const t = (iso: string) => Date.parse(iso);
  it("서울 날짜로 달을 나누고, 공고가 3건 이상인 달만 중앙값을 낸다", () => {
    const points = [
      { t: t("2026-10-31T23:30:00+09:00"), price: 900 }, // 서울로는 10월
      { t: t("2026-11-02T10:00:00+09:00"), price: 100 },
      { t: t("2026-11-10T10:00:00+09:00"), price: 300 },
      { t: t("2026-11-20T10:00:00+09:00"), price: 200 },
      { t: t("2026-11-25T10:00:00+09:00"), price: 10000 },
    ];
    const rows = monthlyMedians(points, t("2026-10-01T00:00:00+09:00"), t("2026-12-10T00:00:00+09:00"));
    expect(rows.map((row) => [row.label, row.median, row.count])).toEqual([
      ["26년 10월", null, 1],
      ["26년 11월", 250, 4],
      ["26년 12월", null, 0],
    ]);
  });
});
