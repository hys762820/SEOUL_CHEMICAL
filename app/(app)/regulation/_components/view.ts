import { formatDate, formatDateTime } from "../../../../lib/shared/date-format";

// 화면 주소(?tab=&period=&from=&to=&page=&kind=&type=&applies=&sort=&item=&view=&soon=&country=&dtype=)와 표시 글자를 다루는 도구. 서버·클라이언트 어디서나 쓸 수 있다.

export type Tab = "changes" | "schedule" | "items" | "laws" | "overseas" | "recipients";
// 예전 주소 ?filter=failed 는 무시한다(조회 실패는 3일 연속일 때만 팝업). 예전 ?filter=law|regulation 은 구분 거르기 ?kind= 로 읽는다.
/**
 * 변경 내역 기간: 최근 7일(기본, 주소에 기간 값이 없을 때) / 30일 / 전체(?period=all, 기간 없음) / 기간 설정(?from=&to=).
 * 기간 설정은 from·to 중 하나만 있어도 된다(to 없으면 오늘까지, from 없으면 처음부터).
 */
export type Period = 7 | 30 | 90 | "all" | "range";
/**
 * 구분: 법령 / 규제 / 예고(입법예고·행정예고, 2026-12-04. regulation_law_notices 를 읽는다)
 * + (2026-12-07, 51단계) 국회 법률안(법령 줄 중 본회의 가결) / 위험물·유해화학물질 지정(49단계 위험물 여부 줄 + 50단계 3 지정 고시 줄) / HS 코드(품목분류표 고시 줄)
 * + class = 품목 분류 변경(지정 + HS 줄 함께, "품목 분류 변경" 카드를 누를 때. 구분 메뉴에는 없다)
 */
export type ListKind = "law" | "regulation" | "notice" | "bill" | "hazmat" | "hs" | "class";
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

/** 시행·대응 일정 탭의 범위: 오늘부터 7일·30일(기본)·전체 / 지난 30일 */
export type ScheduleRange = 7 | 30 | "all" | "past";

