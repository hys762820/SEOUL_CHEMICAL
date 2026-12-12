// 간체 → 번체 글자 표(2026-12-10, 93단계 대만 국제무역서). 새 패키지 없이 품목 중국어 이름에 나오는 글자만 둔다(담당자 결정).
// 바뀌지 않는 글자도 표에 넣는다(같은 글자): 표에 없는 글자가 품목 이름에 나오면 시험(tw-trade.test.ts)이 실패해 사람이 더한다.
// 화면에서 더한 품목에 표에 없는 글자가 있으면 그 글자는 그대로 두고, 실행 기록 note 에 "번체 표에 없는 글자"로 알린다.

/** 간체 → 번체(같으면 같은 글자) */
export const ZH_HANT: Readonly<Record<string, string>> = {
  // 바뀌는 글자
  钙: "鈣", 钠: "鈉", 氢: "氫", 铵: "銨", 钾: "鉀", 镁: "鎂", 亚: "亞", 过: "過", 锰: "錳", 纤: "纖", 维: "維", 羟: "羥",
  // 같은 글자
  氯: "氯", 化: "化", 尿: "尿", 素: "素", 磷: "磷", 酸: "酸", 氧: "氧", 硫: "硫", 碳: "碳", 乙: "乙", 三: "三", 聚: "聚",
  葡: "葡", 萄: "萄", 糖: "糖", 高: "高", 代: "代", 硝: "硝", 甘: "甘", 油: "油", 甲: "甲", 二: "二", 丙: "丙", 醇: "醇", 一: "一",
};

const HAN = /\p{Script=Han}/u;

/** 간체 이름 → 번체. 표에 없는 한자는 그대로 두고 missing 에 모은다 */
export function toHant(s: string): { text: string; missing: string[] } {
  const missing: string[] = [];
  const text = [...s]
    .map((c) => {
      if (!HAN.test(c)) return c;
      const t = ZH_HANT[c];
      if (t) return t;
      missing.push(c);
      return c;
    })
    .join("");
  return { text, missing: [...new Set(missing)] };
}
