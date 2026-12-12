// 환경설정 팝업의 공통 정의. 서버와 화면이 함께 쓴다(비밀 값 없음).

export type Topic = "bid" | "news" | "regulation";
export type KeywordKind = "ko_query" | "en_term" | "ko_exclude" | "hs_code";

/** 주제 탭. on/off = 품목을 켰을 때·껐을 때 상태 이름(각 탭 화면과 같은 말), sub = 품목의 sub 값 이름 */
export const TOPICS: { key: Topic; label: string; on: string; off: string; sub: string }[] = [
  { key: "news", label: "뉴스", on: "수집 중", off: "사용 안 함", sub: "영문명" },
  { key: "regulation", label: "규제", on: "알림 받음", off: "알림 끔", sub: "CAS 번호" },
  { key: "bid", label: "나라장터 입찰", on: "수집 중", off: "사용 안 함", sub: "세부품명번호" },
];

export const KEYWORD_LABEL: Record<KeywordKind, string> = {
  en_term: "해외 검색어",
  ko_query: "국내 검색어",
  ko_exclude: "국내 제외어",
  hs_code: "HS코드",
};

/** 주제마다 펼친 칸에 보일 키워드 묶음과, 환경설정에서 더할 수 있는지 */
/** 보기 전용 키워드(누르면 켜고 끄지 않음): 규제 HS코드(규제 탭이 지금 조회하는 10자리, 2026-12-11 규제 연동) */
export const READONLY_KINDS: readonly KeywordKind[] = ["hs_code"];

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
  /** 펼쳤을 때 보이는 값: 뉴스 영문명, 규제 CAS 번호, 입찰 세부품명번호 */
  sub?: string;
  tabEnabled: boolean;
  enabled: boolean;
  /** 환경설정에서 더한 품목(각 탭에는 아직 없음) */
  added?: boolean;
  /** 규제: 추가한 품목이라 뺄 수 있음(규제 표에서 빠짐, 2026-12-11 규제 연동) */
  removable?: boolean;
  /** 마지막 변경(서울 시각 "YYYY-MM-DD HH:mm")과 바꾼 사람. 환경설정에서 바꾼 것이 있으면 그것, 없으면 각 탭의 값 */
  changedAt?: string;
  changedBy?: string;
  /** 품목 줄 오른쪽에 보이는 짧은 말(입찰: 받은 공고 수) */
  note?: string;
  keywords: KeywordRow[];
};

export type TopicData = { topic: Topic; items: ItemRow[]; error?: string };

/** 환경설정에 저장하는 한 줄의 위치 */
export type ToggleTarget = { topic: Topic; itemKey: string; kind: KeywordKind | ""; keyword: string };

/** 품목 추가 입력. bid: code = 세부품명번호, news: en = 영문명, regulation: cas + hs(10자리, 쉼표로 여러 개) */
export type NewItem = { topic: Topic; name: string; code?: string; en?: string; cas?: string; hs?: string };

/** 입찰 품목 이름 찾기 결과(지금까지 받은 공고에 나온 품목) */
export type BidCandidate = { no: string; name: string; noticeCount: number };

/** 입찰 품목 찾기 결과 한 줄(받은 공고 또는 조달청 물품 목록). description·inUse 는 조달청 목록에서 찾았을 때만 */
export type BidFound = { no: string; name: string; noticeCount: number; description?: string | null; inUse?: boolean };

export const isTopic = (value: unknown): value is Topic => value === "bid" || value === "news" || value === "regulation";
export const isKind = (value: unknown): value is KeywordKind | "" =>
  value === "" || value === "ko_query" || value === "en_term" || value === "ko_exclude" || value === "hs_code";
