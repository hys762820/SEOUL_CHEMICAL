// 화면 주소(?tab=...&filter=...&period=...&page=...)와 표시 글자를 다루는 도구. 서버·클라이언트 어디서나 쓸 수 있다.

export type Tab = "changes" | "items" | "laws" | "recipients";
export type Filter = "regulation" | "law" | "failed";
/** 바뀐 내역 기간: 최근 7일(기본) / 30일 / 전체 */
export type Period = 7 | 30 | "all";

export type ViewState = {
  tab: Tab;
  filter: Filter | null;
  period: Period; // ?period=7|30|all (기본 7)
  page: number; // ?page=2 (기본 1)
  q: string; // 품목 검색어
  hsIssues: boolean; // 품목 탭에서 "HS 코드 확인 필요" 품목만 (?hs=issues)
};

const TABS: Tab[] = ["changes", "items", "laws", "recipients"];
const FILTERS: Filter[] = ["regulation", "law", "failed"];

export function parseView(sp: Record<string, string | string[] | undefined>): ViewState {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const tab = TABS.includes(one("tab") as Tab) ? (one("tab") as Tab) : "changes";
  const filter = FILTERS.includes(one("filter") as Filter) ? (one("filter") as Filter) : null;
  const p = one("period");
  const period: Period = p === "30" ? 30 : p === "all" ? "all" : 7;
  const pageNo = Number(one("page"));
  return {
    tab,
    filter,
    period,
    page: Number.isInteger(pageNo) && pageNo > 1 ? Math.min(pageNo, 10_000) : 1,
    q: (one("q") ?? "").slice(0, 50),
    hsIssues: tab === "items" && one("hs") === "issues",
  };
}

/** 지금 상태에서 일부만 바꾼 주소. 거르기·기간·탭을 바꾸면(page를 따로 주지 않으면) 1페이지로 돌아간다. */
export function viewHref(base: ViewState, change: Partial<ViewState>): string {
  const resetPage = ("filter" in change || "period" in change || "tab" in change) && !("page" in change);
  const v = { ...base, ...change, ...(resetPage ? { page: 1 } : {}) };
  const p = new URLSearchParams();
  if (v.tab !== "changes") p.set("tab", v.tab);
  if (v.tab === "changes" && v.filter) p.set("filter", v.filter);
  if (v.tab === "changes" && v.period !== 7) p.set("period", String(v.period));
  if (v.tab === "changes" && v.page > 1) p.set("page", String(v.page));
  if (v.tab === "items" && v.q) p.set("q", v.q);
  if (v.tab === "items" && v.hsIssues) p.set("hs", "issues");
  const s = p.toString();
  return s ? `/regulation?${s}` : "/regulation";
}

export const FILTER_LABEL: Record<Filter, string> = {
  regulation: "바뀐 규제",
  law: "바뀐 법령",
  failed: "조회 실패",
};

export const PERIOD_LABEL: Record<string, string> = { "7": "최근 7일", "30": "최근 30일", all: "전체" };

/**
 * 바뀐 내역 목록의 칸(구분 | 이름 | 무엇이 바뀌었나 | 해당 여부 | 날짜). 머리줄(changes-tab.tsx)과 줄(change-item.tsx)이 같은 값을 쓴다.
 * 머리줄과 줄은 서로 다른 grid라서, 내용에 따라 너비가 바뀌는 칸(auto)을 쓰지 않고 1fr 하나와 고정 너비만 쓴다(칸 위치가 같게).
 * 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다.
 */
export const LIST_COLS_MD = "md:grid-cols-[64px_200px_minmax(0,1fr)_136px_168px]";
export const LIST_GAP = "gap-x-3 px-1";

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
