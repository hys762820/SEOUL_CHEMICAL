// 이 파일은 기사 중요도 판단 역할을 한다.
// 제목에 정해 둔 단어가 있는지와, 회사 품목이 나오는지를 함께 보고 "긴급", "주의", "일반" 중 하나를 붙인다. AI는 쓰지 않는다.
//   - 긴급: 회사 품목 + 긴급 단어 (예: "중국, 요소 수출 통제", "India anti-dumping duty on caustic soda")
//   - 주의: 긴급 단어만 있거나 (예: "중국산 PVC 반덤핑"), 회사 품목 + 주의 단어 (예: "염화칼슘 가격 상승")
//   - 일반: 그 밖
// 품목 목록을 넘기지 않으면(빈 목록) 예전처럼 단어만 본다: 긴급 단어 → 긴급, 주의 단어 → 주의.

export type Importance = "긴급" | "주의" | "일반";

/** 제목에 이 중 하나가 있으면 "긴급" 후보 */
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

/** 제목에 이 중 하나가 있으면 "주의" 후보 */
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

/**
 * 말이 제목에 있는지 본다. 영어는 낱말 단위로만 본다 ("ban" 이 "urban" 에 걸리지 않게, "curb" 는 curbs 도 됨).
 * 한국어는 글자가 들어 있으면 된다.
 */
export function titleHas(titleLower: string, word: string): boolean {
  const w = word.toLowerCase();
  if (/^[a-z0-9][a-z0-9 \-]*$/.test(w)) {
    const escaped = w.replace(/[-]/g, "\\-");
    return new RegExp(`(^|[^a-z0-9])${escaped}`).test(titleLower);
  }
  return titleLower.includes(w);
}

/** 제목에서 중요도를 정한 말(긴급 단어 먼저, 없으면 주의 단어)을 찾는다. 화면에 "선정 이유"로 보여 준다. */
/** 선정 이유에 영어 단어가 걸렸을 때 화면에 보일 한국어 */
const REASON_KO: Record<string, string> = {
  ban: "금지",
  "anti-dumping": "반덤핑",
  tariff: "관세",
  halt: "중단",
  curb: "제한",
  "export restriction": "수출 제한",
  shortage: "부족",
  surge: "급등",
  spike: "급등",
  soar: "급등",
  "price hike": "가격 인상",
};

/** 선정 이유: 제목에서 걸린 긴급·주의 단어 (영어 단어는 한국어로 바꿔 보여 준다. 예: ban → 금지) */
export function importanceReason(title: string): string | undefined {
  const t = title.toLowerCase();
  const word = URGENT_WORDS.find((w) => titleHas(t, w)) ?? CAUTION_WORDS.find((w) => titleHas(t, w));
  return word ? (REASON_KO[word] ?? word) : undefined;
}

/**
 * 회사 품목 이름과 글자가 겹치지만 다른 물질인 말. 품목이 나오는지 볼 때 제목에서 먼저 지운다.
 * (예: "리튬인산철 배터리 반덤핑"이 "인산" 기사로 잡혀 긴급·회사 관련이 되지 않게)
 */
export const PRODUCT_LOOKALIKE_WORDS = ["인산철", "lfp"];

/** 소문자 제목에서 품목과 헷갈리는 말을 지운다 */
export function withoutLookalikes(titleLower: string): string {
  return PRODUCT_LOOKALIKE_WORDS.reduce((t, w) => t.replaceAll(w, " "), titleLower);
}

/** 제목을 보고 중요도를 정한다. productWords 는 회사 품목 이름들(한국어·영어). */
export function judgeImportance(title: string, productWords: string[] = []): Importance {
  const t = title.toLowerCase();
  const urgent = URGENT_WORDS.some((w) => titleHas(t, w));
  const caution = CAUTION_WORDS.some((w) => titleHas(t, w));

  if (productWords.length === 0) return urgent ? "긴급" : caution ? "주의" : "일반";

  const forProduct = withoutLookalikes(t);
  const aboutProduct = productWords.some((w) => titleHas(forProduct, w));
  if (urgent && aboutProduct) return "긴급";
  if (urgent || (caution && aboutProduct)) return "주의";
  return "일반";
}
