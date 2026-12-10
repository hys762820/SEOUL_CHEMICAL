// EU 식품첨가물 DB 화면 글자(98단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const EUFA_SOURCE: string = "eu-food-additives";
export const EUFA_SITE_KO = "EU 식품첨가물 DB";
/** 실행 기록 출처(상태 note "… | STATE:{…}" 는 eu-food-additives.ts 가 쓴다) */
export const EUFA_RUN_SOURCE = "regulation-overseas-eu-food-additives";
/** 출처 줄(집행위 legal notice: © European Union, CC BY 4.0, 출처·변경 표시) */
export const EUFA_SOURCE_LINE =
  "© European Union, 1995-2026. EU 식품·사료 정보 포털 식품첨가물 데이터베이스(Food and Feed Information Portal Database). CC BY 4.0. E번호·사용 조건을 옮기고 한국어로 정리했습니다(변경함).";
/** sameCase: 근거 규정이 같은 eu-cellar 개정 줄이 있으면 참고(메일 한 번) */
export const EUFA_LABEL = { baseline: "기준 등록", sameCase: "같은 개정(EU 관보)" } as const;
export const EUFA_KIND = { changed: "EU 식품첨가물 사용 조건 변경" } as const;
export const EUFA_SCREEN_URL = "https://ec.europa.eu/food/food-feed-portal/screen/food-additives/search";

// ---------- 식품 분류 이름(화면에만, 지문에는 쓰지 않음) ----------

export const EUFA_UNNAMED = "식품 분류(이름 확인 안 됨)";
/** 조건 줄들("식품 분류 <id> · …")에 나오는 분류 id(겹침 없이) */
export const eufaCategoryIds = (lines: readonly string[]) => [...new Set(lines.map((l) => l.match(/식품 분류 (\d+)/)?.[1]).filter((x): x is string => Boolean(x)))];
/** 분류 id → "번호 영어 이름"(못 찾으면 EUFA_UNNAMED). 분류 번호 순(1.9 → 1.10 → 13.1), 이름 확인 안 된 것은 뒤로 */
export function eufaCategoryNames(ids: readonly string[], cats: Readonly<Record<string, string>>): string[] {
  const known = ids.map((id) => cats[id]).filter((x): x is string => Boolean(x));
  known.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return [...known, ...ids.filter((id) => !cats[id]).map(() => EUFA_UNNAMED)];
}
const NAME_MAX = 40;
const cut = (s: string) => (s.length > NAME_MAX ? `${s.slice(0, NAME_MAX).trimEnd()}…` : s);
/**
 * '현재 적용 규제' 요약: "식품 분류 N개: 이름1, 이름2 외 N-2개". 앞 2개만, 이름 하나는 40자에서 자르고 "…".
 * 이름을 중간에서 자른 채 다음 이름을 붙이지 않는다(전체 목록은 품목 상세 펼침에서).
 */
export function eufaCategorySummary(count: number, names: readonly string[]): string {
  const shown = names.slice(0, 2).map(cut);
  const rest = Math.max(count - shown.length, 0);
  return `식품 분류 ${count}개${shown.length ? `: ${shown.join(", ")}${rest ? ` 외 ${rest}개` : ""}` : ""}`;
}

/**
 * 품목 상세 펼침용 전체 분류 이름: 최신 상태 note(eu-food-additives.ts eufaNoteWithState)의 lines·cats 에서 policyItemCode → 이름들.
 * 새로 저장하지 않고 기억한 상태에서 만든다. 읽지 못하면 빈 값(요약 줄만 보임)
 */
export function eufaFullCategoriesFromNote(note: string | null | undefined): Record<string, string[]> {
  const i = String(note ?? "").indexOf(" | STATE:");
  if (i < 0) return {};
  try {
    const v = JSON.parse(String(note).slice(i + " | STATE:".length)) as { lines?: Record<string, string[]>; cats?: Record<string, string> };
    return Object.fromEntries(Object.entries(v.lines ?? {}).map(([code, ls]) => [code, eufaCategoryNames(eufaCategoryIds(ls), v.cats ?? {})]));
  } catch {
    return {};
  }
}
