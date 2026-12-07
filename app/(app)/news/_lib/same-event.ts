// 이 파일은 "제목은 달라도 같은 사건"인 기사를 하나만 남기는 역할을 한다. (2026-12-07 사용자 결정)
// 예: "태국, 월요일부터 광산용 화학물질 수출 금지" / "미얀마 군정 … 태국은 화학물질 수출 금지 추진" /
//     "USA Rare Earth, 태국의 대미얀마 화학제품 수출 규제로 매출 증대 기대" → 하나만
//     수에즈 운하 복귀 소식(수입 증가·유럽 항만 혼잡·선사 복귀 계획) → 하나만
// 같은 사건 = 3일 안에, 같은 종류의 무역 조치(수출 제한·반덤핑 등)와 같은 나라, 그리고 둘 다 화학·품목 기사.
//            운하(수에즈·파나마·홍해)는 같은 운하 이름만 같으면 된다.
// 제목이 비슷한 기사 합치기(text.ts 의 dedupeSimilar)와 AI 같은 기사 찾기로 못 잡은 것을 잡는다.
// 목록마다(탭·분류·품목마다) 따로 적용한다. 다른 탭에 있는 같은 기사는 지우지 않는다. 화면 코드와 테스트가 함께 쓴다(DB 안 부름).

import type { NewsArticle } from "./collect";
import { titleHas, withoutLookalikes } from "./importance";

const DAY_MS = 24 * 60 * 60 * 1000;
/** 이 날수 안에 나온 기사끼리만 같은 사건으로 본다 */
export const SAME_EVENT_DAYS = 3;

/** 같은 종류로 보는 무역 조치 말 (한국어 번역 제목과 영어 원문 제목 모두) */
const TRADE_GROUPS: [string, string[]][] = [
  ["수출 제한", ["수출 금지", "수출금지", "수출 규제", "수출 통제", "수출통제", "수출 제한", "수출 중단", "export ban", "export curb", "export control", "export restriction"]],
  ["수입 제한", ["수입 금지", "수입금지", "수입 규제", "수입 제한", "import ban"]],
  ["반덤핑", ["반덤핑", "덤핑", "anti-dumping", "antidumping"]],
  ["상계관세", ["상계관세", "countervailing"]],
  ["세이프가드", ["세이프가드", "safeguard"]],
];

/** 운하·항로: 이름만 같으면 같은 사건 (해상 물류 소식) */
const ROUTES: [string, string[]][] = [
  ["수에즈", ["수에즈", "suez"]],
  ["파나마", ["파나마 운하", "panama canal"]],
  ["홍해", ["홍해", "red sea"]],
  ["호르무즈", ["호르무즈", "hormuz"]],
];

/** 나라 이름 (한국어 번역 제목 기준). 같은 나라가 하나라도 겹쳐야 같은 사건이다 */
const PLACES = [
  "중국", "미국", "인도", "태국", "미얀마", "베트남", "인도네시아", "말레이시아", "필리핀", "일본", "한국", "대만",
  "러시아", "우크라이나", "벨라루스", "카자흐", "유럽", "EU", "독일", "프랑스", "영국", "튀르키예", "터키",
  "사우디", "이란", "이집트", "모로코", "나이지리아", "알제리", "앙골라", "남아공", "브라질", "아르헨티나", "칠레",
  "캐나다", "멕시코", "호주", "파키스탄", "방글라데시", "스리랑카", "EAEU",
];

function textOf(a: NewsArticle): string {
  return withoutLookalikes(`${a.titleKo ?? ""} ${a.title}`.toLowerCase());
}

function hasAnyWord(t: string, words: string[]): boolean {
  return words.some((w) => titleHas(t, w.toLowerCase()));
}

type EventKey = { kind: string; places: string[]; at: number };

