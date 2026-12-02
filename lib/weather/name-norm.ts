// 수신처 이름 정리 (분류용). 다른 파일을 import 하지 않는다(분석 스크립트가 node로 바로 읽음).
// 같은 함수를 공식 목록(K-apt·기관코드·알리오)과 수신처 이름에 똑같이 써야 비교가 맞는다.

/** 공백 정리 */
export const clean = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();

/**
 * 아파트 관리 주체를 뜻하는 말. 공식 단지명에는 없고 견적 이름에만 붙으므로 비교 전에 뺀다.
 * (분류 근거로 쓰지 않는다. 판단은 4단계 규칙 표를 따른다)
 */
export const MGMT_WORDS = ["입주자대표회의", "입주자대표회", "관리사무소", "관리사무실", "관리소", "아파트"];

/**
 * 비교용 핵심 이름: 괄호 안 내용 · 공백 · 관리 주체 말을 뺀다.
 * 예) "(충북) 가나 3단지 아파트 관리사무소" → "가나3단지"
 */
export function core(name: string): string {
  let s = clean(name)
    .replace(/\([^)]*\)|\[[^\]]*\]|（[^）]*）/g, "")
    .replace(/[\s·.,'"’‘“”-]/g, "");
  for (const w of MGMT_WORDS) s = s.split(w).join("");
  return s;
}

/** 숫자를 n으로 (3단지 → n단지, 2차 → n차) */
export const pattern = (s: string) => s.replace(/\d+/g, "n");

/** 끝말 후보: 핵심 이름의 마지막 1~4글자 (숫자는 n) */
export function endings(c: string): string[] {
  const p = pattern(c);
  const out: string[] = [];
  for (let k = 1; k <= 4 && k < p.length; k++) out.push(p.slice(-k));
  return out;
}
