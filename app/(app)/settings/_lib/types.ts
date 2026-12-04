// 환경설정 팝업의 공통 정의. 서버와 화면이 함께 쓴다(비밀 값 없음).

export type Topic = "bid" | "news" | "regulation";
export type KeywordKind = "ko_query" | "en_term" | "hs_code";

export const TOPICS: { key: Topic; label: string; note: string }[] = [
  { key: "bid", label: "나라장터 입찰", note: "입찰 공고를 모을 품목" },
  { key: "news", label: "뉴스", note: "뉴스를 모을 품목과 검색어" },
  { key: "regulation", label: "규제", note: "규제 알림을 받을 품목과 HS코드" },
];

export const KEYWORD_LABEL: Record<KeywordKind, string> = {
  ko_query: "국내 검색어",
  en_term: "해외 검색어",
  hs_code: "HS코드",
};

/** 키워드 하나. tabEnabled 는 그 탭의 지금 값, enabled 는 환경설정에 저장한 값(없으면 tabEnabled) */
export type KeywordRow = { kind: KeywordKind; keyword: string; label?: string; tabEnabled: boolean; enabled: boolean };

/** 품목 하나 */
export type ItemRow = {
  key: string;
  name: string;
  /** 이름 옆에 작게(세부품명번호, CAS 등) */
  sub?: string;
  tabEnabled: boolean;
  enabled: boolean;
  keywords: KeywordRow[];
};

export type TopicData = { topic: Topic; items: ItemRow[]; error?: string };

/** 환경설정에 저장하는 한 줄의 위치 */
export type ToggleTarget = { topic: Topic; itemKey: string; kind: KeywordKind | ""; keyword: string };

export const isTopic = (value: unknown): value is Topic => value === "bid" || value === "news" || value === "regulation";
export const isKind = (value: unknown): value is KeywordKind | "" => value === "" || value === "ko_query" || value === "en_term" || value === "hs_code";
