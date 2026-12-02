// 이 파일은 finlight(한국어 경제 뉴스) 응답 읽기와 국내 뉴스 거르기를 확인하는 자동 테스트 역할을 한다.
// 실제 finlight 응답 모양(2026-12-02 확인)을 본뜬 값으로 시험하고, 인터넷에는 접속하지 않는다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { finlightPressName, sampleFinlight, type FinlightAdapter } from "../_adapters/finlight";
import { parseFinlightResponse } from "../_adapters/finlight/types";
import { fetchDomesticFromFinlight } from "../_lib/collect";

describe("finlight 응답 읽기", () => {
  it("기사 목록과 다음 쪽 표시를 읽고, 제목·주소가 없거나 1970년 날짜는 고친다", () => {
    const page = parseFinlightResponse({
      articles: [
        { title: " 요소수  가격 상승 ", link: "https://news.example.com/1", source: { domain: "www.yna.co.kr" }, publishedAt: "2026-12-01T14:31:02.000Z", summary: "요약" },
        { title: "날짜 모름", link: "https://news.example.com/2", source: { domain: "www.mk.co.kr" }, publishedAt: "1970-01-01T00:00:00.000Z" },
        { title: "", link: "https://news.example.com/3" },
      ],
      pagination: { hasMore: true, nextCursor: "abc" },
    });
    expect(page.items).toHaveLength(2);
    expect(page.items[0]).toEqual({ title: "요소수 가격 상승", link: "https://news.example.com/1", domain: "www.yna.co.kr", publishedAt: "2026-12-01T14:31:02.000Z", summary: "요약" });
    expect(page.items[1].publishedAt).toBe("");
    expect(page.nextCursor).toBe("abc");
    expect(parseFinlightResponse({ articles: [], pagination: { hasMore: false, nextCursor: "x" } }).nextCursor).toBeUndefined();
  });

  it("언론사 주소를 한글 이름으로 바꾼다", () => {
    expect(finlightPressName("www.yna.co.kr")).toBe("연합뉴스");
    expect(finlightPressName("biz.chosun.com")).toBe("조선비즈");
    expect(finlightPressName("news.example.com")).toBe("news.example.com");
  });
});

describe("finlight 국내 뉴스 거르기", () => {
  it("품목 기사와 무역 이슈만 남기고 상관없는 기사(증시)는 뺀다", async () => {
    const { issues, products, scanned } = await fetchDomesticFromFinlight(sampleFinlight, undefined, undefined, "2000-01-01T00:00:00.000Z");
    const titles = (gs: { articles: { title: string }[] }[]) => gs.flatMap((g) => g.articles.map((a) => a.title));
    expect(scanned).toBe(5);
    expect(titles(products)).toEqual(expect.arrayContaining([expect.stringContaining("요소수"), expect.stringContaining("염화칼슘")]));
    expect(titles(issues)).toEqual(expect.arrayContaining([expect.stringContaining("반덤핑"), expect.stringContaining("컨테이너 운임")]));
    expect([...titles(products), ...titles(issues)].some((t) => t.includes("코스피"))).toBe(false);
    expect([...products, ...issues].flatMap((g) => g.articles).every((a) => a.source === "finlight")).toBe(true);
  });

  it("since 보다 오래된 기사가 나오면 다음 쪽을 받지 않는다", async () => {
    let calls = 0;
    const paged: FinlightAdapter = {
      mode: "real",
      async search() {
        calls++;
        return {
          items: [{ title: "요소수 재고 점검", link: `https://news.example.com/${calls}`, domain: "www.yna.co.kr", publishedAt: "2026-11-01T00:00:00.000Z", summary: "" }],
          nextCursor: "next",
        };
      },
    };
    const { products } = await fetchDomesticFromFinlight(paged, undefined, undefined, "2026-11-20T00:00:00.000Z");
    expect(calls).toBe(1);
    expect(products.flatMap((g) => g.articles)).toHaveLength(0);
  });

  it("오류가 나면 알리고 빈 결과를 돌려준다", async () => {
    const warnings: string[] = [];
    const broken: FinlightAdapter = { mode: "real", search: async () => { throw new Error("finlight 인증 실패 (401)"); } };
    const r = await fetchDomesticFromFinlight(broken, (m) => warnings.push(m));
    expect(r.scanned).toBe(0);
    expect(warnings[0]).toContain("finlight 인증 실패");
  });
});
