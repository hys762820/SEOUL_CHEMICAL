// 기업 공시 정보를 받는 외부 서비스의 모양(금융감독원 전자공시 DART, OpenDART).

/** 고유번호 목록 한 줄 */
export type CorpListItem = {
  corpCode: string;
  name: string;
  /** 종목코드. 상장사가 아니면 빈 값 */
  stockCode: string;
};

/** 기업개황(번호 찾기에 쓰는 것만) */
export type CorpInfo = {
  corpCode: string;
  name: string;
  address: string;
  /** 대표 전화(받은 그대로, +82 만 0 으로. 없으면 빈 값) */
  tel: string;
  /** 팩스(받은 그대로, +82 만 0 으로. 없으면 빈 값) */
  fax: string;
};

export type CompanySource = {
  /** 샘플 구현이면 true(키 없음). 가짜 회사 2곳만 준다. */
  isSample: boolean;
  /** 전체 고유번호 목록(한 번에 받는다, 약 12만 곳) */
  list(): Promise<CorpListItem[]>;
  /** 회사 하나의 기업개황. 없는 회사면 null */
  info(corpCode: string): Promise<CorpInfo | null>;
};
