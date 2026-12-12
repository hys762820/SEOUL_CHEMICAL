/**
 * 가성소다 농도 나누기. DB나 외부 서비스를 부르지 않는다.
 * 가성소다는 농도(4.5%~50%)에 따라 톤당 낙찰 단가가 세 배 가까이 달라, 농도를 섞은 중앙값은 쓸 수 없다.
 * 농도는 공고명과 품목 규격에 적힌 '%'로 읽는다. 적혀 있지 않으면 '농도 모름'이다.
 */

export const GRADES = [
  { value: "low", label: "10% 미만" },
  { value: "mid", label: "10~30%" },
  { value: "high", label: "30% 이상" },
  { value: "unknown", label: "농도 모름" },
] as const;

export type GradeValue = (typeof GRADES)[number]["value"];

const GRADED_NAMES = ["가성소다", "수산화나트륨", "가성소오다"];

/** 농도로 나눠 봐야 하는 품목인지 */
export function isGradedItem(itemName: string | null | undefined): boolean {
  const name = (itemName ?? "").replace(/\s/g, "");
  return GRADED_NAMES.some((word) => name.includes(word));
}

/** 글에 적힌 농도(%). 1~60% 사이의 첫 값만 본다. 없으면 null. */
export function concentrationOf(text: string): number | null {
  for (const match of text.matchAll(/(\d+(?:\.\d+)?)\s*%/g)) {
    const value = Number(match[1]);
    if (value >= 1 && value <= 60) return value;
  }
  return null;
}

/** 공고명과 규격으로 정한 농도 구간 */
export function gradeOf(texts: Array<string | null | undefined>): GradeValue {
  const value = concentrationOf(texts.filter(Boolean).join(" "));
  if (value === null) return "unknown";
  return value < 10 ? "low" : value < 30 ? "mid" : "high";
}

export function parseGrade(value: string): (typeof GRADES)[number] | null {
  return GRADES.find((grade) => grade.value === value) ?? null;
}
