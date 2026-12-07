// 사업자번호로 지금 영업 중인지 확인하는 외부 서비스(국세청)의 모양.
// 지도 · AI 로 찾은 거래처가 실제로 영업 중인 사업자인지 확인하는 용도(번호로 상호를 찾는 기능은 없다).

export type BusinessStatus = {
  /** 숫자 10자리 사업자번호 */
  bno: string;
  /** "계속사업자" · "휴업자" · "폐업자" · "등록되지 않은 번호" */
  status: string;
  /** 계속사업자면 true */
  active: boolean;
  /** 과세 유형. 예: "부가가치세 일반과세자". 모르면 빈 값 */
  taxType: string;
  /** 폐업일(YYYY-MM-DD). 없으면 빈 값 */
  closedOn: string;
};

export type BusinessStatusCheck = {
  /** 키가 없는 샘플 구현이면 true(확인하지 않음) */
  isSample: boolean;
  check(bno: string): Promise<BusinessStatus>;
};
