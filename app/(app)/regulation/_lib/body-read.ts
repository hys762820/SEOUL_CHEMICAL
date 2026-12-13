// 본문 읽기 결과 표시(2026-12-08, 70단계). 서버·실행 파일에서만 쓴다. migration 없이 걸린 말 칸(matched_terms)에만 적는다.
//
// - EU(eu-cellar): 제목에 품목이 없고 규제 단어로만 걸린 새 문서만 CELLAR 영어 본문 HTML 1번(overseas-check.ts readEuBodies).
//   본문(표 안팎 모두)에서 우리 품목 CAS 또는 영어 이름(다른 이름 포함, 단어 전체)이 나오면 그 품목 줄로 두고 걸린 말 "본문에 urea 언급".
//   하나도 없으면 화학 전반(화면 숨김, chem-broad.ts BROAD_LABEL)으로 바꾸고 걸린 말 "본문 확인: 품목 없음".
//   본문을 못 받았거나(오류·HTML 아님) 상한을 넘어 열지 못한 문서는 그대로 둔다(숨기지 않는다).
// - 베트남(vn-congbao): 65단계 부속표 규칙(상세 + DOCX)을 제목에 hóa chất·tiền chất 가 있는 새 문서까지 넓힌다(isCongbaoBodyTitle).
//   부속표에 우리 품목이 없으면 같은 두 글자로 숨김.
// - HS 6자리만(인도 관보·베트남 전자관보): 이름·CAS 없이 HS 코드로만 걸린 줄은 걸린 말에 "HS 6자리만 일치"를 더하고
//   화면 관련 품목 칸에 "확인 필요"(나라마다 6자리 뒤 번호가 달라 같은 6자리에 다른 물질도 들어간다).

import { chemicalIn } from "./chemical-match";
import { BROAD_LABEL } from "./chem-broad";
import { itemOverseasTerms } from "./overseas-names";
import type { ListItem } from "./item-list";
import { BODY_NONE_LABEL, bodyMentionLabel } from "./match-labels";

export { BODY_NONE_LABEL, HS6_ONLY_LABEL, bodyMentionLabel } from "./match-labels";

/** 본문을 읽고 품목이 없어 숨길 때의 걸린 말: 화학 전반 + 품목 없음 + 원래 규제 단어 */
export function bodyNoneTerms(words: readonly string[]): string[] {
  return [BROAD_LABEL, BODY_NONE_LABEL, ...words.filter((w) => w !== BROAD_LABEL && w !== BODY_NONE_LABEL)];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** CAS 번호가 글에 있는지(앞뒤에 숫자·하이픈이 붙지 않게) */
export function casIn(text: string, cas: string): boolean {
  return Boolean(cas) && new RegExp(`(?<![0-9-])${esc(cas)}(?![0-9-])`).test(text);
}

/** 영어 이름 단어 전체(대소문자 무시, 앞뒤에 글자·숫자·하이픈이 붙으면 아님: "polyphosphoric acid" 속 "phosphoric acid"는 아님) */
export function enWordIn(text: string, term: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}-])${esc(term)}(?![\\p{L}\\p{N}-])`, "iu").test(text);
}

/** EU 본문 줄 → 걸린 품목과 걸린 말("본문에 urea 언급", "본문에 CAS 57-13-6 언급"). 품목마다 말 하나(이름이 먼저) */
export function euBodyHits(lines: readonly string[], items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const text = lines.join("\n");
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const name = itemOverseasTerms(it, "en").find((n) => chemicalIn(text, n));
    const hit = chemicalIn(text, it.cas) ? `CAS ${it.cas}` : name;
    if (hit) out.push({ no: it.no, terms: [bodyMentionLabel(hit)] });
  }
  return out;
}

/** HS 로 걸린 말("HS 3102.10", "부속표 HS 2841.61.00", "HS 31021010") */
export function isHsTerm(t: string): boolean {
  return /^(?:부속표 )?HS [\d.\s]+$/.test(t);
}
