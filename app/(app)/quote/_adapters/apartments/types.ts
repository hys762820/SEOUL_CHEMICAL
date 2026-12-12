// 공동주택(아파트) 공공자료를 받는 외부 서비스의 모양(국토교통부 K-apt, 공공데이터포털).

/** 단지 목록 한 줄 */
export type AptListItem = {
  kaptCode: string;
  name: string;
  /** 시도(예: 서울특별시) */
  sido: string;
  sigungu: string;
  dong: string;
  bjdCode: string;
};

/** 단지 기본 정보(번호 찾기에 쓰는 것만) */
export type AptInfo = {
  kaptCode: string;
  name: string;
  roadAddress: string;
  jibunAddress: string;
  /** 관리사무소 연락처(받은 그대로, 없으면 빈 값) */
  tel: string;
  /** 관리사무소 팩스(받은 그대로, 없으면 빈 값) */
  fax: string;
};

export type ApartmentSource = {
  /** 샘플 구현이면 true(키 없음). 가짜 단지 2곳만 준다. */
  isSample: boolean;
  /** 전국 단지 목록 한 쪽. pageNo 는 1부터 */
  listPage(pageNo: number, rows: number): Promise<{ items: AptListItem[]; total: number }>;
  /** 단지 하나의 기본 정보. 없는 단지면 null */
  info(kaptCode: string): Promise<AptInfo | null>;
};
