// NewsData 15분 30회 제한 대응을 확인한다 (2026-12-10). 실제 NewsData 는 부르지 않는다.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({}) }));
vi.mock("@/lib/shared/collection-runs", () => ({ recordCollectionRun: async () => {} }));

import type { NewsDataAdapter } from "../_adapters/newsdata/types";
import { friendlyError } from "../_lib/messages";
import { NEWSDATA_RUN_BUDGET, newsDataOrder, withRequestBudget } from "../_lib/run-collection";

describe("NewsData 사용 한도", () => {
  it("한 번 수집의 한도는 15분 제한(30회)보다 작다", () => {
    expect(NEWSDATA_RUN_BUDGET).toBeLessThan(30);
  });

  it("한도에 닿으면 더 부르지 않고 빈 결과(다음 쪽 없음)를 준다", async () => {
    let calls = 0;
    const real: NewsDataAdapter = {
      mode: "real",
      async search() {
        calls += 1;
        return { items: [{ title: "t", description: "", link: `https://x/${calls}`, sourceName: "s", publishedAt: "" }], nextPage: "next" };
      },
    };
    const b = withRequestBudget(real, 3, 0);
    for (let i = 0; i < 5; i++) await b.adapter.search("q");
    expect(calls).toBe(3);
    expect(b.used()).toBe(3);
    expect(b.reached()).toBe(true);
    expect(await b.adapter.search("q")).toEqual({ items: [] });
  });

  it("오전과 오후는 서로 반대쪽 끝부터 받는다", () => {
    // 서울 07:00 = UTC 전날 22:00, 서울 13:00 = UTC 04:00
    expect(newsDataOrder(new Date("2026-12-09T22:00:00Z"))).toEqual(["trade", "products", "chinese", "domestic"]);
    expect(newsDataOrder(new Date("2026-12-10T04:00:00Z"))).toEqual(["domestic", "chinese", "products", "trade"]);
  });
});

describe("NewsData 오류 안내", () => {
  it("하루 사용량을 다 쓴 경우", () => {
    expect(friendlyError("응답 429, You have exceeded your assigned API credits")).toContain("하루 200회");
  });
  it("15분 제한에 걸린 경우는 하루 사용량으로 안내하지 않는다", () => {
    const m = friendlyError("NewsData 검색 실패 (응답 429, 검색어 urea, RateLimitExceeded)");
    expect(m).toContain("15분에 30회");
    expect(m).not.toContain("하루 200회");
  });
});
