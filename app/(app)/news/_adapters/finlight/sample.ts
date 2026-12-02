// 이 파일은 finlight 의 "샘플 구현" 역할을 한다.
// FINLIGHT_API_KEY 가 없을 때 쓰는 가짜 한국어 경제 기사다. 모든 제목과 주소는 지어낸 것이다.
// 품목 기사, 무역 이슈 기사, 그리고 걸러져야 할 상관없는 기사를 함께 넣어 두었다. 검색어는 보지 않고 늘 같은 목록을 준다.

import { seoulYmdDaysAgo } from "../../_lib/text";
import { parseFinlightResponse, type FinlightAdapter } from "./types";

const SAMPLES = [
  { daysAgo: 0, title: "[샘플] 요소수 수입 가격 오름세…업계 재고 점검", summary: "차량용 요소수 수입 가격이 올랐다." },
  { daysAgo: 0, title: "[샘플] 중국산 가성소다 반덤핑 관세 연장 검토", summary: "무역위원회가 화학 원료 반덤핑 조사를 시작했다." },
  { daysAgo: 1, title: "[샘플] 제설제 염화칼슘 수급 점검…지자체 비축 확대", summary: "겨울철 염화칼슘 비축을 늘린다." },
  { daysAgo: 1, title: "[샘플] 컨테이너 운임 3주째 상승", summary: "SCFI가 올랐다." },
  { daysAgo: 2, title: "[샘플] 반도체 수출 호조에 코스피 상승", summary: "증시 기사." },
];

export const sampleFinlight: FinlightAdapter = {
  mode: "sample",
  async search() {
    return parseFinlightResponse({
      articles: SAMPLES.map((s, i) => {
        const ymd = seoulYmdDaysAgo(s.daysAgo);
        return {
          title: s.title,
          link: `https://sample-press.example.com/news/${5001 + i}`,
          source: { domain: "sample-press.example.com" },
          publishedAt: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}T09:00:00+09:00`,
          summary: s.summary,
        };
      }),
      pagination: { hasMore: false, nextCursor: null },
    });
  },
};
