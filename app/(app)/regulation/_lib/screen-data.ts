// /regulation 화면에 보여 줄 자료를 DB에서 읽는다. 서버에서만 쓴다(secret 키 클라이언트).
// 서버 컴포넌트(page.tsx)와 서버 동작(actions.ts)만 이 파일을 부른다. 'use client' 파일에서 부르지 않는다.
// regulation_customs_requirements, regulation_chem_facts는 읽기만 한다.

import { BROAD_CHANGE_FIELDS, isBroadChangeField } from "./chem-broad";
import type { SupabaseClient } from "@supabase/supabase-js";
import { customsApplies } from "./applicability";
import { splitLawNote } from "./law-note";
import type { Applies } from "./applicability";
import { APPLIES_ORDER } from "./alert";
import { hsIndex, loadHsList } from "./hs-codes";
import { activeCodes, loadSettingLog, slotsFor } from "./item-settings";
import type { ItemSetting, SettingLogRow } from "./item-settings";
import { loadItemList, loadRemovedNames } from "./item-list";
import { changeAlertsOff } from "./alert-scope";
import type { ListItem } from "./item-list";
import { lawPageUrl } from "../_adapters/law-go-kr";
import { LAW_WATCH } from "./law-watch";
import type { AppliesNote, AppliesNoteList, LawWatch } from "./law-watch";
import { listRecipients } from "./recipients";
import type { Recipient } from "./recipients";
import type { ListKind, ListSort, ListType, Period } from "../_components/view";
import { loadChemLists, loadLawItems } from "./law-items";
import type { LawItems } from "./law-items";
import { failureKeys } from "./failure-streak";
import { parseLawVersionText } from "./change-words";
import { isGazetteField } from "./gazette-view";
import { isMfdsField } from "./mfds-view";
import { HAZMAT_FIELD, isHazmatField } from "./hazmat-view";
import { DESIGNATION_FIELD, isDesignationField } from "./designation-view";
import { HS_TABLE_RULE } from "./law-watch";
import { HS_CODE_FIELD } from "./hs-check";
import { VERSION_FIELDS, compareVersions, isLawVersionRow, versionsOfLaw } from "./law-in-force";
import { BILL_PASSED_FIELD } from "./law-bills";
import { CHEM_SOURCE_LIST } from "./chem-baseline";
import type { ChemSource } from "./chem-baseline";
import { haystackOf, itemSearchWords, matchesAll, searchTerms } from "./list-search";
import { loadSupplyState } from "./supply-state";
import { supplyEndOf } from "./supply-view";

export type ChangeSourceAll = "customs" | ChemSource | "law";

export type ChangeRow = {
  id: number;
  detectedAt: string;
  source: ChangeSourceAll;
  changeType: "추가" | "삭제" | "값 변경";
  itemNo: number | null;
  nameKo: string | null;
  key: string;
  field: string;
  beforeValue: string | null;
  afterValue: string | null;
  /** 법령 개정 줄(70단계): "품목 직접 관련: 가성소다" / "법령 전체 개정". 개정 이유를 못 본 줄은 null */
  lawNote: string | null;
  applies: Applies;
  reviewed: boolean;
  revisedOn: string | null; // 개정일 YYYY-MM-DD (법령 공포·발령일, 세관장확인 적용 시작일)
  effectiveOn: string | null; // 시행일 YYYY-MM-DD. 법령 줄이 관련 법령 표와 같은 판이면 그 표의 법 전체 시행일(withLawVersionDates)
  /** 법령 줄이 관련 법령 표(regulation_law_versions)와 같은 판일 때 그 판의 시행일 전부(effective_dates). 아니면 [] */
  effectiveDates: string[];
};

export type LastRun = {
  startedAt: string;
  success: boolean;
  failedSources: string[]; // 예: ["세관장확인(관세청)", "위험물(소방청)"]. 화면에는 보이지 않는다(연속 실패만 팝업, failure-streak.ts)
  newHsFileModified: string | null; // 매일 실행이 찾은 "새 HS부호 파일" 수정일 (세관장확인 note에서 읽음)
  newStdFileModified: string | null; // 매일 실행이 찾은 "새 표준품명 파일" 수정일 (세관장확인 note에서 읽음, 2026-12-05 40단계)
  hsApiMissing: string[]; // 늘 빈 목록(매일 HS 점검 UNI-PASS 를 2026-12-05 40단계에 없앰)
};

/** 요약 카드의 "해당 품목" 태그 하나. no가 null이면 "모든 품목"(누를 수 없음). */
export type CardItemTag = { no: number | null; label: string; count: number };

export type Summary = {
  changedRegulations: number; // detected_at 최근 7일인 customs/A/B/C (알림 꺼진 품목 뺌, reviewed·불러온 이력 상관없음)
  changedLaws: number; // detected_at 최근 7일인 law (불러온 이력 포함)
  regulationItems: CardItemTag[]; // 그 7일 동안 바뀐 규제 줄의 품목과 줄 수(건수 많은 순 → 번호 순)
  lawItems: CardItemTag[]; // 그 7일 동안 바뀐 법령 줄의 관련 품목(law-items.ts)과 줄 수. "모든 품목" 법령이 있으면 그 태그가 맨 앞
  /** 국내 변경(2026-12-07, 51단계) = 규제 + 법령. 태그는 두 카드 태그를 품목마다 더한 것 */
  domestic: { count: number; items: CardItemTag[] };
  /** 위험물·유해화학물질 지정(51단계) = 49단계 위험물 여부 줄 + 50단계 3 지정 고시 줄(최근 7일). upcoming = 그런 줄 중 시행일이 오늘 이후(감지일 상관없음) */
  hazmat: { count: number; upcoming: number; items: CardItemTag[] };
  /** HS 코드 변경(51단계) = 「관세ㆍ통계통합품목분류표」 고시 줄(최근 7일) */
  hs: { count: number; items: CardItemTag[] };
};

export type ChangesPage = {
  rows: ChangeRow[]; // 이 페이지 줄만
  total: number; // 기간·거르기에 맞는 전체 줄 수
  /** 상세 "판 비교": 고른 줄(없으면 이 쪽 첫 줄)과 같은 법령의 판(최근 판 먼저). inList = 지금 목록에 있는 판. 판 줄이 아니면 빈 목록 */
  selVersions?: { row: ChangeRow; inList: boolean }[];
  /** newerOfSel 일 때만: 고른 판보다 새 판이 있다(메일 링크로 지난 판을 연 것) */
  selIsOld?: boolean;
  page: number; // 1부터
  pageCount: number;
  pageSize: number;
  /** 검색(?q=)이 있을 때만: 검색에는 걸리지만 기간 밖이라 빠진 줄 수(61단계) */
  outside?: number;
};