export type ViewState = {
  tab: Tab;
  /** 시행·대응 일정 탭만(2026-12-13): ?range=7|all|past, 달력의 달 ?month=YYYY-MM(없으면 고른 날의 달·이번 달), 고른 날 ?day=YYYY-MM-DD */
  range: ScheduleRange;
  month: string | null;
  day: string | null;
  period: Period; // ?period=7|30|90|all, ?from=&to= 이면 "range" (기본 90, 62단계)
  from: string | null; // 기간 설정 시작일 YYYY-MM-DD (period가 "range"일 때만)
  to: string | null; // 기간 설정 종료일 YYYY-MM-DD (period가 "range"일 때만)
  page: number; // ?page=2 (기본 1). 변경 내역·해외 규제·관련 법령 목록(한 쪽 10줄 고정, 2026-12-03 줄 수 선택 없앰)
  kind: ListKind | null; // ?kind=law|regulation|notice (예전 ?filter=law|regulation 도 같은 뜻으로 읽는다)
  type: ListType | null; // ?type=added|removed|modified|revised
  applies: AppliesCode | null; // ?applies=always|check|common|use|none
  sort: ListSort; // ?sort=old (기본 new)
  item: number | null; // 첫 품목 번호(itemList[0]). 품목 탭은 이것 하나를 고른 것으로 본다
  itemList: number[]; // ?item=19,15,4 (쉼표). 변경 내역 품목 거르기(하나라도 해당하면 보임). 예전 ?item=19 도 그대로. 숫자가 아닌 값은 무시
  itemsView: "list" | "grid"; // 품목 탭 보기: 목록+상세(기본) / 한눈에 보기(?view=grid)
  soon: boolean; // 감시 중인 법령: 곧 시행·시행 예정 묶음만(?soon=1). 변경 내역 ?kind=hazmat&soon=1: 시행일이 오늘 이후인 지정 줄만(54단계)
  /** 변경 내역 탭 안 "감시 중인 법령" 보기(?watch=1, 2026-12-07 51단계에 관련 법령 탭을 옮김). 옛 주소 ?tab=laws 도 이 보기로 */
  lawWatch: boolean;
  lawSort: LawSort; // 관련 법령 탭 정렬(?lsort=eff|eff_old, 기본 name 이름 가나다순, 2026-12-05)
  q: string; // 검색창 검색어(?q=, 61단계: 목록이 있는 탭 모두. 탭을 옮겨도 남는다. 50자까지)
  hsIssues: boolean; // 품목 탭에서 "HS 코드 확인 필요" 품목만 (?hs=issues)
  countries: OverseasCountry[]; // 해외 규제 탭 나라 거르기(?country=US,JP, 여러 개). 비면 전체
  docKind: string | null; // 해외 규제 탭 문서 종류 거르기(?dtype=공고, 한국어 이름 · 이름 없는 종류는 원문 · 종류 없음은 "-"). 없으면 전체
  overseasSort: OverseasSort; // 해외 규제 탭 정렬(?sort=pub_old|eff|eff_old, 기본 pub 공포일 최신)
  /** 111단계: 해외 규제 탭 "새 문서만"(?new=1). 맨 위 "새 해외 문서" 카드·홈 카드를 누르면 켜져, 카드 숫자와 같은 줄만 보인다(참고 줄 뺌) */
  newOnly: boolean;
  /**
   * 고른 줄(?sel=, 2026-12-05 왼쪽 목록 + 오른쪽 상세). 변경 내역·예고·해외 규제·알림 받는 사람은 줄 번호, 관련 법령은 묶음 열쇠.
   * 없거나 지금 목록에 없으면 첫 줄. viewHref 는 바꿀 값에 sel 을 줄 때만 남긴다(거르기·쪽을 바꾸면 지워져 첫 줄로).
   */
  sel: string | null;
  /**
   * 왼쪽 표 한 쪽 줄 수(?size=, 2026-12-05). 넓은 화면에서 상자 높이를 재서 화면(fit-frame.tsx)이 정한다. 5~50, 없으면 10.
   * 주소에는 기본값(10)이 아닐 때만 남는다(메일·홈 링크는 기본 화면 값으로 만들어 들어가지 않는다).
   */
  size: number;
};

/** 한 쪽 줄 수 기본값·범위(?size=) */
export const DEFAULT_SIZE = 10;
export const MIN_SIZE = 5;
export const MAX_SIZE = 50;

/**
 * 해외 규제 탭 정렬: pub(기본) 공포일 최신 / pub_old 공포일 오래된 순 / eff 시행일 최신 / eff_old 시행일 오래된 순.
 * 값이 없는 줄("-")은 정렬 방향과 상관없이 늘 맨 뒤. 같으면 공포일 최신 → id.
 */
export type OverseasSort = "pub" | "pub_old" | "eff" | "eff_old";

/** 관련 법령 탭 정렬(2026-12-05): name 이름 순(기본) / eff 시행일 최신 / eff_old 시행일 오래된 순. 시행일이 없는 묶음은 늘 맨 뒤 */
export type LawSort = "name" | "eff" | "eff_old";

const OVERSEAS_SORTS: OverseasSort[] = ["pub", "pub_old", "eff", "eff_old"];

/** 해외 규제 탭 나라(주소 값 → 화면 이름). 버튼 순서 그대로. */
export const OVERSEAS_COUNTRIES = {
  CN: "중국",
  VN: "베트남",
  JP: "일본",
  AU: "호주",
  US: "미국",
  GB: "영국",
  AT: "오스트리아",
  SE: "스웨덴",
  IN: "인도",
  EU: "EU",
  CA: "캐나다",
  TW: "대만", // 2026-12-05, 36단계
} as const;
export type OverseasCountry = keyof typeof OVERSEAS_COUNTRIES;

const COUNTRY_ORDER = Object.keys(OVERSEAS_COUNTRIES);

