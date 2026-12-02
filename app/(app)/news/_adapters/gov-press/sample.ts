// 이 파일은 정부 보도자료의 "샘플 구현" 역할을 한다.
// 자동 테스트와, 아직 한 번도 수집하지 않은 화면에서 쓰는 가짜 보도자료다. 모든 제목과 주소는 지어낸 것이다.
// 실제 RSS 처럼 XML 글자를 만들어 parseGovRss 로 읽으므로, 읽는 코드도 함께 시험된다.
// 무역과 상관없는 보도자료(시상식 등)도 일부러 넣어 두었다. 수집할 때 걸러져야 한다.

import { seoulYmdDaysAgo } from "../../_lib/text";
import { parseGovRss, type GovFeed, type GovPressAdapter } from "./types";

const FEEDS: GovFeed[] = [
  { ministry: "산업통상부", url: "https://sample-gov.example.com/motir/rss", method: "POST" },
  { ministry: "재정경제부", url: "https://sample-gov.example.com/mofe/rss", method: "GET" },
  { ministry: "관세청", url: "https://sample-gov.example.com/customs/rss", method: "GET" },
];

const SAMPLES: Record<string, { daysAgo: number; title: string }[]> = {
  산업통상부: [
    { daysAgo: 0, title: "[샘플] 11월 수출입 동향" },
    { daysAgo: 1, title: "[샘플] 핵심 원료 공급망 점검 회의 개최" },
    { daysAgo: 2, title: "[샘플] 겨울철 안전 수칙 안내" },
  ],
  재정경제부: [
    { daysAgo: 0, title: "[샘플] 내년도 할당관세 추진 (요소 등 원료 포함)" },
    { daysAgo: 1, title: "[샘플] 국고채 발행 계획" },
  ],
  관세청: [
    { daysAgo: 1, title: "[샘플] 11월 1일~20일 수출입 현황 [잠정치]" },
    { daysAgo: 3, title: "[샘플] 관세평가 공모전 시상식 개최" },
  ],
};

function sampleXml(ministry: string): string {
  const items = (SAMPLES[ministry] ?? []).map((s, i) => {
    const ymd = seoulYmdDaysAgo(s.daysAgo);
    const date = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)} 10:00:00.0`;
    return `<item><title><![CDATA[${s.title}]]></title><link><![CDATA[https://sample-gov.example.com/${encodeURIComponent(ministry)}/${4001 + i}]]></link><pubDate>${date}</pubDate></item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${ministry}</title>${items.join("")}</channel></rss>`;
}

export const sampleGovPress: GovPressAdapter = {
  mode: "sample",
  feeds: FEEDS,
  async listLatest(feed) {
    return parseGovRss(sampleXml(feed.ministry), feed.ministry);
  },
};