function eventKey(a: NewsArticle, chemicalWords: string[]): EventKey | null {
  const t = textOf(a);
  const at = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
  const route = ROUTES.find(([, words]) => hasAnyWord(t, words));
  if (route) return { kind: `route:${route[0]}`, places: [], at };
  const trade = TRADE_GROUPS.find(([, words]) => hasAnyWord(t, words));
  if (!trade || !hasAnyWord(t, chemicalWords)) return null;
  const places = PLACES.filter((p) => t.includes(p.toLowerCase()));
  if (places.length === 0) return null; // 나라를 모르면 합치지 않는다 (다른 나라 소식을 잘못 합치지 않게)
  return { kind: `trade:${trade[0]}`, places, at };
}

const IMPORTANCE_RANK: Record<NewsArticle["importance"], number> = { 긴급: 0, 주의: 1, 일반: 2 };

/**
 * 같은 사건을 다룬 기사는 하나만 남긴다. 남는 기사는 그 사건의 첫 기사 자리에 놓인다(목록 순서는 그대로).
 * 남길 기사 고르기: 중요도가 높은 것 → 원문 제목에도 무역 조치·운하 말이 있는 것(사건을 직접 다룬 기사.
 *   예: "Thailand Mining-Chemical Export Ban" 을 "USA Rare Earth Could Gain From Thai Curbs" 보다 앞에) → 목록에서 앞에 온 것.
 * chemicalWords: 화학·품목 기사로 볼 말 (회사 품목 이름 + 화학 말)
 */
export function dropSameEvent<T extends NewsArticle>(items: T[], chemicalWords: string[]): T[] {
  const clusters: { key: EventKey; members: T[] }[] = [];
  const clusterOf = new Map<T, (typeof clusters)[number]>();
  for (const a of items) {
    const key = eventKey(a, chemicalWords);
    if (!key) continue;
    const found = clusters.find(
      ({ key: k }) =>
        k.kind === key.kind &&
        Math.abs(k.at - key.at) <= SAME_EVENT_DAYS * DAY_MS &&
        (key.kind.startsWith("route:") || k.places.some((p) => key.places.includes(p))),
    );
    if (found) found.members.push(a);
    else clusters.push({ key, members: [a] });
    clusterOf.set(a, found ?? clusters[clusters.length - 1]);
  }
  const direct = (a: T) => {
    const en = a.title.toLowerCase();
    return [...TRADE_GROUPS, ...ROUTES].some(([, words]) => words.some((w) => /^[a-z]/.test(w) && titleHas(en, w))) ? 0 : 1;
  };
  const best = new Map<(typeof clusters)[number], T>();
  for (const c of clusters) {
    const ranked = [...c.members].sort(
      (x, y) => IMPORTANCE_RANK[x.importance] - IMPORTANCE_RANK[y.importance] || direct(x) - direct(y),
    );
    best.set(c, ranked[0]);
  }
  const out: T[] = [];
  const placed = new Set<(typeof clusters)[number]>();
  for (const a of items) {
    const c = clusterOf.get(a);
    if (!c) out.push(a);
    else if (!placed.has(c)) {
      placed.add(c);
      out.push(best.get(c)!);
    }
  }
  return out;
}

/**
 * 목록을 묶음(탭·분류·품목)마다 나눠 같은 사건을 하나만 남긴다. 원래 순서는 그대로.
 * groupOf: 기사가 어느 묶음에 보이는지 (같은 묶음 안에서만 합친다)
 */
export function dropSameEventByGroup<T extends NewsArticle>(items: T[], chemicalWords: string[], groupOf: (a: T) => string): T[] {
  const groups = new Map<string, T[]>();
  for (const a of items) {
    const g = groupOf(a);
    groups.set(g, [...(groups.get(g) ?? []), a]);
  }
  const keep = new Set<T>();
  for (const list of groups.values()) for (const a of dropSameEvent(list, chemicalWords)) keep.add(a);
  return items.filter((a) => keep.has(a));
}