/**
 * 목록 기본 기간(2026-12-08, 62단계 회사 요청): 변경 내역(규제·법령)·입법·행정예고·해외 규제 모두 최근 90일(주소에 ?period= 가 없을 때만).
 * 예전에는 변경 내역 7일, 해외 규제 30일. 요약 카드 숫자·카드 링크(최근 7일)·메일·홈·매일 확인 기준은 그대로.
 */
export const LIST_DEFAULT_PERIOD = 90;
/** 해외 규제 탭의 기본 기간(처음 본 날 기준). 62단계부터 다른 목록과 같은 90일 */
export const OVERSEAS_DEFAULT_PERIOD = LIST_DEFAULT_PERIOD;

const TABS: Tab[] = ["changes", "schedule", "items", "laws", "overseas", "recipients"];
const KINDS: ListKind[] = ["law", "regulation", "notice", "bill", "hazmat", "hs", "class"];
const TYPES: ListType[] = ["added", "removed", "modified", "revised"];

export function parseView(sp: Record<string, string | string[] | undefined>): ViewState {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  // 관련 법령 탭은 변경 내역 탭의 "감시 중인 법령" 보기로 옮겼다(51단계). 옛 주소 ?tab=laws 는 그 보기로
  const rawTab = TABS.includes(one("tab") as Tab) ? (one("tab") as Tab) : "changes";
  const lawWatch = rawTab === "laws" || (rawTab === "changes" && one("watch") === "1");
  const tab: Tab = rawTab === "laws" ? "changes" : rawTab;
  const legacy = one("filter"); // 예전 카드 주소 ?filter=law|regulation
  const kindRaw = one("kind") ?? legacy;
  const p = one("period");
  let from = validDay(one("from"));
  let to = validDay(one("to"));
  if (from && to && from > to) [from, to] = [to, from]; // 주소를 손으로 고쳐 거꾸로 들어오면 바꿔 읽는다
  // 기간 값이 없으면 모든 목록 90일(62단계)
  const period: Period =
    from || to ? "range" : p === "7" ? 7 : p === "30" ? 30 : p === "90" ? 90 : p === "all" ? "all" : LIST_DEFAULT_PERIOD;
  const pageNo = Number(one("page"));
  // ?item=19,15,4: 숫자인 것만, 겹치면 한 번, 적은 순서 그대로(없는 번호는 page.tsx가 지금 품목 목록으로 다시 거른다)
  const itemList = [
    ...new Set(
      (one("item") ?? "")
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n > 0 && n < 100_000),
    ),
  ].slice(0, 200);
  const applies = one("applies");
  const range = one("range");
  return {
    tab,
    range: tab !== "schedule" ? 30 : range === "7" ? 7 : range === "all" || range === "past" ? range : 30,
    month: tab === "schedule" && validDay(`${one("month")}-01`) ? (one("month") as string) : null,
    day: tab === "schedule" ? validDay(one("day")) : null,
    period,
    from: period === "range" ? from : null,
    to: period === "range" ? to : null,
    page: Number.isInteger(pageNo) && pageNo > 1 ? Math.min(pageNo, 10_000) : 1,
    kind: KINDS.includes(kindRaw as ListKind) ? (kindRaw as ListKind) : null,
    type: TYPES.includes(one("type") as ListType) ? (one("type") as ListType) : null,
    applies: applies && applies in APPLIES_CODES ? (applies as AppliesCode) : null,
    sort: one("sort") === "old" ? "old" : "new",
    item: itemList[0] ?? null,
    itemList,
    itemsView: one("view") === "grid" ? "grid" : "list",
    soon: one("soon") === "1",
    lawWatch,
    lawSort: one("lsort") === "eff" ? "eff" : one("lsort") === "eff_old" ? "eff_old" : "name",
    q: (one("q") ?? "").slice(0, 50),
    hsIssues: tab === "items" && one("hs") === "issues",
    countries:
      tab === "overseas"
        ? [...new Set((one("country") ?? "").split(",").map((c) => c.trim()))].filter((c): c is OverseasCountry => c in OVERSEAS_COUNTRIES)
        : [],
    docKind: tab === "overseas" && one("dtype") ? (one("dtype") as string).slice(0, 80) : null,
    overseasSort: tab === "overseas" && OVERSEAS_SORTS.includes(one("sort") as OverseasSort) ? (one("sort") as OverseasSort) : "pub",
    newOnly: tab === "overseas" && one("new") === "1",
    size: (() => {
      const n = Number(one("size"));
      return Number.isInteger(n) && n > 0 ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, n)) : DEFAULT_SIZE;
    })(),
    // 줄 번호나 묶음 열쇠("law|화장품법"). 목록의 열쇠와 같은지만 비교하므로 길이만 자른다
    sel: one("sel") ? (one("sel") as string).slice(0, 200) : null,
  };
}

