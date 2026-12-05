// 환경설정 팝업의 공통 정의. 서버와 화면이 함께 쓴다(비밀 값 없음).

export type Topic = "bid" | "news" | "regulation";
export type KeywordKind = "ko_query" | "en_term" | "ko_exclude" | "hs_code";

/** 주제 탭. tab = 실제로 쓰는 탭 이름, href = 그 탭의 품목 관리 화면 */
export const TOPICS: { key: Topic; label: string; tab: string; href: string; note: string }[] = [
  { key: "news", label: "뉴스", tab: "시장동향 › 뉴스", href: "/news/settings", note: "뉴스를 모을 품목과 검색어" },
  { key: "regulation", label: "규제", tab: "시장동향 › 규제", href: "/regulation?tab=items", note: "규제 알림을 받을 품목과 HS코드" },
  { key: "bid", label: "나라장터 입찰", tab: "나라장터 입찰 › 품목 관리", href: "/bid/items", note: "입찰 공고를 모을 품목" },
];

export const KEYWORD_LABEL: Record<KeywordKind, string> = {
  en_term: "해외 검색어 (영어)",
  ko_query: "국내 검색어",
  ko_exclude: "국내 제외어",
  hs_code: "HS코드",
};

/** 키워드 묶음 설명(펼친 칸의 제목 아래) */
export const KEYWORD_HELP: Record<KeywordKind, string> = {
  en_term: "예: sodium hydroxide. 모두 합쳐 100자까지",
  ko_query: "제목에 이 말이 있는 국내 기사를 모은다",
  ko_exclude: "제목에 이 말이 있으면 이 품목 뉴스에서 뺀다",
  hs_code: "이 코드의 규제 변경을 알린다",
};

/** 주제마다 펼친 칸에 보일 키워드 묶음과, 환경설정에서 더할 수 있는지 */
export const TOPIC_KINDS: Record<Topic, { kind: KeywordKind; addable: boolean }[]> = {
  news: [
    { kind: "en_term", addable: true },
    { kind: "ko_query", addable: true },
    { kind: "ko_exclude", addable: true },
  ],
  regulation: [{ kind: "hs_code", addable: false }],
  bid: [],
};

/** 해외 검색어는 한 품목에서 모두 합쳐 100자까지(뉴스 탭과 같다) */
export const EN_TERMS_MAX = 100;

/** 키워드 하나. tabEnabled 는 그 탭의 지금 값, enabled 는 환경설정에 저장한 값(없으면 tabEnabled). added = 환경설정에서 더한 것 */
export type KeywordRow = { kind: KeywordKind; keyword: string; label?: string; tabEnabled: boolean; enabled: boolean; added?: boolean };

/** 품목 하나 */
export type ItemRow = {
  key: string;
  name: string;
  /** 이름 옆에 작게(세부품명번호, CAS 등) */
  sub?: string;
  tabEnabled: boolean;
  enabled: boolean;
  /** 환경설정에서 더한 품목(각 탭에는 아직 없음) */
  added?: boolean;
  keywords: KeywordRow[];
};

export type TopicData = { topic: Topic; items: ItemRow[]; error?: string };

/** 환경설정에 저장하는 한 줄의 위치 */
export type ToggleTarget = { topic: Topic; itemKey: string; kind: KeywordKind | ""; keyword: string };

/** 입찰 품목 이름 찾기 결과(지금까지 받은 공고에 나온 품목) */
export type BidCandidate = { no: string; name: string; noticeCount: number };

export const isTopic = (value: unknown): value is Topic => value === "bid" || value === "news" || value === "regulation";
export const isKind = (value: unknown): value is KeywordKind | "" =>
  value === "" || value === "ko_query" || value === "en_term" || value === "ko_exclude" || value === "hs_code";
