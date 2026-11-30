// 처음 보는 전화번호의 아파트명(기관명)을 찾는 외부 서비스의 모양

export type PhoneCandidate = {
  name: string;
  sido: string;
  sigungu: string;
  addressDetail: string;
  /** 직원이 맞는지 확인할 수 있는 출처 주소. 없으면 빈 값 */
  sourceUrl: string;
};

export type PhoneLookup = {
  /** 샘플 구현이면 true. 화면에 가짜 후보라고 표시한다. */
  isSample: boolean;
  /** digits 는 숫자만 있는 전화번호. 못 찾으면 빈 목록 */
  find(digits: string): Promise<PhoneCandidate[]>;
};