/** YYYY-MM-DD이고 실제로 있는 날짜면 그대로, 아니면 null */
export function validDay(v: string | undefined | null): string | null {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

const PAGE_RESET_KEYS: (keyof ViewState)[] = ["q", "period", "from", "to", "tab", "kind", "type", "applies", "sort", "item", "itemList", "countries", "docKind", "overseasSort", "soon", "lawSort", "lawWatch", "range", "day"];

/** 지금 상태에서 일부만 바꾼 주소. 거르기·정렬·기간·탭을 바꾸면(page를 따로 주지 않으면) 1페이지로 돌아간다. ?size=(한 쪽 줄 수)는 기본값이 아닐 때 그대로 넘긴다. */
export function viewHref(base: ViewState, change: Partial<ViewState>): string {
  const resetPage = PAGE_RESET_KEYS.some((k) => k in change) && !("page" in change);
  const v = { ...base, ...change, ...(resetPage ? { page: 1 } : {}) };
  // 관련 법령 탭(예전 ?tab=laws)을 바꿀 값으로 주면 변경 내역 탭의 감시 중인 법령 보기(51단계)
  if (v.tab === "laws") {
    v.tab = "changes";
    v.lawWatch = true;
  }
  if (v.tab !== "changes") v.lawWatch = false;
  // 품목: itemList를 주면 그것, item만 주면 그 하나(태그·[이 품목 변경 내역]은 그 품목 하나로 바꾼다), 둘 다 없으면 지금 것
  const itemList =
    "itemList" in change ? (change.itemList ?? []) : "item" in change ? (change.item == null ? [] : [change.item]) : base.itemList;
  const p = new URLSearchParams();
  if (v.tab !== "changes") p.set("tab", v.tab);
  // 고른 품목은 어느 탭 주소에나 남긴다(변경 내역 → 품목 탭이면 그 품목이 골라짐). 탭 버튼으로 변경 내역에 갈 때만 tabs.tsx가 item을 뺀다.
  if (itemList.length > 0) p.set("item", itemList.join(","));
  // 기간(62단계): 기본(90일)이 아니면 어느 탭 주소에나 남긴다(탭을 오가도 그대로). 직접 지정은 ?from=&to=, 둘 다 비면 전체 기간
  if (v.period === "range") {
    if (v.from) p.set("from", v.from);
    if (v.to) p.set("to", v.to);
    if (!v.from && !v.to) p.set("period", "all");
  } else if (v.period !== LIST_DEFAULT_PERIOD) p.set("period", String(v.period));
  if (v.tab === "changes" && v.lawWatch) {
    p.set("watch", "1");
    if (v.soon) p.set("soon", "1");
    if (v.lawSort !== "name") p.set("lsort", v.lawSort);
    if (v.page > 1) p.set("page", String(v.page));
  } else if (v.tab === "changes") {
    if (v.kind) p.set("kind", v.kind);
    if (v.type) p.set("type", v.type);
    if (v.applies) p.set("applies", v.applies);
    if (v.sort !== "new") p.set("sort", v.sort);
    // 54단계 버그 고침(58단계): "시행 예정 N건" 링크의 soon 이 감시 중인 법령 보기에서만 주소에 남던 것
    if (v.soon && v.kind === "hazmat") p.set("soon", "1");
    if (v.page > 1) p.set("page", String(v.page));
  }
  // 검색어(61단계): 어느 탭 주소에나 남긴다(쪽 넘김·탭 이동·새로고침 뒤에도 그대로, 링크로 나눌 수 있게)
  if (v.q) p.set("q", v.q);
  if (v.tab === "items" && v.hsIssues) p.set("hs", "issues");
  if (v.tab === "items" && v.itemsView === "grid") p.set("view", "grid");
  // 품목 탭 왼쪽 목록·알림 받는 사람도 10줄씩 쪽 넘김(2026-12-05)
  if ((v.tab === "items" || v.tab === "recipients") && v.page > 1) p.set("page", String(v.page));
  if (v.tab === "schedule") {
    if (v.range !== 30) p.set("range", String(v.range));
    if (v.month) p.set("month", v.month);
    if (v.day) p.set("day", v.day);
    if (v.page > 1) p.set("page", String(v.page));
  }
  if (v.tab === "overseas") {
    if (v.countries.length) p.set("country", [...v.countries].sort((a, b) => COUNTRY_ORDER.indexOf(a) - COUNTRY_ORDER.indexOf(b)).join(","));
    if (v.docKind) p.set("dtype", v.docKind);
    if (v.overseasSort !== "pub") p.set("sort", v.overseasSort);
    if (v.newOnly) p.set("new", "1");
    if (v.page > 1) p.set("page", String(v.page));
  }
  // 한 쪽 줄 수: 기본값이 아니면 목록 탭 주소에 남긴다(탭을 오가도 다시 재지 않게)
  if (v.size !== DEFAULT_SIZE) p.set("size", String(v.size));
  // 고른 줄: 바꿀 값에 sel 을 준 주소에만(거르기·쪽·탭을 바꾸면 지워져 첫 줄로)
  if ("sel" in change && change.sel) p.set("sel", change.sel);
  const s = p.toString().replace(/%2C/g, ","); // ?item=19,15,4 는 쉼표 그대로 보이게
  return s ? `/regulation?${s}` : "/regulation";
}

/**
 * 111단계(2026-12-11): 입법·행정예고 한 줄을 바로 여는 주소(변경 내역 탭 · 구분 예고 · 기간 전체 · 그 줄 ?sel=).
 * 홈 "다가오는 기한"의 의견 마감 줄(public.ts getRegulationDeadlines)이 쓴다. 화면은 sel 이 있는 쪽을 열고 그 줄 상세를 보인다(notice-screen.ts pageForSel).
 */
export function noticeHref(base: ViewState, noticeId: number): string {
  return viewHref(base, { tab: "changes", kind: "notice", lawWatch: false, period: "all", from: null, to: null, item: null, itemList: [], q: "", sel: String(noticeId) });
}

export const KIND_LABEL: Record<ListKind, string> = {
  regulation: "규제",
  law: "법령",
  notice: "입법·행정예고",
  bill: "국회 법률안",
  hazmat: "위험물·유해화학물질 지정",
  hs: "HS 코드",
  class: "품목 분류 변경(지정·HS 코드)",
};

/**
 * 요약 카드 4개의 이름과 누르면 갈 곳(2026-12-07 51단계, 12-08 넷으로). 규제 화면 맨 위 카드(summary-cards.tsx)와 홈 화면 값(public.ts)이 같이 쓴다
 * (109단계, 예전 홈용 SUMMARY_CARD_LINKS 규제 변경·법령 변경·새 해외 문서는 없앰). 숫자는 _lib/summary-card-counts.ts screenCardCount.
 * 국내 변경 = 규제 + 법령 전체, 품목 분류 변경(위험물·유해화학물질 지정 + HS 코드)은 그 안의 일부(같은 줄이 두 카드에 같이 세어진다).
 */
export const SCREEN_CARD_LINKS: readonly { key: "domestic" | "hazmat" | "hs" | "overseas"; title: string; link: Partial<ViewState> }[] = [
  { key: "domestic", title: "국내 변경", link: { tab: "changes", kind: null, lawWatch: false, period: 7, from: null, to: null, item: null, q: "" } },
  // 2026-12-08: "품목 분류 변경" 카드를 둘로 나눴다(구분 ?kind=class 주소는 그대로 열린다)
  { key: "hazmat", title: "위험물·유해화학물질 지정", link: { tab: "changes", kind: "hazmat", lawWatch: false, soon: false, period: 7, from: null, to: null, item: null, q: "" } },
  { key: "hs", title: "HS 코드 변경", link: { tab: "changes", kind: "hs", lawWatch: false, period: 7, from: null, to: null, item: null, q: "" } },
  {
    key: "overseas",
    title: "새 해외 문서",
    // 111단계: 카드 숫자와 같은 줄만 보이게 "새 문서만"(?new=1)
    link: { tab: "overseas", period: 7, from: null, to: null, item: null, countries: [], docKind: null, overseasSort: "pub", q: "", newOnly: true },
  },
];
export const TYPE_LABEL: Record<ListType, string> = { added: "신설", removed: "삭제", modified: "변경", revised: "개정" };
export const SORT_LABEL: Record<ListSort, string> = { new: "최신 순", old: "오래된 순" };

export const PERIOD_LABEL: Record<string, string> = { "7": "최근 7일", "30": "최근 30일", "90": "최근 90일", all: "전체 기간" };

/** [기간 설정] 버튼 글자: 날짜를 정했으면 "2026-11-01 ~ 2026-11-30"(시작 없으면 "처음 ~ 2026-11-30", 끝 없으면 "2026-11-01 ~ 오늘"), 아니면 "기간 설정". UI 통일 3단계 */
export function rangeButtonText(v: Pick<ViewState, "period" | "from" | "to">): string {
  // 62단계 뒤(2026-12-08): 전체 기간도 [기간 설정] 상자 안으로 옮겨, 골라져 있으면 버튼 글자가 "전체 기간"
  if (v.period === "all") return "전체 기간";
  if (v.period !== "range") return "기간 설정";
  const ymd = (d: string | null, none: string) => (d ? formatDate(d) : none);
  return `${ymd(v.from, "처음")} ~ ${ymd(v.to, "오늘")}`;
}

/** 변경 내역 목록 최대 너비(넓은 화면에서 가운데가 휑하지 않게). 2026-12-03 칸 나눈 표를 두세 줄 목록으로 바꿔 칸 정의(LIST_COLS_MD 등)는 없앴다 */
export const LIST_MAX_W = "max-w-[1280px]";

const SEOUL_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 서울 시간 YYYY-MM-DD */
export function seoulDay(iso: string): string {
  return SEOUL_DATE.format(new Date(iso));
}

/** 화면 표시용 서울 시간 YYYY-MM-DD HH:mm (UI 통일 3단계: 공용 formatDateTime) */
export function seoulDateTime(iso: string): string {
  return formatDateTime(iso);
}

/**
 * 화면 표시용 서울 시간 "YYYY-MM-DD HH:mm"(UI 통일 3단계, 예전 "12/8 07:30"). 요약 카드 확인 시각·변경 내역 빈 목록 "마지막 확인"·감시 중인 법령 "마지막 확인"이 같이 쓴다.
 */
export function shortDateTime(iso: string): string {
  return formatDateTime(iso);
}


/** 목록 날짜 표기: YYYY-MM-DD 그대로(UI 통일 3단계, 예전 2026.12.03). 없으면 "-". 변경 내역·관련 법령·해외 규제 세 목록이 같이 쓴다. 화면 표시용 */
export function dotDate(d: string | null | undefined): string {
  return d && /^\d{4}-\d{2}-\d{2}/.test(d) ? formatDate(d.slice(0, 10)) : "-";
}

/** 글 안의 날짜를 YYYY-MM-DD 모양으로(UI 통일 3단계, 예전 2026.12.03). 8자리 20200406 → 2020-04-06, YYYY-MM-DD는 그대로. 화면 표시용 */
export function dotDates(text: string): string {
  return prettyDates(text);
}

/** 화면에 보이는 8자리 날짜(20200406)를 2020-04-06으로. 글 안의 날짜도 바꾼다(DB 값은 그대로, 보여 주는 글자만). 10자리 HS 코드 등 다른 숫자는 건드리지 않는다. */
export function prettyDates(text: string): string {
  return text.replace(/(?<!\d)((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/g, "$1-$2-$3");
}

/**
 * 한 건의 칸(2026-12-03 품목 칸 나누기): › | 품목 칸(150px) | 제목·정보 | 적용 여부 | 날짜 칸(168px). 칸 사이는 공백(선 없음).
 * 휴대폰 폭은 › 오른쪽에 품목(작은 글자 한 줄) → 제목·정보 → 적용 여부 → 날짜 칸이 세로로 쌓인다(LIST_CELL 을 ›를 뺀 칸에 붙인다).
 */
export const LIST_ROW = "grid grid-cols-[14px_minmax(0,1fr)] gap-x-4 gap-y-1 md:grid-cols-[14px_128px_minmax(0,1fr)_136px_240px] md:items-start";
/** 변경 내역 한 건(2026-12-03 칸 순서 다시): › | 품목 150 | 이름(굵게 + 원문 링크) | 구분 56 | 적용 여부 136 | 날짜 168. 칸 사이 24px */
export const LIST_ROW_CHANGES =
  "grid grid-cols-[14px_minmax(0,1fr)] gap-x-4 gap-y-1 md:grid-cols-[14px_128px_minmax(0,1fr)_56px_136px_240px] md:items-start";
/**
 * 목록 위 메뉴 줄(2026-12-03, 머리줄 자리): 넓은 화면은 LIST_ROW 와 같은 칸에 맞춰 각 칸 바로 위에 거르기 메뉴(품목 · 제목 · 적용 여부 · 정렬), 아래 얇은 선 하나.
 * 휴대폰 폭은 메뉴를 한 줄로 모아 줄바꿈한다. 적용 여부 칸이 136px 고정이라 칸이 줄과 맞는다.
 */
export const LIST_MENU_ROW =
  "flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line pb-2 text-body font-semibold text-ink md:grid md:grid-cols-[14px_128px_minmax(0,1fr)_136px_240px] md:gap-y-0";
/** 변경 내역 메뉴 줄: LIST_ROW_CHANGES 와 같은 칸(품목 · 규제·법령 글자, 구분 ▾, 적용 여부 ▾ (i), 정렬) */
export const LIST_MENU_ROW_CHANGES =
  "flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line pb-2 text-body font-semibold text-ink md:grid md:grid-cols-[14px_128px_minmax(0,1fr)_56px_136px_240px] md:gap-y-0";
/** › 를 뺀 칸: 휴대폰 폭에서 둘째 칸에 쌓이게 */
export const LIST_CELL = "col-start-2 md:col-start-auto";
/** 품목 칸이 없는 줄(관련 법령 펼친 줄의 법률·시행령·시행규칙): 제목·정보 | (빈칸) | 날짜 칸 */
export const LIST_ROW_PLAIN = "grid grid-cols-1 gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1fr)_auto_240px] md:items-start";

/** 해외 규제 한 건(2026-12-03): (› 자리) | 품목 150 | 발행국 80 | 제목(번역 제목 + 문서 종류 + [AI 번역] + 원문 링크, 남는 폭 전부) | 날짜 168. 칸 사이 24px */
export const LIST_ROW_OVERSEAS =
  "grid grid-cols-[14px_minmax(0,1fr)] gap-x-4 gap-y-1 md:grid-cols-[14px_128px_64px_minmax(0,1fr)_240px] md:items-start";
/** 해외 규제 메뉴 줄: LIST_ROW_OVERSEAS 와 같은 칸(품목 · 발행국 ▾ · "제목" + 문서 종류 ▾ · 정렬) */
export const LIST_MENU_ROW_OVERSEAS =
  "flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line pb-2 text-body font-semibold text-ink md:grid md:grid-cols-[14px_128px_64px_minmax(0,1fr)_240px] md:gap-y-0";
