/**
 * 우리 회사의 사업자등록번호. 업체 분석에서 다른 업체와 나란히 볼 때 쓴다.
 * 공개 저장소라 코드에 적지 않고 환경 변수 BID_OWN_BIZ_NO 로 받는다(숫자 10자리, 줄표는 있어도 된다).
 * 값이 없거나 형식이 맞지 않으면 null 을 주고, 화면은 비교 기능 없이 그 업체만 보여 준다.
 */
export function ownBizNo(): string | null {
  const digits = (process.env.BID_OWN_BIZ_NO ?? "").replace(/[-\s]/g, "");
  return /^\d{10}$/.test(digits) ? digits : null;
}
