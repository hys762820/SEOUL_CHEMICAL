// 이 파일은 네이버 뉴스의 "샘플 구현" 역할을 한다.
// NAVER_CLIENT_ID, NAVER_CLIENT_SECRET 이 없을 때 쓰는 가짜 기사 5건이다.
// 실제 네이버 응답처럼 <b> 태그와 &quot; 기호를 일부러 넣어 두어, 다듬는 기능이 제대로 도는지 볼 수 있다.
// 모든 기사, 언론사, 주소는 지어낸 것이다.

import { parseNaverResponse, type NaverNewsAdapter, type NaverRawResponse } from "./types";

/** 지금부터 몇 시간 전인지를 네이버 날짜 모양으로 만든다. (21일 안에 들도록 최근 날짜로 만든다) */
function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 60 * 60 * 1000).toUTCString();
}

function sampleResponse(): NaverRawResponse {
  return {
    items: [
      {
        title: "[샘플] 중국산 <b>화학 원료</b> 반덤핑 관세 부과 검토",
        originallink: "https://sample-news-a.example.com/article/1001",
        link: "https://n.news.example.com/sample/1001",
        description: "가짜 기사입니다. 화면 확인용 샘플입니다.",
        pubDate: hoursAgo(3),
      },
      {
        title: "[샘플] 요소 수출 통제 장기화&hellip;수입 원료 수급 차질 우려",
        originallink: "https://sample-news-b.example.com/article/1002",
        link: "https://n.news.example.com/sample/1002",
        description: "가짜 기사입니다. 화면 확인용 샘플입니다.",
        pubDate: hoursAgo(10),
      },
      {
        title: "[샘플] &quot;화평법&quot; 개정안 국회 통과, 유해화학물질 관리 강화",
        originallink: "https://sample-news-c.example.com/article/1003",
        link: "https://n.news.example.com/sample/1003",
        description: "가짜 기사입니다. 화면 확인용 샘플입니다.",
        pubDate: hoursAgo(26),
      },
      {
        title: "[샘플] <b>컨테이너 운임</b> SCFI 3주 연속 상승",
        originallink: "https://sample-news-d.example.com/article/1004",
        link: "https://n.news.example.com/sample/1004",
        description: "가짜 기사입니다. 화면 확인용 샘플입니다.",
        pubDate: hoursAgo(50),
      },
      {
        title: "[샘플] 염화칼슘 수입 단가 상승, 제설제 품귀 우려",
        originallink: "https://sample-news-e.example.com/article/1005",
        link: "https://n.news.example.com/sample/1005",
        description: "가짜 기사입니다. 화면 확인용 샘플입니다.",
        pubDate: hoursAgo(80),
      },
    ],
  };
}

/** 어떤 검색어를 넣어도 같은 가짜 기사 5건을 돌려준다. 분류는 뒤에서 제목 필터가 나눈다. */
export const sampleNaverNews: NaverNewsAdapter = {
  mode: "sample",
  async search() {
    return parseNaverResponse(sampleResponse());
  },
};