export type SlotView = {
  default: string; // items.ts 원래 코드
  defaultLabel: string; // items.ts 설명
  code: string; // 지금 코드
  codeName: string; // HS 목록의 한글 품목명 (없으면 빈 글자)
  enabled: boolean;
  inHsList: boolean; // 지금 코드가 HS 목록에 있는지
};

export type ItemDetail = {
  item: ListItem; // custom = 화면에서 더한 품목(빼기 가능)
  alertsEnabled: boolean;
  codesChanged: boolean; // items.ts 기본값과 다른지
  slots: SlotView[];
  log: SettingLogRow[];
  /** 출처마다 마지막으로 정상 확인한 시각(그 품목 줄의 last_seen_at 중 가장 늦은 것, 2026-12-12). 조회에 실패한 날은 바뀌지 않는다 */
  seenBySource: Partial<Record<ChemSource | "customs", string>>;
  lastSeenAt: string | null; // 이 품목 기준 줄(세관장확인·화학물질 출처)을 매일 확인에서 마지막으로 본 시각(last_seen_at 가장 늦은 것)
  customs: { hsCode: string; lawName: string; agencyName: string; documentName: string; startDate: string; applies: Applies }[];
  chem: { source: ChemSource; category: string; value: string; noticeInfo: string }[];
};

// F 식품첨가물공전(60단계)은 품목마다 묻는 목록(CHEM_SOURCE_LIST)에 없어 따로 더한다
const REGULATION_SOURCES: ChangeSourceAll[] = ["customs", ...CHEM_SOURCE_LIST, "F"];
const CHANGE_COLUMNS =
  "id, detected_at, source, change_type, item_no, name_ko, key, field, before_value, after_value, applies, reviewed, revised_on, effective_on";

/** 규제 화면에서 쪽으로 나뉘는 목록(변경 내역, 해외 규제)의 한 페이지 줄 수(2026-12-03: 20 → 10). */
export const PAGE_SIZE = 10;

