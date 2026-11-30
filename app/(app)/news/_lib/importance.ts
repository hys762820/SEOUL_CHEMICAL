// 이 파일은 기사 중요도 판단 역할을 한다.
// 제목에 정해 둔 단어가 있는지만 보고 "긴급", "주의", "일반" 중 하나를 붙인다. AI는 쓰지 않는다.

export type Importance = "긴급" | "주의" | "일반";

/** 제목에 이 중 하나가 있으면 "긴급" */
export const URGENT_WORDS = [
  "금지",
  "통제",
  "반덤핑",
  "관세",
  "중단",
  "수출 제한",
  "화재",
  "폭발",
  "ban",
  "anti-dumping",
  "tariff",
  "halt",
  "curb",
  "export restriction",
];

/** 제목에 이 중 하나가 있으면 "주의" (긴급 단어가 없을 때) */
export const CAUTION_WORDS = [
  "급등",
  "폭등",
  "상승",
  "인상",
  "급락",
  "부족",
  "품귀",
  "수급",
  "shortage",
  "surge",
  "spike",
  "soar",
  "price hike",
];

/** 제목을 보고 중요도를 정한다. 영어는 대소문자를 가리지 않는다. 긴급 단어를 먼저 본다. */
export function judgeImportance(title: string): Importance {
  const t = title.toLowerCase();
  if (URGENT_WORDS.some((w) => t.includes(w.toLowerCase()))) return "긴급";
  if (CAUTION_WORDS.some((w) => t.includes(w.toLowerCase()))) return "주의";
  return "일반";
}
