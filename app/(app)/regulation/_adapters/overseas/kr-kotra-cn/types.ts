// KOTRA 중국 글로벌 이슈 모니터링 어댑터의 인터페이스. 모양은 ../common.ts 의 OverseasSiteAdapter 하나로 다른 해외 사이트와 같다.

export type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "../common";

/** 문서 종류(doc_type 칸, 화면 "문서 종류" 메뉴 값) */
export const KOTRA_DOC_TYPE = "KOTRA 동향(참고)";
