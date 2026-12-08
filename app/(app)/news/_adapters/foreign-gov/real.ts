// 이 파일은 해외 정부 발표의 "실제 구현" 역할을 한다. 키가 필요 없다. (2026-12-02 세 곳 모두 받아 확인)
//   - 미국 관보(Federal Register) API: 상무부 국제무역청(ITA)의 최근 공고 100건 (반덤핑·상계관세 공고가 대부분)
//   - 미국 무역대표부(USTR) RSS: 최근 10건 (나라 소개 페이지도 섞여 와서 보도자료 주소만 남긴다)
//   - EU 집행위원회 보도자료 RSS: 최근 50건 (연설 등이 대부분이라 무역 관련 제목만 남긴다)
// 셋 다 공식 API·RSS 다 (화면을 긁어 오는 크롤링이 아니다).

import { parseGovRss } from "../gov-press/types";
import { parseFederalRegister, type ForeignGovAdapter, type ForeignGovFeed } from "./types";

/** 화학·비료 원료와 회사 품목 영어 이름 (미국 관보 공고는 품목 이름이 제목에 있다: "Urea Ammonium Nitrate Solutions From ...") */
const CHEMICAL = "fertili[sz]er|urea|phosph|potash|ammoni|chemical|caustic|soda ash|sodium|potassium|calcium|magnesium|chloride|sulfate|nitrate|glycerin|choline|citric|acid|salt";

export const FOREIGN_GOV_FEEDS: ForeignGovFeed[] = [
  {
    publisher: "미국 관보(상무부)",
    country: "미국",
    url: "https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=international-trade-administration&order=newest&per_page=100&fields[]=title&fields[]=html_url&fields[]=publication_date",
    format: "federal-register",
    // 반덤핑·상계관세 공고 중 화학·비료 원료 품목만 (철강·알루미늄 등은 뺀다)
    keep: new RegExp(`\\b(${CHEMICAL})`, "i"),
  },
  {
    publisher: "미국 무역대표부(USTR)",
    country: "미국",
    url: "https://ustr.gov/rss.xml",
    format: "rss",
    keep: /section 301|tariff|dut(y|ies)|trade (agreement|deal)|reciprocal|export|import|china|korea|fertili|chemical/i,
    linkMustInclude: "/press-releases/",
  },
  {
    publisher: "EU 집행위원회",
    country: "EU",
    url: "https://ec.europa.eu/commission/presscorner/api/rss?language=en&pagesize=50",
    format: "rss",
    keep: /anti-?dumping|anti-?subsidy|countervailing|tariff|customs dut|trade defen[cs]e|safeguard|export (control|restriction|ban)|import (dut|ban|restriction)|carbon border|cbam|fertili[sz]er|chemical|critical raw material|free trade agreement/i,
  },
];

export function createRealForeignGov(): ForeignGovAdapter {
  return {
    mode: "real",
    feeds: FOREIGN_GOV_FEEDS,
    async listLatest(feed) {
      let lastError = "";
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const res = await fetch(feed.url, {
            headers: { "User-Agent": "Mozilla/5.0 (news-dashboard)", Accept: feed.format === "rss" ? "application/rss+xml, application/xml" : "application/json" },
            cache: "no-store",
            signal: AbortSignal.timeout(20_000),
          });
          const text = await res.text();
          if (!res.ok) {
            lastError = `응답 ${res.status}`;
          } else if (feed.format === "federal-register") {
            return parseFederalRegister(JSON.parse(text), feed);
          } else if (/<rss[\s>]|<channel[\s>]/i.test(text)) {
            return parseGovRss(text, feed.publisher).map((it) => ({ title: it.title, link: it.link, publisher: feed.publisher, country: feed.country, publishedAt: it.publishedAt }));
          } else {
            lastError = "기사 목록(RSS) 모양이 아님 (주소가 바뀌었을 수 있음)";
          }
        } catch (e) {
          lastError = e instanceof Error ? e.message : String(e);
        }
        if (attempt < 2) await new Promise((r) => setTimeout(r, 1000));
      }
      throw new Error(`${feed.publisher} 받지 못함: ${lastError}`);
    },
  };
}