/** 기간의 시작 시각(서울 그날 00:00, ISO). 최근 n일 = 오늘 포함 n일. */
export function periodStart(days: number, today: string): string {
  const d = new Date(`${today}T00:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  return d.toISOString();
}

/** 기간 → detected_at 범위(ISO). since 이상, until 미만. 없는 쪽은 null(전체 기간이면 둘 다 null). 날짜는 서울 날짜. */
export type PeriodRange = { since: string | null; until: string | null };
export function periodRange(p: { period: Period; from: string | null; to: string | null }, today: string): PeriodRange {
  if (p.period === "all") return { since: null, until: null };
  if (p.period !== "range") return { since: periodStart(p.period, today), until: null };
  let until: string | null = null;
  if (p.to) {
    const d = new Date(`${p.to}T00:00:00+09:00`);
    d.setUTCDate(d.getUTCDate() + 1); // 종료일 그날까지 포함
    until = d.toISOString();
  }
  return { since: p.from ? new Date(`${p.from}T00:00:00+09:00`).toISOString() : null, until };
}

/** 시각(ISO, DB 글자 "+00:00" 이든 "Z" 든)이 기간 안인지. 글자가 아니라 시각 값으로 비교한다(검색의 "기간 밖 N건", 61단계) */
export function inPeriod(iso: string, range: PeriodRange): boolean {
  const t = Date.parse(iso);
  return (!range.since || t >= Date.parse(range.since)) && (!range.until || t < Date.parse(range.until));
}

/**
 * 변경 내역 목록 거르기(주소 ?kind=&type=&applies=&sort=&item=). 모두 DB 질의로 건다.
 *   kind  구분: law(법령) / regulation(규제: 세관장확인·A·B·C)
 *   type  변경 내용: added 신설 / removed 삭제 / modified 변경(규제 값 변경) / revised 개정(법령)
 *   item  품목 번호들(쉼표): 그 품목들의 규제 줄(item_no) + 그중 하나라도 관련 품목에 들어 있는 법령 줄(itemLawNames, law-items.ts. 모든 품목 법령 포함)
 */
export type ListQuery = {
  kind: ListKind | null;
  type: ListType | null;
  applies: Applies | null;
  sort: ListSort;
  items: number[]; // 고른 품목 번호들(?item=19,15). 비어 있으면 품목 거르기 없음
  itemLawNames: string[]; // 고른 품목 중 하나라도 관련 품목인 법령 이름(감시 이름, 모든 품목 법령 포함)
  /** 시행일이 이 날(YYYY-MM-DD) 이후인 줄만(54단계: "품목 분류 변경" 카드 "시행 예정 N건" 링크, ?kind=hazmat&soon=1). 없으면 거르지 않음 */
  upcomingFrom?: string | null;
};

/** PostgREST in(...) 안의 값: 큰따옴표로 감싼다(이름에 공백·괄호가 있어서). */
function quoteIn(v: string): string {
  return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** 화학 전반 줄의 field 값(이력 앞머리 포함, 58단계) */
const BROAD_FIELDS_ALL = BROAD_CHANGE_FIELDS.flatMap((f) => [f, `[과거 이력] ${f}`]);
const BROAD_FIELDS_IN = `(${BROAD_FIELDS_ALL.map(quoteIn).join(",")})`;

/** HS 코드 줄(PostgREST or): 품목분류표 고시 줄 + 53단계 HS 코드 변경 줄(우리 코드가 HS부호 파일에서 없어지거나 나뉨) */
const HS_OR = `and(source.eq.law,name_ko.eq."${HS_TABLE_RULE}"),field.eq."${HS_CODE_FIELD}"`;

/** 위험물·유해화학물질 지정 줄(PostgREST or): 위험물 여부 두 칸 + 지정 고시 줄(이력 앞머리 포함) */
export const HAZMAT_OR = [
  `field.in.(${Object.values(HAZMAT_FIELD).map((f) => `"${f}"`).join(",")})`,
  `field.like."*${DESIGNATION_FIELD.add}*"`,
  `field.like."*${DESIGNATION_FIELD.basis}*"`, // 73단계: 기준(농도) 변경 줄
].join(",");

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase 질의 빌더 타입이 길어 여기서만 any
function applyListFilter<Q extends { in: any; eq: any; gte: any; lt: any; or: any; not: any }>(q: Q, f: ListQuery, range: PeriodRange): Q {
  let out = q;
  if (f.kind === "regulation") out = out.in("source", REGULATION_SOURCES);
  if (f.kind === "law") out = out.eq("source", "law");
  // 51단계: 국회 법률안 / 위험물·유해화학물질 지정 / HS 코드
  if (f.kind === "bill") out = out.eq("source", "law").eq("field", BILL_PASSED_FIELD);
  if (f.kind === "hazmat") out = out.or(HAZMAT_OR);
  if (f.kind === "hs") out = out.or(HS_OR);
  // 품목 분류 변경 카드: 지정 줄 + HS 줄 함께
  if (f.kind === "class") out = out.or(`${HAZMAT_OR},${HS_OR}`);
  if (f.type === "added") out = out.eq("change_type", "추가").in("source", REGULATION_SOURCES);
  if (f.type === "removed") out = out.eq("change_type", "삭제").in("source", REGULATION_SOURCES);
  if (f.type === "modified") out = out.eq("change_type", "값 변경").in("source", REGULATION_SOURCES);
  if (f.type === "revised") out = out.eq("source", "law");
  if (f.applies) out = out.eq("applies", f.applies);
  if (f.upcomingFrom) out = out.gte("effective_on", f.upcomingFrom);
  // 58단계: 화학 전반 줄(관보 화학 원료 공고·지정 고시 새 판 요약)은 DB 에만 두고 화면에 보이지 않는다
  out = out.not("field", "in", BROAD_FIELDS_IN);
  if (f.items.length > 0) {
    // 고른 품목 중 하나라도 해당하면 보인다: 그 품목들의 규제 줄 + 관련 품목에 그중 하나라도 있는 법령 줄
    const lawPart = f.itemLawNames.length ? `,and(source.eq.law,name_ko.in.(${f.itemLawNames.map(quoteIn).join(",")}))` : "";
    out = out.or(`item_no.in.(${f.items.join(",")})${lawPart}`);
  }
  if (range.since) out = out.gte("detected_at", range.since);
  if (range.until) out = out.lt("detected_at", range.until);
  return out;
}

/**
 * 정렬: 감지일(서울 날짜) 최신 순 → 같은 날이면 해당 여부 순서(항상 → 확인 필요 → 공통 적용 → 용도에 따라 → 해당 없음)
 * → 감지 시각 최신 순 → id 큰 것.
 */
export function compareForList(
  a: { id: number; detectedAt: string; applies: Applies },
  b: { id: number; detectedAt: string; applies: Applies },
  sort: ListSort = "new",
): number {
  const rank = (x: Applies) => {
    const i = APPLIES_ORDER.indexOf(x);
    return i < 0 ? APPLIES_ORDER.length : i;
  };
  // 오래된 순이면 날짜·시각·id만 거꾸로. 같은 날 안의 해당 여부 순서는 그대로.
  const dir = sort === "old" ? -1 : 1;
  return (
    dir * seoulDayOf(b.detectedAt).localeCompare(seoulDayOf(a.detectedAt)) ||
    rank(a.applies) - rank(b.applies) ||
    dir * b.detectedAt.localeCompare(a.detectedAt) ||
    dir * (b.id - a.id)
  );
}

function seoulDayOf(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
}

/**
 * 목록 날짜 칸에 보이는 날짜(2026-12-05: 정렬 기준 = 날짜 칸 날짜). 화면 change-info.ts dateMain 과 같은 규칙:
 * 법령은 시행일(관련 법령 표와 맞춘 값), 국회 본회의 가결은 의결일, 관보 공고는 발행일, 규제는 적용일. 없으면 null.
 */
export function listDateOf(r: Pick<ChangeRow, "source" | "field" | "revisedOn" | "effectiveOn">): string | null {
  const law = r.source === "law";
  const bill = law && r.field === "국회 본회의 가결";
  return law && !bill && !isGazetteField(r.field) && !isMfdsField(r.field) ? r.effectiveOn : r.revisedOn;
}

/**
 * 변경 내역 정렬(2026-12-05): 날짜 칸 날짜(listDateOf) 최신 순(new) / 오래된 순(old). 날짜가 없는 줄은 방향과 상관없이 맨 뒤.
 * 같으면 예전 순서(감지일 최신 → 해당 여부 순서 → 감지 시각 최신 → id 큰 것, compareForList "new").
 */
export function compareByListDate(a: ChangeRow, b: ChangeRow, sort: ListSort = "new"): number {
  const da = listDateOf(a);
  const db = listDateOf(b);
  if (!da || !db) {
    if (da) return -1;
    if (db) return 1;
  } else if (da !== db) {
    return sort === "old" ? da.localeCompare(db) : db.localeCompare(da);
  }
  return compareForList(a, b, "new");
}

/**
 * 변경 내역 한 페이지. 정렬 기준이 날짜 칸 날짜이고 법령 시행일은 관련 법령 표와 맞춘 값이라(withLawVersionDates),
 * 기간·거르기에 맞는 줄을 모두 읽어 시행일을 맞추고 정렬한 뒤 이 페이지 줄만 돌려준다(쪽을 넘겨도 차례가 이어진다).
 */
export async function loadChangesPage(
  db: SupabaseClient,
  opts: {
    query: ListQuery;
    range: PeriodRange;
    page: number;
    pageSize?: number;
    /**
     * 검색창(61단계, ?q=): 이 함수가 true 인 줄만. 줄 글자는 화면과 같은 곳에서 모은다(_components/search-text.ts).
     * 검색이 있으면 기간을 빼고 한 번 읽어 "기간 밖에 N건"(outside)도 센다. 화학 전반 줄은 DB 거르기에서 이미 빠진다.
     */
    match?: (r: ChangeRow) => boolean;
    /** 목록에서 뺄 줄(알림 끈 품목만 걸린 줄, alert-scope.ts) */
    hide?: (r: ChangeRow) => boolean;
    /** 고른 줄(?sel=, 75단계): 있으면 그 줄이 있는 쪽을 연다 */
    sel?: string | null;
    /** 메일 링크(하루만 보는 목록)로 왔을 때: 고른 판보다 새 판이 있는지도 읽는다 */
    newerOfSel?: boolean;
  },
): Promise<ChangesPage> {
  const size = opts.pageSize ?? PAGE_SIZE;
  const searching = opts.match != null;
  const noRange = !opts.range.since && !opts.range.until;
  const all: ChangeRow[] = [];
  const BATCH = 1000;
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await applyListFilter(
      db.from("regulation_changes").select(CHANGE_COLUMNS),
      opts.query,
      searching ? { since: null, until: null } : opts.range,
    )
      .order("id")
      .range(from, from + BATCH - 1);
    if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
    for (const r of data ?? []) all.push(toChangeRow(r));
    if (!data || data.length < BATCH) break;
  }
  const inRange = (r: ChangeRow) => inPeriod(r.detectedAt, opts.range);
  const dated = await withLawVersionDates(db, opts.hide ? all.filter((r) => !opts.hide!(r)) : all);
  let rows = dated;
  let outside: number | undefined;
  if (opts.match) {
    const hit = dated.filter(opts.match);
    rows = noRange ? hit : hit.filter(inRange);
    outside = hit.length - rows.length;
  }
  rows = [...rows].sort((a, b) => compareByListDate(a, b, opts.query.sort));
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = pageForSel(rows.map((r) => String(r.id)), opts.sel, size) ?? Math.min(Math.max(1, opts.page), pageCount);
  const shown = rows.slice((page - 1) * size, page * size);
  // 상세 "판 비교": 고른 줄과 같은 법령의 기간 안 판. 메일 링크면 기간 밖 새 판도
  const picked = shown.find((r) => String(r.id) === opts.sel);
  const sel = picked ?? shown[0];
  let versions = sel ? versionsOfLaw(sel, noRange || !searching ? dated : dated.filter(inRange)) : [];
  let selIsOld = false;
  if (opts.newerOfSel && picked && isLawVersionRow(picked)) {
    const { data } = await db.from("regulation_changes").select(CHANGE_COLUMNS).eq("source", "law").in("field", VERSION_FIELDS).eq("key", picked.key);
    const newer = (data ?? []).map(toChangeRow).filter((v) => compareVersions(v, picked) < 0); // 못 읽으면 새 판 없음으로
    selIsOld = newer.length > 0;
    const missing = newer.filter((v) => !versions.some((x) => x.id === v.id));
    versions = versionsOfLaw(picked, [...versions, ...(await withLawVersionDates(db, missing))]);
  }
  const listed = new Set(rows.map((r) => r.id));
  const selVersions = versions.map((row) => ({ row, inList: listed.has(row.id) }));
  return { rows: shown, selVersions, selIsOld, total, page, pageCount, pageSize: size, ...(outside == null ? {} : { outside }) };
}

/**
 * 고른 줄(?sel=)이 있는 쪽(2026-12-09, 75단계: 메일 [자세히 보기]가 그 줄을 열게). 정렬·거르기를 마친 줄 열쇠 목록에서 찾는다.
 * sel 이 없거나 목록에 없으면 null(주소의 쪽 그대로). 변경 내역·예고·해외 규제 목록이 같이 쓴다
 */
export function pageForSel(keys: readonly string[], sel: string | null | undefined, size: number): number | null {
  if (!sel) return null;
  const i = keys.indexOf(sel);
  return i < 0 ? null : Math.floor(i / size) + 1;
}

/**
 * 법령 변경 내역 줄의 시행일을 관련 법령 탭과 맞춘다(2026-12-03).
 * 같은 판 = 법령 번호(key = law_key)·공포일(revised_on = promulgated_on)·제○호(after_value 의 "제N호" = promulgation_no)가 같은 줄.
 * 같은 판이 있으면 시행일(effectiveOn)은 그 표의 법 전체 시행일, effectiveDates 는 그 판의 시행일 전부.
 * 같은 판이 없는 지난 판, 규제 줄, 표를 못 읽은 때는 regulation_changes.effective_on 그대로. 감지 당시 글(before_value·after_value)은 고치지 않는다.
 */
async function withLawVersionDates(db: SupabaseClient, rows: ChangeRow[]): Promise<ChangeRow[]> {
  const keys = [...new Set(rows.filter((r) => r.source === "law").map((r) => r.key))];
  if (keys.length === 0) return rows;
  const { data, error } = await db
    .from("regulation_law_versions")
    .select("law_key, promulgated_on, promulgation_no, effective_on, effective_dates")
    .in("law_key", keys);
  if (error || !data) return rows; // 못 읽으면 저장된 값 그대로
  return rows.map((r) => {
    if (r.source !== "law" || !r.revisedOn) return r;
    const no = parseLawVersionText(r.afterValue)?.no ?? null;
    const v = data.find(
      (x) =>
        String(x.law_key) === r.key &&
        String(x.promulgated_on ?? "").slice(0, 10) === r.revisedOn &&
        (no == null || String(x.promulgation_no ?? "") === no),
    );
    if (!v) return r;
    return {
      ...r,
      effectiveOn: v.effective_on == null ? null : String(v.effective_on).slice(0, 10),
      effectiveDates: Array.isArray(v.effective_dates) ? (v.effective_dates as string[]).map((d) => String(d).slice(0, 10)) : [],
    };
  });
}

/** 한 줄 읽기(자세히 보기). 없으면 null. */
export async function loadChangeById(db: SupabaseClient, id: number): Promise<ChangeRow | null> {
  const { data, error } = await db.from("regulation_changes").select(CHANGE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
  return data ? (await withLawVersionDates(db, [toChangeRow(data)]))[0] : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- DB 줄
function toChangeRow(r: any): ChangeRow {
  return {
    id: Number(r.id),
    detectedAt: String(r.detected_at),
    source: r.source as ChangeSourceAll,
    changeType: r.change_type as ChangeRow["changeType"],
    itemNo: r.item_no == null ? null : Number(r.item_no),
    nameKo: r.name_ko == null ? null : String(r.name_ko),
    key: String(r.key),
    field: String(r.field),
    beforeValue: r.before_value == null ? null : String(r.before_value),
    // 법령 개정 줄의 품목 표시(70단계)는 after_value 둘째 줄 → lawNote 로 떼어 화면 글자는 예전과 같게
    afterValue: r.after_value == null ? null : r.source === "law" ? splitLawNote(String(r.after_value)).text : String(r.after_value),
    lawNote: r.source === "law" ? splitLawNote(r.after_value == null ? null : String(r.after_value)).note : null,
    applies: r.applies as Applies,
    reviewed: r.reviewed === true,
    revisedOn: r.revised_on == null ? null : String(r.revised_on).slice(0, 10),
    effectiveOn: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
    effectiveDates: [],
  };
}

export function isRegulationSource(s: ChangeSourceAll): boolean {
  return REGULATION_SOURCES.includes(s);
}

/** 가장 최근 실행(regulation-customs, regulation-chem 중 최신 시각)의 결과. 기록이 없으면 null. */
export async function loadLastRun(db: SupabaseClient): Promise<LastRun | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, success, error, note")
    .in("source", ["regulation-customs", "regulation-chem", "regulation-law"]) // regulation-hs 는 2026-12-05(40단계)부터 남기지 않음
    .order("started_at", { ascending: false })
    .limit(4);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  if (!data || data.length === 0) return null;

  // 한 번 실행하면 같은 시작 시각으로 두 줄이 남는다. 가장 최근 시각의 줄만 본다.
  const latest = String(data[0].started_at);
  const rows = data.filter((r) => String(r.started_at) === latest);
  // 실패한 출처 이름(오류 줄 앞부분만 읽는다, failure-streak.ts failureKeys)
  const failed = new Set<string>();
  for (const r of rows) {
    const rec = { source: String(r.source), startedAt: latest, success: Boolean(r.success), error: r.error == null ? null : String(r.error) };
    for (const k of failureKeys(rec)) failed.add(k.label);
  }
  // run-check.ts가 세관장확인 note에 "새 HS부호 파일(수정일 YYYY-MM-DD)"을 남긴다.
  const customsNote = String(rows.find((r) => r.source === "regulation-customs")?.note ?? "");
  const newHsFileModified = customsNote.match(/새 HS부호 파일\(수정일 (\d{4}-\d{2}-\d{2})\)/)?.[1] ?? null;
  // 표준품명 파일(40단계): 같은 note 에 "새 표준품명 파일(수정일 YYYY-MM-DD)"
  const newStdFileModified = customsNote.match(/새 표준품명 파일\(수정일 (\d{4}-\d{2}-\d{2})\)/)?.[1] ?? null;
  return {
    startedAt: latest,
    success: rows.every((r) => r.success),
    failedSources: [...failed],
    newHsFileModified,
    newStdFileModified,
    hsApiMissing: [], // 매일 HS 점검(UNI-PASS)을 없앴다(2026-12-05 40단계). 안내 띠 "HS 코드 점검: 없는 번호"는 더 나오지 않는다
  };
}

/**
 * 화면 제목 줄 "마지막 확인": 규제 매일 실행(regulation-customs·chem·law·hs) 기록 중 가장 최근에 끝난 시각 하나.
 * 성공·실패는 따지지 않는다. 기록이 없으면 null.
 */
export async function loadLastFinishedAt(db: SupabaseClient): Promise<string | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("finished_at")
    .in("source", ["regulation-customs", "regulation-chem", "regulation-law", "regulation-hs"])
    .not("finished_at", "is", null)
    .order("finished_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return data?.[0]?.finished_at ? String(data[0].finished_at) : null;
}

/**
 * 요약 카드 위 한 줄의 확인 시각(2026-12-03): 국내(regulation-customs·chem·law·hs)와 해외(regulation-overseas-*) 각각
 * 마지막으로 성공한 실행이 끝난 시각. 기록이 없으면 null. 112단계: domesticCut = 그 뒤에 시작해 끝나지 않은 국내 확인의 시작 시각(없으면 null).
 */
export async function loadLastSuccessAt(db: SupabaseClient): Promise<{ domestic: string | null; overseas: string | null; domesticCut: string | null }> {
  const [d, o, c] = await Promise.all([
    db
      .from("collection_runs")
      .select("finished_at")
      .in("source", ["regulation-customs", "regulation-chem", "regulation-law", "regulation-hs"])
      .eq("success", true)
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(1),
    db
      .from("collection_runs")
      .select("finished_at")
      .like("source", "regulation-overseas-%")
      .eq("success", true)
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(1),
    // 112단계: 가장 최근 국내 확인 묶음 기록(regulation-check). "진행 중"(10분 넘음)·"중단됨"이면 끊긴 것
    db.from("collection_runs").select("started_at, error").eq("source", "regulation-check").order("started_at", { ascending: false }).limit(1),
  ]);
  if (d.error) throw new Error(`실행 기록 읽기 실패: ${d.error.message}`);
  if (o.error) throw new Error(`실행 기록 읽기 실패: ${o.error.message}`);
  const at = (r: typeof d) => (r.data?.[0]?.finished_at ? String(r.data[0].finished_at) : null);
  const domestic = at(d);
  // 끊긴 실행: 그 묶음 기록이 마지막 성공보다 뒤에 시작했고, 10분 넘게 "진행 중"이거나 "중단됨". 묶음 기록을 못 읽으면(표 권한 등) 없는 것으로
  const last = c.error ? null : c.data?.[0];
  const startedAt = last?.started_at ? String(last.started_at) : null;
  const running = last?.error === "진행 중" && startedAt != null && Date.now() - Date.parse(startedAt) > 10 * 60_000;
  const aborted = typeof last?.error === "string" && last.error.startsWith("중단됨");
  const domesticCut = startedAt && (running || aborted) && (!domestic || Date.parse(startedAt) > Date.parse(domestic)) ? startedAt : null;
  return { domestic, overseas: at(o), domesticCut };
}

/**
 * 품목마다 최근 7일(요약 카드와 같은 기준, detected_at 서울 날짜) 변경 내역 줄 수.
 * 변경 내역 탭에서 그 품목을 고르면 보이는 줄과 같다: 그 품목의 규제 줄 + 그 품목이 관련 품목에 들어 있는 법령 줄(모든 품목 법령 포함).
 */
export async function loadRecentItemChangeCounts(
  db: SupabaseClient,
  today: string,
  lawItems: Map<string, LawItems>,
  itemNos: number[],
  alertsOff: Set<number>, // 알림 끈 품목만 걸린 줄은 세지 않는다(목록과 같게)
): Promise<Map<number, number>> {
  const since = periodStart(SUMMARY_DAYS, today);
  const rows: { source: string; item_no: number | null; name_ko: string | null; field: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("regulation_changes")
      .select("source, item_no, name_ko, field")
      .gte("detected_at", since)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const out = new Map<number, number>(itemNos.map((no) => [no, 0]));
  for (const r of rows) {
    if (changeAlertsOff(r, alertsOff, lawItems)) continue;
    if (r.source === "law") {
      const li = lawItems.get(r.name_ko ?? "");
      if (!li) continue;
      const nos = li.all ? itemNos : li.items.map((i) => i.no);
      for (const no of nos) if (out.has(no)) out.set(no, (out.get(no) ?? 0) + 1);
    } else if (r.item_no != null && out.has(Number(r.item_no))) {
      out.set(Number(r.item_no), (out.get(Number(r.item_no)) ?? 0) + 1);
    }
  }
  return out;
}

/** 건수 많은 순 → 번호 순. "모든 품목"(no null)은 맨 앞. */
function sortTags(tags: CardItemTag[]): CardItemTag[] {
  return tags.sort((a, b) => (a.no == null ? -1 : b.no == null ? 1 : b.count - a.count || a.no - b.no));
}

/** 요약 카드 기간: 최근 7일(오늘 포함, 서울 날짜). */
export const SUMMARY_DAYS = 7;

/**
 * 요약 카드 숫자: detected_at이 최근 7일인 줄 수(DB에서 셈만). reviewed와 상관없이 센다.
 * 불러온 개정 이력 줄도 똑같이 센다(그 줄의 detected_at은 공포·발령일이라 "그 기간에 바뀐 것"과 같은 뜻).
 * 알림 끈 품목만 걸린 줄은 규제·법령 모두 뺀다(2026-12-13, 목록·메일과 같은 규칙 alert-scope.ts).
 */
export async function loadSummary(
  db: SupabaseClient,
  alertsOff: Set<number>,
  today: string,
  lawItems: Map<string, LawItems>, // 법령 이름 → 관련 품목(law-items.ts loadLawItems)
): Promise<Summary> {
  const since = periodStart(SUMMARY_DAYS, today);
  const base = () =>
    db
      .from("regulation_changes")
      .select("id", { count: "exact", head: true })
      .gte("detected_at", since)
      .not("field", "in", BROAD_FIELDS_IN); // 58단계: 화학 전반 줄은 DB 에만(카드·화면에 넣지 않음)
  let reg = base().in("source", REGULATION_SOURCES);
  // item_no가 null인 줄은 not in에서 빠지므로 null도 함께 센다.
  if (alertsOff.size > 0) reg = reg.or(`item_no.is.null,item_no.not.in.(${[...alertsOff].join(",")})`);
  const [r, l] = await Promise.all([reg, base().eq("source", "law")]);
  if (r.error) throw new Error(`요약 읽기 실패: ${r.error.message}`);
  if (l.error) throw new Error(`요약 읽기 실패: ${l.error.message}`);

  // 해당 품목 태그: 같은 7일 줄의 품목 번호·법령 이름만 읽어 센다(카드 숫자와 같은 기준, 알림 꺼진 품목은 규제에서 뺀다).
  const tagRows: { source: string; item_no: number | null; name_ko: string | null; field: string }[] = [];
  let lawsOff = 0; // 알림 끈 품목만 걸린 법령 줄(카드 숫자에서 뺌)
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("regulation_changes")
      .select("source, item_no, name_ko, field")
      .gte("detected_at", since)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`요약 읽기 실패: ${error.message}`);
    for (const row of data ?? []) {
      if (!changeAlertsOff(row, alertsOff, lawItems)) tagRows.push(row);
      else if (row.source === "law" && !isBroadChangeField(row.field)) lawsOff += 1;
    }
    if (!data || data.length < 1000) break;
  }
  const regTags = new Map<number, CardItemTag>();
  const lawTagMap = new Map<number, CardItemTag>();
  let allItemsLaws = 0;
  for (const row of tagRows) {
    if (isBroadChangeField(row.field)) continue; // 화학 전반 줄은 카드 태그에 넣지 않는다(58단계)
    if (row.source === "law") {
      const li = lawItems.get(row.name_ko ?? "");
      if (!li) continue;
      if (li.all) {
        allItemsLaws += 1;
        continue;
      }
      for (const it of li.items) {
        if (alertsOff.has(it.no)) continue;
        const t = lawTagMap.get(it.no) ?? { no: it.no, label: it.nameKo, count: 0 }; // 카드 태그는 번호 없이(2026-12-03)
        t.count += 1;
        lawTagMap.set(it.no, t);
      }
    } else if (row.item_no != null && !alertsOff.has(row.item_no)) {
      const no = Number(row.item_no);
      const t = regTags.get(no) ?? { no, label: String(row.name_ko ?? ""), count: 0 };
      t.count += 1;
      regTags.set(no, t);
    }
  }
  const lawTags = [...lawTagMap.values()];
  if (allItemsLaws > 0) lawTags.push({ no: null, label: "모든 품목", count: allItemsLaws });

  // 51단계 카드: 국내 변경(규제 + 법령, 태그는 품목마다 더함), 위험물·유해화학물질 지정, HS 코드 변경
  const merged = new Map<string, CardItemTag>();
  for (const t of [...regTags.values(), ...lawTags]) {
    const k = String(t.no);
    const m = merged.get(k) ?? { ...t, count: 0 };
    m.count += t.count;
    merged.set(k, m);
  }
  const nameOfItem = new Map([...(await loadRemovedNames(db)), ...(await loadItemList(db)).map((it) => [it.no, it.nameKo] as const)]);
  const hzTags = new Map<number, CardItemTag>();
  let hzCount = 0;
  let hsCount = 0;
  let hsCodeCount = 0; // HS 코드 변경 줄(53단계)
  const hsTags = new Map<number, CardItemTag>();
  for (const row of tagRows) {
    const hz = isHazmatField(row.field) || (row.source === "law" && isDesignationField(row.field));
    if (hz && !(row.source !== "law" && row.item_no != null && alertsOff.has(Number(row.item_no)))) {
      hzCount += 1;
      if (row.item_no != null) {
        const no = Number(row.item_no);
        const label = row.source === "law" ? (nameOfItem.get(no) ?? String(no)) : String(row.name_ko ?? no);
        const t = hzTags.get(no) ?? { no, label, count: 0 };
        t.count += 1;
        hzTags.set(no, t);
      }
    }
    if (row.source === "law" && row.name_ko === HS_TABLE_RULE) hsCount += 1;
    // HS 코드 변경 줄(53단계): 품목 태그(알림 꺼진 품목은 뺀다)
    if (row.field === HS_CODE_FIELD && !(row.item_no != null && alertsOff.has(Number(row.item_no)))) {
      hsCodeCount += 1;
      if (row.item_no != null) {
        const no = Number(row.item_no);
        const t = hsTags.get(no) ?? { no, label: String(row.name_ko ?? no), count: 0 };
        t.count += 1;
        hsTags.set(no, t);
      }
    }
  }
  const up = await db
    .from("regulation_changes")
    .select("id", { count: "exact", head: true })
    .or(HAZMAT_OR)
    .gte("effective_on", today);
  if (up.error) throw new Error(`요약 읽기 실패: ${up.error.message}`);

  const changedLaws = Math.max(0, (l.count ?? 0) - lawsOff);
  return {
    changedRegulations: r.count ?? 0,
    changedLaws,
    regulationItems: sortTags([...regTags.values()]),
    lawItems: sortTags(lawTags),
    domestic: { count: (r.count ?? 0) + changedLaws, items: sortTags([...merged.values()]) },
    hazmat: { count: hzCount, upcoming: up.count ?? 0, items: sortTags([...hzTags.values()]) },
    hs: {
      count: hsCount + hsCodeCount,
      items: [...(hsCount ? [{ no: null, label: "모든 품목", count: hsCount }] : []), ...sortTags([...hsTags.values()])],
    },
  };
}


/**
 * 현재 적용 규제. q가 있으면 품명·CAS·HS 코드(기본 후보와 지금 코드)로 거른다.
 * onlyItems가 있으면 그 품목만(예: HS 코드 확인 필요 품목).
 * 세관장확인 요건은 "지금 조회할 코드"(품목 설정 반영) 기준이다.
 */
export async function loadItemDetails(
  db: SupabaseClient,
  q: string,
  settings: Map<number, ItemSetting>,
  onlyItems: Set<number> | undefined,
  list: readonly ListItem[], // 지금 품목 목록(item-list.ts)
): Promise<ItemDetail[]> {
  // 검색창(61단계): 규제 화면 공통 규칙(list-search.ts) — 단어가 모두 든 품목만. 품명·다른 이름(고시 이름·해외 이름)·CAS·HS(기본 후보와 지금 코드)
  const terms = searchTerms(q);
  const items = list.filter((it) => {
    if (onlyItems && !onlyItems.has(it.no)) return false;
    if (terms.length === 0) return true;
    return matchesAll(haystackOf(itemSearchWords(it, activeCodes(it, settings.get(it.no)))), terms);
  });
  if (items.length === 0) return [];

  const codes = [...new Set(items.flatMap((it) => activeCodes(it, settings.get(it.no))))];
  const casList = [...new Set(items.map((it) => it.cas))];
  // 76단계: HS 목록은 DB 지금 판(품목들의 앞 6자리 아래만, 지금 판이 없으면 저장소 JSON)
  const hsList = await loadHsList(db, items);
  const index = hsIndex(hsList);
  // HS 목록은 품목들의 앞 6자리 아래만 담는다. 그 6자리가 목록에 없으면 목록으로는 판단하지 않는다(hsCodeIssues와 같은 규칙).
  const covered = new Set(hsList.rows.map((r) => r.hs6));

  const [customsRes, chemRows, logs] = await Promise.all([
    db
      .from("regulation_customs_requirements")
      .select("hs_code, law_name, agency_name, document_name, start_date, last_seen_at")
      .eq("is_active", true)
      .in("hs_code", codes),
    loadAllChemFacts(db, casList),
    loadSettingLog(db, items.map((it) => it.no)),
  ]);
  if (customsRes.error) throw new Error(`세관장확인 현재 상태 읽기 실패: ${customsRes.error.message}`);

  return items
    .slice()
    .sort((a, b) => a.no - b.no)
    .map((item) => {
      const setting = settings.get(item.no);
      const labels = new Map(item.hsk10.map((h) => [h.code, h.label]));
      const slots: SlotView[] = slotsFor(item, setting).map((s) => ({
        default: s.default,
        defaultLabel: labels.get(s.default) ?? "",
        code: s.code,
        codeName: index.get(s.code)?.nameKo ?? "",
        enabled: s.enabled,
        inHsList: index.has(s.code) || !covered.has(s.code.slice(0, 6)),
      }));
      const itemCodes = new Set(activeCodes(item, setting));
      const customs = (customsRes.data ?? [])
        .filter((r) => itemCodes.has(String(r.hs_code)))
        .map((r) => ({
          hsCode: String(r.hs_code),
          lawName: String(r.law_name),
          agencyName: String(r.agency_name),
          documentName: String(r.document_name),
          startDate: String(r.start_date ?? ""),
          applies: customsApplies(String(r.hs_code), String(r.law_name)),
        }))
        .sort((a, b) => a.hsCode.localeCompare(b.hsCode) || a.lawName.localeCompare(b.lawName));
      const chemOfItem = chemRows.filter((r) => r.cas === item.cas);
      const chem = chemOfItem.map(({ source, category, value, noticeInfo }) => ({ source, category, value, noticeInfo }));
      const seen = [
        ...(customsRes.data ?? []).filter((r) => itemCodes.has(String(r.hs_code))).map((r) => String(r.last_seen_at ?? "")),
        ...chemOfItem.map((r) => r.lastSeenAt),
      ].filter(Boolean);
      const seenBySource: ItemDetail["seenBySource"] = {};
      const later = (k: ChemSource | "customs", at: string) => {
        if (at && (!seenBySource[k] || new Date(at) > new Date(seenBySource[k]!))) seenBySource[k] = at;
      };
      for (const r of chemOfItem) later(r.source, r.lastSeenAt);
      for (const r of customsRes.data ?? []) if (itemCodes.has(String(r.hs_code))) later("customs", String(r.last_seen_at ?? ""));
      const lastSeenAt = seen.length ? seen.reduce((a, b) => (new Date(a) > new Date(b) ? a : b)) : null;
      return {
        item,
        alertsEnabled: setting?.alertsEnabled ?? true,
        codesChanged: Boolean(setting?.codeSlots),
        slots,
        log: logs.get(item.no) ?? [],
        seenBySource,
        lastSeenAt,
        customs,
        chem,
      };
    });
}

async function loadAllChemFacts(db: SupabaseClient, casList: string[]) {
  const out: { cas: string; source: ChemSource; category: string; value: string; noticeInfo: string; lastSeenAt: string }[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("regulation_chem_facts")
      .select("cas, source, category, value, notice_info, last_seen_at")
      .eq("is_active", true)
      .in("cas", casList)
      .order("source")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`화학물질 정보·MSDS·위험물 현재 상태 읽기 실패: ${error.message}`);
    for (const r of data ?? []) {
      out.push({
        cas: String(r.cas),
        source: r.source as ChemSource,
        category: String(r.category),
        value: String(r.value),
        noticeInfo: String(r.notice_info ?? ""),
        lastSeenAt: String(r.last_seen_at ?? ""),
      });
    }
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/**
 * 과거 이력 줄의 field 앞 표시(customs-history.ts PAST_PREFIX와 같다).
 * 법령은 '[과거 이력] 개정', 세관장확인은 '[과거 이력] <법령> > 수입요건' 처럼 매일 비교의 칸 이름 앞에 붙는다.
 */
export const PAST_HISTORY_PREFIX = "[과거 이력] ";

/** 과거 이력 줄인지: field 가 '[과거 이력] '로 시작하는 것 하나의 규칙. */
export function isPastHistory(field: string): boolean {
  return field.startsWith(PAST_HISTORY_PREFIX);
}

/** 화면에 보일 칸 이름: '[과거 이력] ' 표시는 떼고 보인다(회색 "과거 이력" 표시가 따로 붙는다). */
export function displayField(field: string): string {
  return field.startsWith(PAST_HISTORY_PREFIX) ? field.slice(PAST_HISTORY_PREFIX.length) : field;
}

/**
 * 공통 적용 설명에 붙일 품목 목록(화면을 그릴 때 DB에서 뽑는다. 품목 이름은 코드에 적지 않는다).
 *   hazmat(위험물) = regulation_chem_facts(is_active) 중 source 'C', category '위험물안전관리법 품명', value가 '제N류'로 시작
 *   kreach(화평법 등록 대상) = source 'A', category '등록대상기존화학물질', value가 '해당'으로 시작
 * CAS → items.ts 품목("번호. 품명"), 번호 순.
 */
export async function loadCommonAppliesItems(db: SupabaseClient): Promise<Record<AppliesNoteList, string[]>> {
  // 고르는 규칙은 law-items.ts loadChemLists 하나(관련 품목과 같은 목록).
  const lists = await loadChemLists(db, await loadItemList(db));
  const names = (l: { no: number; nameKo: string }[]) => l.map((it) => `${it.no}. ${it.nameKo}`);
  return { hazmat: names(lists.hazmat), kreach: names(lists.kreach), imdg: names(lists.imdg), roadHazard: names(lists.roadHazard) };
}

/** 해당 여부 설명 한 줄. list가 있으면 품목 목록을 붙인다. */
export function appliesNoteText(note: AppliesNote | null, lists: Record<AppliesNoteList, string[]>): string | null {
  if (!note) return null;
  if (!note.list) return note.text;
  const items = lists[note.list];
  return `${note.text}: ${items.length ? items.join(", ") : "(지금 해당 품목 없음)"}`;
}

export type LawRowView = {
  watch: LawWatch;
  appliesNote: string | null; // 해당 여부 설명 한 줄(공통 적용 법령)
  related: LawItems | null; // 관련 품목(law-items.ts)
  pastHistory: { detectedAt: string; text: string }[]; // 개정 이력(최신 순, 불러온 이력 + 매일 비교 줄). text = 그 판 "공포 … / 시행 …"
  version: {
    lawKey: string;
    lawType: string;
    promulgatedOn: string | null;
    promulgationNo: string;
    revisionType: string;
    effectiveOn: string | null; // 법 전체 시행일(원문 기본정보 시행일자)
    effectiveDates: string[]; // 같은 판의 시행일 전부(법 전체 + 일부 조항, 2026-12-03). 비면 채우기 전
    ministry: string;
    lastSeenAt: string;
  } | null; // 아직 기준 저장 전이면 null
  url: string;
  /** 84단계: 적용시한이 있는 한시 고시의 끝날(supply-view.ts). 지났으면 판 상태 배지가 "적용 끝남" */
  endsOn?: string | null;
};

/** 관련 법령 탭: 감시 목록 순서대로 지금 판(regulation_law_versions)과 마지막 확인 시각. */
export async function loadLawView(db: SupabaseClient): Promise<{ rows: LawRowView[]; lastCheckedAt: string | null }> {
  const [versions, runs, past, lists, lawItems, supply] = await Promise.all([
    db
      .from("regulation_law_versions")
      .select("kind, law_key, name, law_type, promulgated_on, promulgation_no, revision_type, effective_on, effective_dates, ministry, last_seen_at")
      .eq("is_active", true),
    db
      .from("collection_runs")
      .select("finished_at")
      .eq("source", "regulation-law")
      .not("finished_at", "is", null)
      .order("finished_at", { ascending: false })
      .limit(1),
    db
      .from("regulation_changes")
      .select("name_ko, detected_at, after_value")
      .eq("source", "law")
      .neq("field", "국회 본회의 가결") // 국회 법률안 줄(30단계)은 개정 이력이 아니라 "국회 법률안" 칸에
      .order("detected_at", { ascending: false })
      .limit(1000),
    loadCommonAppliesItems(db),
    loadLawItems(db),
    loadSupplyState(db), // 84단계: 한시 고시 적용시한
  ]);
  if (versions.error) throw new Error(`법령 판 읽기 실패: ${versions.error.message}`);
  if (past.error) throw new Error(`개정 이력 읽기 실패: ${past.error.message}`);
  const byName = new Map((versions.data ?? []).map((r) => [`${r.kind}|${r.name}`, r]));
  // 개정 이력은 법령 이름으로 묶는다(법령ID는 법률·시행령마다 다르고, 이름이 감시 목록과 같다).
  const pastByName = new Map<string, { detectedAt: string; text: string }[]>();
  for (const p of past.data ?? []) {
    const list = pastByName.get(String(p.name_ko)) ?? [];
    list.push({ detectedAt: String(p.detected_at), text: String(p.after_value ?? "") });
    pastByName.set(String(p.name_ko), list);
  }
  const rows = LAW_WATCH.map((w) => {
    const r = byName.get(`${w.kind}|${w.name}`);
    return {
      watch: w,
      appliesNote: appliesNoteText(w.appliesNote, lists),
      related: lawItems.get(w.name) ?? null,
      pastHistory: pastByName.get(w.name) ?? [],
      version: r
        ? {
            lawKey: String(r.law_key),
            lawType: String(r.law_type ?? ""),
            promulgatedOn: r.promulgated_on == null ? null : String(r.promulgated_on).slice(0, 10),
            promulgationNo: String(r.promulgation_no ?? ""),
            revisionType: String(r.revision_type ?? ""),
            effectiveOn: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
            effectiveDates: Array.isArray(r.effective_dates) ? (r.effective_dates as string[]).map((d) => String(d).slice(0, 10)) : [],
            ministry: String(r.ministry ?? ""),
            lastSeenAt: String(r.last_seen_at),
          }
        : null,
      url: lawPageUrl(w.kind, w.name),
      endsOn: w.lawKey ? supplyEndOf(supply, w.lawKey) : null,
    };
  });
  // 마지막 확인 = 법령 확인 실행이 끝난 시각(화면 제목 줄 "마지막 확인"과 같은 읽기 방식이라 같으면 법령 탭은 감시 건수만 보인다)
  return { rows, lastCheckedAt: runs.data?.[0]?.finished_at ? String(runs.data[0].finished_at) : null };
}

export async function loadRecipients(db: SupabaseClient): Promise<Recipient[]> {
  return listRecipients(db);
}
