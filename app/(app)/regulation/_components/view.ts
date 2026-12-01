// 화면 주소(?tab=&filter=&period=&from=&to=&page=&kind=&type=&applies=&sort=&item=)와 표시 글자를 다루는 도구. 서버·클라이언트 어디서나 쓸 수 있다.

export type Tab = "changes" | "items" | "laws" | "recipients";
/**
 * ?filter=failed 는 예전 "조회 실패" 카드 주소. 지금은 목록을 거르지 않고 확인 상태 상자를 펼친 채로 보여 준다
 * (바뀐 규제·법령은 구분 거르기 ?kind= 로 합침).
 */
export type Filter = "failed";
/**
 * 바뀐 내역 기간: 최근 7일(기본, 주소에 기간 값이 없을 때) / 30일 / 전체(?period=all, 기간 없음) / 기간 설정(?from=&to=).
 * 기간 설정은 from·to 중 하나만 있어도 된다(to 없으면 오늘까지, from 없으면 처음부터).
 */
export type Period = 7 | 30 | "all" | "range";
/** 구분: 법령 / 규제 */
export type ListKind = "law" | "regulation";
/** 변경 내용: 신설 / 삭제 / 변경(규제) / 개정(법령) */
export type ListType = "added" | "removed" | "modified" | "revised";
/** 일자: 최신 순(기본) / 오래된 순 */
export type ListSort = "new" | "old";
/** 적용 여부(주소 값 → 화면 말). 화면 말은 applicability.ts Applies와 같다. */
export const APPLIES_CODES = {
  always: "항상",
  check: "확인 필요",
  common: "공통 적용",
  use: "용도에 따라",
  none: "해당 없음(다른 물질)",
} as const;
export type AppliesCode = keyof typeof APPLIES_CODES;

export type ViewState = {
  tab: Tab;
  filter: Filter | null;
  period: Period; // ?period=7|30|all, ?from=&to= 이면 "range" (기본 7)
  from: string | null; // 기간 설정 시작일 YYYY-MM-DD (period가 "range"일 때만)
  to: string | null; // 기간 설정 종료일 YYYY-MM-DD (period가 "range"일 때만)
  page: number; // ?page=2 (기본 1)
  kind: ListKind | null; // ?kind=law|regulation (예전 ?filter=law|regulation 도 같은 뜻으로 읽는다)
  type: ListType | null; // ?type=added|removed|modified|revised
  applies: AppliesCode | null; // ?applies=always|check|common|use|none
  sort: ListSort; // ?sort=old (기본 new)
  item: number | null; // ?item=품목 번호
  q: string; // 품목 검색어
  hsIssues: boolean; // 품목 탭에서 "HS 코드 확인 필요" 품목만 (?hs=issues)
};

const TABS: Tab[] = ["changes", "items", "laws", "recipients"];
const KINDS: ListKind[] = ["law", "regulation"];
const TYPES: ListType[] = ["added", "removed", "modified", "revised"];

export function parseView(sp: Record<string, string | string[] | undefined>): ViewState {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const tab = TABS.includes(one("tab") as Tab) ? (one("tab") as Tab) : "changes";
  const legacy = one("filter"); // 예전 카드 주소 ?filter=law|regulation
  const kindRaw = one("kind") ?? legacy;
  const p = one("period");
  let from = validDay(one("from"));
  let to = validDay(one("to"));
  if (from && to && from > to) [from, to] = [to, from]; // 주소를 손으로 고쳐 거꾸로 들어오면 바꿔 읽는다
  const period: Period = from || to ? "range" : p === "30" ? 30 : p === "all" ? "all" : 7;
  const pageNo = Number(one("page"));
  const itemNo = Number(one("item"));
  const applies = one("applies");
  return {
    tab,
    filter: legacy === "failed" ? "failed" : null,
    period,
    from: period === "range" ? from : null,
    to: period === "range" ? to : null,
    page: Number.isInteger(pageNo) && pageNo > 1 ? Math.min(pageNo, 10_000) : 1,
    kind: KINDS.includes(kindRaw as ListKind) ? (kindRaw as ListKind) : null,
    type: TYPES.includes(one("type") as ListType) ? (one("type") as ListType) : null,
    applies: applies && applies in APPLIES_CODES ? (applies as AppliesCode) : null,
    sort: one("sort") === "old" ? "old" : "new",
    item: Number.isInteger(itemNo) && itemNo > 0 && itemNo < 100_000 ? itemNo : null,
    q: (one("q") ?? "").slice(0, 50),
    hsIssues: tab === "items" && one("hs") === "issues",
  };
}

