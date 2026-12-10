// 처음 보는 전화번호의 거래처명(아파트 · 기관 · 기업)을 찾는 외부 서비스의 모양

/** 후보를 찾은 곳: 공동주택 공공자료(K-apt) · 기업 공시(DART) · 카카오맵 · 구글 지도 · AI 웹 검색 */
export type CandidateSource = "apt" | "dart" | "kakao" | "google" | "ai";

export type PhoneCandidate = {
  name: string;
  sido: string;
  sigungu: string;
  addressDetail: string;
  /** 직원이 맞는지 확인할 수 있는 출처 주소. 없으면 빈 값 */
  sourceUrl: string;
  /** 찾은 곳(없으면 AI 웹 검색) */
  source?: CandidateSource;
  /** 업종(지도 서비스가 주는 분류. 예: "화학제품 제조"). 없으면 빈 값 */
  category?: string;
  /** 관리사무소 전화 · 팩스(공동주택 공공자료일 때). 고르면 빈 사무실번호 · 팩스 칸을 채운다 */
  tel?: string;
  fax?: string;
};

export type PhoneLookup = {
  /** 샘플 구현이면 true. 화면에 가짜 후보라고 표시한다. */
  isSample: boolean;
  /** digits 는 숫자만 있는 전화번호. 못 찾으면 빈 목록 */
  find(digits: string): Promise<PhoneCandidate[]>;
};
