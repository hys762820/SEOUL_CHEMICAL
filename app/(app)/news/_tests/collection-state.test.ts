// 수집 상태 점 색 (2026-12-11): 다음 수집 때 알아서 다시 받는 한 번의 실패는 초록, 연달아 실패하거나 사람이 봐야 하면 노랑·빨강
import { describe, expect, it } from "vitest";
import { overallState } from "../_components/news-overview";
import type { CollectionStatus } from "../_lib/screen-data";

const ok = (source: CollectionStatus["source"]): CollectionStatus => ({ source, label: source, state: "ok", at: "2026-12-11T04:06:00Z" });

describe("수집 상태 점 색", () => {
  it("최근에 정상 수집한 출처의 한 번 실패는 정상으로 본다", () => {
    const nd: CollectionStatus = { source: "newsdata", label: "NewsData", state: "partial", at: "2026-12-11T04:06:00Z", lastSuccessAt: "2026-12-10T22:06:00Z", recovers: true };
    expect(overallState([ok("kotra"), ok("gov"), nd])).toBe("ok");
  });
  it("연달아 실패했거나 번역 실패처럼 사람이 봐야 하면 노랑", () => {
    const nd: CollectionStatus = { source: "newsdata", label: "NewsData", state: "partial", at: "2026-12-11T04:06:00Z", lastSuccessAt: "2026-12-10T04:06:00Z", recovers: false };
    expect(overallState([ok("kotra"), ok("gov"), nd])).toBe("partial");
  });
});
