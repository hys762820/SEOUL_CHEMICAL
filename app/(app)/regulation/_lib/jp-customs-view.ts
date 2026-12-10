// 일본 세관(customs.go.jp) 화면 글자(88단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const CUSTOMS_SOURCE: string = "jp-customs";
export const CUSTOMS_SITE_KO = "일본 세관(customs.go.jp)";
/** 출처 줄(PDL1.0: 출처 기재 + 가공 표시, 2026-12-10 담당자 결정) */
export const CUSTOMS_SOURCE_LINE =
  "일본: 출처 税関ホームページ(customs.go.jp), PDL1.0. 제목·번호·날짜·세율·링크를 옮기고 제목은 AI 번역(가공)했습니다.";

/** 특수관세 종류 원문 → 한국어 */
export const DUTY_KO: Readonly<Record<string, string>> = { 不当廉売関税: "반덤핑", 相殺関税: "상계관세", 緊急関税: "긴급관세" };
export const dutyKo = (kind: string) => DUTY_KO[kind] ?? kind;

/** 원산지 나라 코드(parse.ts originsOf) → 한국어 */
export const CUSTOMS_ORIGIN_KO: Readonly<Record<string, string>> = {
  KR: "한국",
  CN: "중국",
  TW: "대만",
  IN: "인도",
  ID: "인도네시아",
  VN: "베트남",
  TH: "태국",
  MY: "말레이시아",
  RU: "러시아",
  US: "미국",
};

/** 문서 종류(doc_type, 화면에 그대로 보이는 한국어) */
export const CUSTOMS_KIND = {
  news: "세관 공지",
  nomenclature: "품목 분류 개정",
  ruling: "품목 분류 회답",
} as const;

/** 걸린 말 표식 */
export const CUSTOMS_LABEL = {
  itemCheck: "품목 확인 필요",
  baseline: "기준 등록",
  sameEgov: "e-Gov 정령과 같음",
} as const;

/** 참고 줄(카드·메일·"새 문서"에 넣지 않음, 목록에는 보임): 처음 기준 등록 줄과 e-Gov 에 같은 정령이 이미 잡힌 줄 */
export const customsIsReference = (terms: readonly string[] | null | undefined) =>
  Boolean(terms?.some((t) => t === CUSTOMS_LABEL.baseline || t === CUSTOMS_LABEL.sameEgov));
