// 수집 장애 팝업의 [닫기] 기억(2026-12-13). 브라우저 localStorage 글자 하나를 읽고 고치는 순수 함수(failure-popup.tsx 가 부른다).
// - 장애 하나 = 출처 이름 + 품목 + 원인. 출처나 원인이 다르면 다른 장애라 닫은 기록과 상관없이 보인다.
// - 닫은 날부터 DISMISS_DAYS(7)일 동안 그 장애를 다시 띄우지 않고, 이어지고 있으면 7일 뒤 다시 보인다(메일의 failure-mail.ts 와 같은 간격).
// - 닫은 날보다 뒤에 시작한 실패는 복구된 뒤 다시 생긴 장애라 바로 보인다.
// - 화면에 띄울지만 정한다. 실패 기록·연속 날 수(failure-streak.ts)와 메일에는 관여하지 않는다.

export const DISMISS_DAYS = 7;

export type Dismissable = { label: string; item: string; cause: string; firstDay: string };

const idOf = (f: Dismissable) => [f.label, f.item, f.cause].join("|");
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const daysSince = (day: string, today: string) => Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
/** 닫은 지 0~6일(앞날로 적힌 기록은 믿지 않는다) */
const fresh = (day: string, today: string) => daysSince(day, today) >= 0 && daysSince(day, today) < DISMISS_DAYS;

/** 저장된 글자 → 장애마다 닫은 날. 못 읽으면 빈 기록. 예전 모양(닫은 날 글자 하나)은 parse 하지 않고 visibleFailures 가 본다 */
function readMap(raw: string | null): Record<string, string> {
  try {
    const v: unknown = JSON.parse(raw ?? "");
    if (v == null || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => isDay(e[1])));
  } catch {
    return {};
  }
}

/** 지금 보일 장애만 */
export function visibleFailures<T extends Dismissable>(failures: T[], raw: string | null, today: string): T[] {
  if (raw === today) return []; // 예전 모양: 오늘 [닫기]를 누른 브라우저는 오늘까지만 예전처럼
  const closed = readMap(raw);
  return failures.filter((f) => {
    const day = closed[idOf(f)];
    return !(day && fresh(day, today) && f.firstDay <= day);
  });
}

/** [닫기]: 지금 보이던 장애에 오늘을 적은 새 글자. 기간이 지난 기록은 지운다 */
export function dismissFailures(shown: Dismissable[], raw: string | null, today: string): string {
  const kept = Object.entries(readMap(raw)).filter(([, day]) => fresh(day, today));
  return JSON.stringify(Object.fromEntries([...kept, ...shown.map((f) => [idOf(f), today])]));
}
