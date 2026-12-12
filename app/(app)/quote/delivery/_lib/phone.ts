// 전화번호 모양 확인 (우리나라 번호 규칙). 엑셀·이력관리에 잘못 들어간 번호를 걸러 낸다.
// 문자: 010 휴대폰만. 전화 걸기: 아래 앞자리이면서 자릿수가 맞는 번호만.
//   02(서울) · 031~033 · 041~044 · 051~055 · 061~064(지역) 뒤 7~8자리, 010 · 070 뒤 8자리,
//   050x(안심번호) 뒤 8~9자리, 15xx · 16xx · 18xx(대표번호) 8자리

const digits = (v: string | null | undefined) => String(v ?? "").replace(/\D/g, "");

const CALLABLE = [
  /^02\d{7,8}$/,
  /^0(3[1-3]|4[1-4]|5[1-5]|6[1-4])\d{7,8}$/,
  /^010\d{8}$/,
  /^070\d{8}$/,
  /^050\d{8,9}$/,
  /^1[568]\d{6}$/,
];

/** 걸 수 있는 번호면 숫자만 (tel: 링크용), 아니면 null */
export function callableNumber(v: string | null | undefined): string | null {
  const d = digits(v);
  return CALLABLE.some((re) => re.test(d)) ? d : null;
}

/** 문자를 보낼 수 있는 번호(010 휴대폰)면 숫자만, 아니면 null */
export function smsNumber(v: string | null | undefined): string | null {
  const d = digits(v);
  return /^010\d{8}$/.test(d) ? d : null;
}
