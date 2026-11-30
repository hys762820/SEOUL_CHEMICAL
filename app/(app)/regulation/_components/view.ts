// 화면 주소(?tab=...&filter=...)와 표시 글자를 다루는 도구. 서버·클라이언트 어디서나 쓸 수 있다.

export type Tab = "changes" | "items" | "laws" | "recipients";
export type Filter = "regulation" | "law" | "check" | "failed";

export type ViewState = {
  tab: Tab;
  filter: Filter | null;
  hideReviewed: boolean; // "확인한 것도 보기"를 끈 상태
  q: string; // 품목 검색어
  hsIssues: boolean; // 품목 탭에서 "HS 코드 확인 필요" 품목만 (?hs=issues)
};

const TABS: Tab[] = ["changes", "items", "laws", "recipients"];
const FILTERS: Filter[] = ["regulation", "law", "check", "failed"];

export function parseView(sp: Record<string, string | string[] | undefined>): ViewState {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const tab = TABS.includes(one("tab") as Tab) ? (one("tab") as Tab) : "changes";
  const filter = FILTERS.includes(one("filter") as Filter) ? (one("filter") as Filter) : null;
  return {
    tab,
    filter,
    hideReviewed: one("reviewed") === "hide",
    q: (one("q") ?? "").slice(0, 50),
    hsIssues: tab === "items" && one("hs") === "issues",
  };
}

/** 지금 상태에서 일부만 바꾼 주소. */
export function viewHref(base: ViewState, change: Partial<ViewState>): string {
  const v = { ...base, ...change };
  const p = new URLSearchParams();
  if (v.tab !== "changes") p.set("tab", v.tab);
  if (v.tab === "changes" && v.filter) p.set("filter", v.filter);
  if (v.tab === "changes" && v.hideReviewed) p.set("reviewed", "hide");
  if (v.tab === "items" && v.q) p.set("q", v.q);
  if (v.tab === "items" && v.hsIssues) p.set("hs", "issues");
  const s = p.toString();
  return s ? `/regulation?${s}` : "/regulation";
}

export const FILTER_LABEL: Record<Filter, string> = {
  regulation: "바뀐 규제",
  law: "바뀐 법령",
  check: "확인 필요",
  failed: "조회 실패",
};

export const SOURCE_LABEL: Record<string, string> = {
  customs: "세관장확인",
  A: "A",
  B: "B",
  C: "C",
  law: "법령",
};

const SEOUL_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const SEOUL_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** 서울 시간 YYYY-MM-DD */
export function seoulDay(iso: string): string {
  return SEOUL_DATE.format(new Date(iso));
}

/** 서울 시간 YYYY-MM-DD HH:mm */
export function seoulDateTime(iso: string): string {
  const d = new Date(iso);
  return `${SEOUL_DATE.format(d)} ${SEOUL_TIME.format(d)}`;
}
