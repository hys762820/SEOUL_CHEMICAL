// 유료 기사 알아보기와 "같은 중요도면 무료 기사 먼저"를 확인한다 (2026-12-09). 가짜 기사만 쓴다.
import { describe, expect, it } from "vitest";
import { pickHomeTop } from "../_lib/briefing";
import type { NewsArticle } from "../_lib/collect";
import { isPaywalled, pressText } from "../_lib/paywall";

describe("유료 기사", () => {
  it("유료 언론사와 유료판 주소를 알아본다", () => {
    expect(isPaywalled("https://www.bloomberg.com/news/articles/2026-12-07/x")).toBe(true);
    expect(isPaywalled("https://www.intellinews.com/irans-plant/")).toBe(true);
    expect(isPaywalled("https://timesofindia.indiatimes.com/toi-plus/business/x.cms")).toBe(true);
    expect(isPaywalled("https://timesofindia.indiatimes.com/business/x.cms")).toBe(false);
    expect(isPaywalled("https://www.yna.co.kr/view/AKR1")).toBe(false);
    expect(isPaywalled("주소 아님")).toBe(false);
  });

  it("언론사 이름 옆에 (유료)를 붙인다", () => {
    expect(pressText({ press: "Bloomberg", url: "https://www.bloomberg.com/a" })).toBe("Bloomberg (유료)");
    expect(pressText({ press: "연합뉴스", url: "https://www.yna.co.kr/a" })).toBe("연합뉴스");
    expect(pressText({ press: "", url: "https://www.yna.co.kr/a" })).toBe("언론사 정보 없음");
  });

  it("같은 중요도의 품목 공급 차질이면 무료 기사가 먼저 자리를 차지한다", () => {
    const art = (id: string, url: string, title: string): NewsArticle => ({
      source: "newsdata", title, url, press: id, publishedAt: "2026-12-08T00:00:00Z", importance: "주의",
    });
    // 같은 날, 같은 중요도. 유료 기사가 목록 앞에 있어도 무료 기사가 뽑힌다
    const paid = art("paid", "https://www.bloomberg.com/news/urea-halt", "Urea plant halts production after fire");
    const free = art("free", "https://www.example-news.com/urea-halt", "Urea plant halts output following fire");
    const top = pickHomeTop([], [paid, free], ["urea"]);
    expect(top[0].url).toBe(free.url);
  });
});
