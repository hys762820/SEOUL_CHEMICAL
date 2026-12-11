import { describe, expect, it } from "vitest";
import { pickByFloor, seasonCounts, seasonLabel, seasonYear } from "./season";

const at = (date: string, contractMethod: string | null = "제한경쟁") => ({ openedAt: `${date}T02:00:00Z`, contractMethod });

describe("seasonYear", () => {
  it("서울 날짜로 7월부터 새 철이다", () => {
    expect(seasonYear("2026-06-30T14:59:00Z")).toBe(2025); // 서울 6월 30일 23:59
    expect(seasonYear("2026-06-30T15:00:00Z")).toBe(2026); // 서울 7월 1일 0:00
    expect(seasonYear("2027-02-01T00:00:00Z")).toBe(2026);
    expect(seasonLabel(2026)).toBe("2026~27 겨울철");
  });
});

describe("seasonCounts", () => {
  it("철마다 공고 수와 수의·경쟁 건수를 낸다", () => {
    const rows = seasonCounts([at("2025-11-01"), at("2025-12-01", "수의계약"), at("2026-11-01"), at("2026-12-01")]);
    expect(rows.map((row) => [row.year, row.count, row.privateCount, row.openCount])).toEqual([
      [2025, 2, 1, 1],
      [2026, 2, 0, 2],
    ]);
  });
});

describe("pickByFloor", () => {
  it("하한율 있음·없음으로 거른다", () => {
    const points = [{ hasFloor: true }, { hasFloor: false }];
    expect(pickByFloor(points, "all")).toHaveLength(2);
    expect(pickByFloor(points, "no")).toEqual([{ hasFloor: false }]);
  });
});
