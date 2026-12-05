// KOTRA 글로벌 이슈 모니터링(중국·일본) 어댑터의 인터페이스와 나라별 값. 모양은 ../common.ts 의 OverseasSiteAdapter 하나로 다른 해외 사이트와 같다.
// 나라마다 공공데이터포털 API 주소만 다르고 응답 칸은 같다(2026-12-04 32·33단계 확인). 미국(15134045)은 공공누리 제4유형이라 쓰지 않는다.

export type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "../common";

/** 문서 종류(doc_type 칸, 화면 "문서 종류" 메뉴 값) */
export const KOTRA_DOC_TYPE = "KOTRA 동향(참고)";

export type KotraSource = "kr-kotra-cn" | "kr-kotra-jp";

/** 나라별 값: API 주소(기능 이름까지), 공공데이터포털 상세 화면(링크가 비었을 때·샘플), 샘플 무역관 이름(가짜) */
export const KOTRA_SITES: Readonly<Record<KotraSource, { api: string; dataset: string; sampleOffice: string }>> = {
  "kr-kotra-cn": {
    api: "https://apis.data.go.kr/B410001/chinaGlobalIssueMonitoring/getChinaGlobalIssueMonitoring",
    dataset: "https://www.data.go.kr/data/15146888/openapi.do",
    sampleOffice: "A-1무역관",
  },
  "kr-kotra-jp": {
    api: "https://apis.data.go.kr/B410001/japanGlobalIssueMonitoring/getJapanGlobalIssueMonitoring",
    dataset: "https://www.data.go.kr/data/15178608/openapi.do",
    sampleOffice: "A-2무역관",
  },
};

export const KOTRA_SOURCES = Object.keys(KOTRA_SITES) as KotraSource[];

/** KOTRA 동향(참고) 출처인지(화면·카드·번역·문서 종류에서 같이 쓴다) */
export function isKotraSource(source: string): source is KotraSource {
  return (KOTRA_SOURCES as string[]).includes(source);
}