/** YYYY-MM-DD이고 실제로 있는 날짜면 그대로, 아니면 null */
export function validDay(v: string | undefined | null): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

const PAGE_RESET_KEYS: (keyof ViewState)[] = ["filter", "period", "from", "to", "tab", "kind", "type", "applies", "sort", "item"];

/** 지금 상태에서 일부만 바꾼 주소. 거르기·정렬·기간·탭을 바꾸면(page를 따로 주지 않으면) 1페이지로 돌아간다. */
export function viewHref(base: ViewState, change: Partial<ViewState>): string {
  const resetPage = PAGE_RESET_KEYS.some((k) => k in change) && !("page" in change);
  const v = { ...base, ...change, ...(resetPage ? { page: 1 } : {}) };
  const p = new URLSearchParams();
  if (v.tab !== "changes") p.set("tab", v.tab);
  if (v.tab === "changes") {
    // ?filter=failed 는 들어올 때만 읽는다(확인 상태 상자 펼치기). 화면 안 링크에는 다시 붙이지 않는다.
    if (v.kind) p.set("kind", v.kind);
    if (v.type) p.set("type", v.type);
    if (v.applies) p.set("applies", v.applies);
    if (v.sort !== "new") p.set("sort", v.sort);
    if (v.item != null) p.set("item", String(v.item));
    if (v.period === "range") {
      if (v.from) p.set("from", v.from);
      if (v.to) p.set("to", v.to);
      if (!v.from && !v.to) p.set("period", "all"); // 둘 다 비면 기간 없음
    } else if (v.period !== 7) p.set("period", String(v.period));
    if (v.page > 1) p.set("page", String(v.page));
  }
  if (v.tab === "items" && v.q) p.set("q", v.q);
  if (v.tab === "items" && v.hsIssues) p.set("hs", "issues");
  const s = p.toString();
  return s ? `/regulation?${s}` : "/regulation";
}

export const FILTER_LABEL: Record<Filter, string> = { failed: "조회 실패" };
export const KIND_LABEL: Record<ListKind, string> = { law: "법령", regulation: "규제" };
export const TYPE_LABEL: Record<ListType, string> = { added: "신설", removed: "삭제", modified: "변경", revised: "개정" };
export const SORT_LABEL: Record<ListSort, string> = { new: "최신 순", old: "오래된 순" };

export const PERIOD_LABEL: Record<string, string> = { "7": "최근 7일", "30": "최근 30일", all: "전체 기간" };

/** 기간 칩 글자: "최근 7일", "2026-11-01 ~ 2026-11-30", "처음 ~ 2026-11-30", "2026-11-01 ~ 오늘". 전체 기간이면 null */
export function periodChipText(v: Pick<ViewState, "period" | "from" | "to">): string | null {
  if (v.period === "all") return null;
  if (v.period === "range") return `${v.from ?? "처음"} ~ ${v.to ?? "오늘"}`;
  return PERIOD_LABEL[String(v.period)];
}

/**
 * 바뀐 내역 목록의 칸(구분 | 대상 법령·품목 | 변경 내용 | 적용 여부 | 일자). 머리줄(changes-tab.tsx)과 줄(change-item.tsx)이 같은 값을 쓴다.
 * 머리줄과 줄은 서로 다른 grid라서, 내용에 따라 너비가 바뀌는 칸(auto)을 쓰지 않는다. 고정 너비(구분 64px, 적용 여부 120px, 일자 170px)와
 * 비율 칸(대상 법령·품목 1.3 : 변경 내용 1.7)만 써서, 같은 너비의 상자 안에서는 칸 위치가 정확히 같다.
 * 표 전체 최대 너비는 LIST_MAX_W(넓은 화면에서 가운데가 휑하지 않게). 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다.
 */
export const LIST_COLS_MD = "md:grid-cols-[64px_minmax(0,1.3fr)_minmax(0,1.7fr)_120px_170px]";
export const LIST_GAP = "gap-x-2.5 px-1";
export const LIST_MAX_W = "max-w-[1280px]";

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
