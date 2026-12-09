// 이력관리 화면과 내보내기가 함께 쓰는 검색 조건과 표시 값

import { parseDateInput, phoneDigits, withCommas } from "./format";
import { mergeDistrict, mergeSpecialIntoMemo, unloadLabel, type ReceiptInput } from "./receipt";
import type { Cell, Sheet } from "./xlsx";

/** 한 페이지에 보여 줄 접수 수. 화면을 내리지 않고 볼 수 있게 기본은 10건이다. */
export const PAGE_SIZES = [10, 20, 50] as const;
export const SOURCE_LABEL = { dashboard: "대시보드 입력", excel: "엑셀 이관", sample: "샘플" } as const;

export type ReceiptRecord = {
  id: number;
  customer_id: number;
  quote_no: string;
  receipt_date: string;
  apartment_name: string;
  contact_name: string | null;
  mobile: string | null;
  office_phone: string | null;
  fax: string | null;
  email: string | null;
  sido: string | null;
  sigungu: string | null;
  district: string | null;
  address_detail: string | null;
  is_quoted: boolean;
  is_ordered: boolean;
  /** 정해진 키(manual 등) 또는 직접 적은 말 */
  unload_method: string | null;
  floor_info: string | null;
  underground_truck_fee: number | null;
  delivery_fee: number | null;
  /** 결제방식(2026-12-09 추가). 예: 계산서 발행(계좌이체), 카드 결제 */
  payment_method?: string | null;
  payment_terms: string | null;
  special_note: string | null;
  memo: string | null;
  /** 발주일. 접수 상세에서 넣으면 '발주 확정'이 자동으로 체크된다. */
  order_date: string | null;
  source: keyof typeof SOURCE_LABEL;
  edited_at: string | null;
  /** 접수를 만든 시각. 견적서는 이 시각의 양식·기본값으로 그린다. */
  created_at: string;
  items: {
    line_no: number;
    product_name: string;
    spec_kg: number | null;
    spec_text: string | null;
    qty: number | null;
    unit_price: number | null;
    price_is_temp: boolean;
  }[];
};

type Item = ReceiptRecord["items"][number];

/** 예전 불러오기가 단가를 읽지 못해 비고에 남긴 글: '단가(포) 원본: 10,700 (임의단가)' */
const PRICE_NOTE = /^단가\(포\) 원본:\s*([\d,]+)\s*(?:원)?\s*(\(?\s*임의\s*단가\s*\)?)?\s*$/;

/** 비고에서 '단가(포) 원본' 글을 찾는다. 없으면 null */
export function priceNoteOf(memo: string | null): { price: number; temp: boolean; rest: string | null } | null {
  if (!memo) return null;
  const parts = memo.split(" / ");
  const at = parts.findIndex((part) => PRICE_NOTE.test(part.trim()));
  if (at < 0) return null;
  const match = parts[at].trim().match(PRICE_NOTE);
  const price = Number(match?.[1].replace(/,/g, ""));
  if (!Number.isSafeInteger(price) || price <= 0) return null;
  const rest = parts.filter((_, i) => i !== at).join(" / ").trim();
  return { price, temp: Boolean(match?.[2]), rest: rest || null };
}

/**
 * 예전 불러오기로 들어와 단가가 비고에만 있는 접수(품목 한 줄)는 그 값을 단가로 보여 주고, 비고에서는 그 글을 뺀다.
 * DB는 그대로 두고 읽을 때만 바꾼다. 접수 상세에서 '수정 저장'하면 이 값으로 저장된다(임의단가 표시도 유지).
 */
export function recoverPrice(r: ReceiptRecord): ReceiptRecord {
  if (r.items.length !== 1 || r.items[0].unit_price !== null) return r;
  const note = priceNoteOf(r.memo);
  if (!note) return r;
  return { ...r, memo: note.rest, items: [{ ...r.items[0], unit_price: note.price, price_is_temp: note.temp }] };
}

export function specLabel(item: Item): string {
  return item.spec_kg !== null ? `${item.spec_kg}kg` : (item.spec_text ?? "");
}

export function amountOf(item: Item): number | null {
  return item.qty !== null && item.unit_price !== null ? item.qty * item.unit_price : null;
}

const won = (value: number | null) => (value === null ? "" : value.toLocaleString("ko-KR"));
const regionOf = (r: ReceiptRecord) => [r.sido, r.sigungu].filter(Boolean).join(" ");

// ---------- 진행 단계 ----------

/** 진행 단계. 표의 '진행 상태' 열에 보이는 값이기도 하다. */
export const STAGES = [
  { key: "toQuote", label: "견적 대기", note: "견적서를 아직 보내지 않은 접수" },
  { key: "toOrder", label: "발주 대기", note: "견적서를 보냈고 발주를 기다리는 접수" },
  { key: "ordered", label: "발주 확정", note: "발주가 확정된 접수" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];

export function stageOf(r: ReceiptRecord): (typeof STAGES)[number] {
  return r.is_ordered ? STAGES[2] : r.is_quoted ? STAGES[1] : STAGES[0];
}

/**
 * 이력관리 기간 빠른 선택(1주·1달·1년·전체. 2026-12-05 담당자 요청으로 셋만 두었다가, 2026-12-07 회사 피드백으로 1년을 더했다). 목록·단계 카드·'검색 결과 전체' 내보내기가 같은 기간을 쓴다(2026-12-05 담당자 요청).
 * 주소에 기간도 날짜도 없으면 기본값(최근 1달). 이력이 수천 건이 되어도 카드가 지금 할 일만 세도록.
 */
export const PERIODS = [
  { key: "1w", label: "1주", days: 7 },
  { key: "1m", label: "1달", days: 30 },
  { key: "1y", label: "1년", days: 365 },
  { key: "all", label: "전체", days: 0 },
] as const;
export type PeriodKey = (typeof PERIODS)[number]["key"];
export const DEFAULT_PERIOD: PeriodKey = "1m";

/** 견적 대기가 접수일부터 이 날수를 넘으면 단계 카드에서 뺀다(사실상 끝난 옛 접수). 목록에는 그대로 남는다. */
export const STALE_QUOTE_DAYS = 90;

/** 서울 기준 오늘 YYYY-MM-DD */
export function seoulToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

/** YYYY-MM-DD 에서 n 일 전 */
function daysBefore(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

/** 기간 빠른 선택 → 접수일 범위(오늘 포함 N일). '전체'는 범위 없음 */
export function periodRange(key: PeriodKey, today: string): { from?: string; to?: string } {
  const days = PERIODS.find((p) => p.key === key)?.days ?? 0;
  return days > 0 ? { from: daysBefore(today, days - 1), to: today } : {};
}

/** 발주 대기가 이 날수 이상이면 다시 연락할 접수로 강조한다. 발송일을 따로 저장하지 않아 접수일부터 센다. */
export const LONG_WAIT_DAYS = 7;

/** 발주 대기 중인 접수가 접수일부터 며칠 지났는지. 발주 대기가 아니면 null */
export function waitingDays(r: ReceiptRecord, today: string): number | null {
  if (!r.is_quoted || r.is_ordered) return null;
  const days = Math.round((Date.parse(today) - Date.parse(r.receipt_date)) / 86_400_000);
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

// ---------- 표의 열과 열 필터 ----------

/** 표의 열. 머리글마다 엑셀처럼 정렬과 필터를 건다. */
export const COLUMNS = [
  // 진행 상태를 맨 앞에 두어 바로 체크할 수 있게 한다.
  { key: "status", label: "진행 상태" },
  { key: "no", label: "견적번호" },
  { key: "date", label: "접수일" },
  { key: "name", label: "거래처명" },
  { key: "product", label: "품목" },
  { key: "spec", label: "규격" },
  { key: "qty", label: "수량" },
  { key: "price", label: "단가" },
  { key: "amount", label: "금액" },
  { key: "payment", label: "결제일" },
  { key: "contact", label: "담당자" },
] as const;
export type ColumnKey = (typeof COLUMNS)[number]["key"];
const COLUMN_KEYS = COLUMNS.map((c) => c.key) as ColumnKey[];
const NUMERIC: ColumnKey[] = ["qty", "price", "amount"];

/** 빈 칸을 목록에서 고를 수 있게 붙이는 이름 */
export const BLANK = "(빈 칸)";

/** 한 접수가 그 열에 가진 값들. 품목이 여러 줄이면 품목 열 값도 여러 개다. */
export function columnValues(r: ReceiptRecord, key: ColumnKey): string[] {
  const items = r.items.length > 0 ? r.items : [null];
  const of = (pick: (item: Item) => string) => items.map((item) => (item ? pick(item) : ""));
  const values = {
    no: () => [r.quote_no],
    date: () => [r.receipt_date],
    name: () => [r.apartment_name],
    product: () => of((i) => i.product_name),
    spec: () => of(specLabel),
    qty: () => of((i) => won(i.qty)),
    price: () => of((i) => won(i.unit_price)),
    amount: () => of((i) => won(amountOf(i))),
    status: () => [stageOf(r).label],
    payment: () => [r.payment_terms ?? ""],
    contact: () => [r.contact_name ?? ""],
  }[key]();
  return values.map((value) => value.trim() || BLANK);
}

/**
 * 열 하나의 조건. text 는 그 글자가 들어간 값, only 는 고른 값만, except 는 뺀 값을 뺀 나머지.
 * 주소가 길어지지 않게 체크 목록은 고른 값과 뺀 값 중 적은 쪽으로 적는다.
 */
export type ColumnFilter = { text?: string; only?: string[]; except?: string[] };
export type SortOrder = { key: ColumnKey; desc: boolean };

export type Filters = {
  q?: string;
  /** 기간 빠른 선택. 있으면 from/to 는 이 값에서 나온 것이고 주소에는 period 만 적는다. 없으면 직접 고른 날짜(from/to) */
  period?: PeriodKey;
  from?: string;
  to?: string;
  /** 비어 있으면 샘플을 뺀 전체 */
  source?: keyof typeof SOURCE_LABEL;
  sort?: SortOrder;
  columns: Partial<Record<ColumnKey, ColumnFilter>>;
};

export function isColumnActive(filter: ColumnFilter | undefined): boolean {
  return Boolean(filter && (filter.text || filter.only || filter.except?.length));
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function allOf(params: Params, key: string): string[] {
  const raw = params instanceof URLSearchParams ? params.getAll(key) : [params[key]].flat();
  return raw.filter((v): v is string => typeof v === "string").map((v) => v.trim().slice(0, 200));
}
const oneOf = (params: Params, key: string) => allOf(params, key)[0] || undefined;

export function readFilters(params: Params, today: string = seoulToday()): Filters {
  const filters: Filters = { columns: {} };
  for (const key of ["q", "from", "to"] as const) {
    const value = oneOf(params, key)?.slice(0, 100);
    if (value) filters[key] = value;
  }
  // 기간: period 가 있으면 그것, 직접 고른 날짜도 없으면 기본값(최근 1달)
  const period = oneOf(params, "period");
  if (PERIODS.some((p) => p.key === period)) filters.period = period as PeriodKey;
  else if (!filters.from && !filters.to) filters.period = DEFAULT_PERIOD;
  if (filters.period) {
    const range = periodRange(filters.period, today);
    filters.from = range.from;
    filters.to = range.to;
  }
  const source = oneOf(params, "source");
  if (source && Object.hasOwn(SOURCE_LABEL, source)) filters.source = source as Filters["source"];
  const [sortKey, order] = (oneOf(params, "sort") ?? "").split(".");
  if (COLUMN_KEYS.includes(sortKey as ColumnKey)) filters.sort = { key: sortKey as ColumnKey, desc: order === "desc" };

  for (const key of COLUMN_KEYS) {
    const text = oneOf(params, `t.${key}`);
    // 체크 목록은 값이 많아도 500개까지만 받는다.
    const only = allOf(params, `in.${key}`).slice(0, 500);
    const except = allOf(params, `ex.${key}`).slice(0, 500);
    const filter: ColumnFilter = {};
    if (text) filter.text = text;
    else if (only.length) filter.only = only;
    else if (except.length) filter.except = except;
    if (isColumnActive(filter)) filters.columns[key] = filter;
  }
  return filters;
}

export function filtersToQuery(filters: Filters): URLSearchParams {
  const query = new URLSearchParams();
  // 기간 빠른 선택이면 period 만(기본값이면 생략), 직접 고른 날짜면 from/to
  const keys = filters.period ? (["q", "source"] as const) : (["q", "from", "to", "source"] as const);
  for (const key of keys) {
    const value = filters[key];
    if (value) query.set(key, value);
  }
  if (filters.period && filters.period !== DEFAULT_PERIOD) query.set("period", filters.period);
  if (filters.sort) query.set("sort", `${filters.sort.key}.${filters.sort.desc ? "desc" : "asc"}`);
  for (const key of COLUMN_KEYS) {
    const filter = filters.columns[key];
    if (filter?.text) query.set(`t.${key}`, filter.text);
    else {
      filter?.only?.forEach((value) => query.append(`in.${key}`, value));
      filter?.except?.forEach((value) => query.append(`ex.${key}`, value));
    }
  }
  return query;
}

const squash = (value: string) => value.toLowerCase().replace(/\s+/g, "");

function passes(values: string[], filter: ColumnFilter): boolean {
  if (filter.text) {
    const wanted = squash(filter.text);
    return values.some((value) => value !== BLANK && squash(value).includes(wanted));
  }
  if (filter.only) return values.some((value) => filter.only!.includes(value));
  if (filter.except) return values.some((value) => !filter.except!.includes(value));
  return true;
}

/** 통합 검색에서 찾는 말들. 띄어쓰기는 무시한다. */
function searchText(r: ReceiptRecord): string {
  const numbers = (value: number | null) => (value === null ? [] : [String(value), withCommas(String(value))]);
  const phones = [r.mobile, r.office_phone, r.fax].flatMap((phone) => (phone ? [phone, phoneDigits(phone)] : []));
  return [
    r.quote_no,
    r.receipt_date,
    r.apartment_name,
    regionOf(r),
    r.district,
    r.address_detail,
    r.contact_name,
    ...phones,
    r.email,
    r.payment_method ?? null,
    r.payment_terms,
    r.special_note,
    r.memo,
    r.floor_info,
    unloadLabel(r.unload_method),
    SOURCE_LABEL[r.source],
    ...r.items.flatMap((item) => [item.product_name, specLabel(item), ...numbers(item.qty), ...numbers(item.unit_price), ...numbers(amountOf(item))]),
  ]
    .filter(Boolean)
    .map((value) => squash(String(value)))
    // 한 낱말이 두 칸에 걸쳐 맞지 않게 칸 사이를 띄운다.
    .join("\n");
}

/**
 * 조건을 모두 만족하는 접수. 순서는 그대로 둔다.
 * skip 에 적은 열의 조건은 보지 않는다. 그 열의 필터 목록을 만들 때 쓴다(엑셀과 같은 방식).
 */
export function filterReceipts(records: ReceiptRecord[], filters: Filters, skip?: ColumnKey): ReceiptRecord[] {
  const from = parseDateInput(filters.from ?? "");
  const to = parseDateInput(filters.to ?? "");
  const words = (filters.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const columns = Object.entries(filters.columns).filter(([key, filter]) => key !== skip && isColumnActive(filter)) as [
    ColumnKey,
    ColumnFilter,
  ][];

  return records.filter((r) => {
    // 샘플 접수는 출처에서 '샘플'을 고를 때만 보인다.
    if (filters.source ? r.source !== filters.source : r.source === "sample") return false;
    if (from && r.receipt_date < from) return false;
    if (to && r.receipt_date > to) return false;
    if (!columns.every(([key, filter]) => passes(columnValues(r, key), filter))) return false;
    if (words.length === 0) return true;
    const text = searchText(r);
    return words.every((word) => text.includes(word));
  });
}

function sortValue(r: ReceiptRecord, key: ColumnKey): string | number {
  if (NUMERIC.includes(key)) {
    const numbers = columnValues(r, key).map((v) => Number(v.replace(/,/g, ""))).filter(Number.isFinite);
    return numbers.length ? Math.max(...numbers) : -Infinity;
  }
  if (key === "status") return STAGES.indexOf(stageOf(r));
  return columnValues(r, key).join(" ");
}

/** 정렬. 정렬하지 않으면 받은 순서(접수일 최신순)를 그대로 쓴다. */
export function sortReceipts(records: ReceiptRecord[], sort?: SortOrder): ReceiptRecord[] {
  if (!sort) return records;
  const sign = sort.desc ? -1 : 1;
  return [...records].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ko", { numeric: true });
    return order * sign || b.id - a.id;
  });
}

export type ColumnOptions = Record<ColumnKey, string[]>;

/** 머리글 필터에 보여 줄 값. 다른 열의 조건으로 거른 접수에 있는 값만 담는다. */
export function columnOptions(records: ReceiptRecord[], filters: Filters): ColumnOptions {
  const options = {} as ColumnOptions;
  for (const key of COLUMN_KEYS) {
    const values = new Set(filterReceipts(records, filters, key).flatMap((r) => columnValues(r, key)));
    const list = [...values];
    if (NUMERIC.includes(key)) list.sort((a, b) => (Number(a.replace(/,/g, "")) || 0) - (Number(b.replace(/,/g, "")) || 0));
    else if (key === "status") list.sort((a, b) => STAGES.findIndex((s) => s.label === a) - STAGES.findIndex((s) => s.label === b));
    else if (key === "date" || key === "no") list.sort((a, b) => b.localeCompare(a, "ko", { numeric: true }));
    else list.sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
    // 빈 칸은 맨 뒤에 둔다.
    options[key] = [...list.filter((v) => v !== BLANK), ...list.filter((v) => v === BLANK)];
  }
  return options;
}

export type StageCounts = Record<StageKey, number> & { longWait: number; staleQuote: number };

/**
 * 진행 상태 열을 뺀 나머지 조건(기간 포함)으로 거른 뒤 단계마다 센다. 단계 버튼을 눌러도 다른 단계의 건수가 보인다.
 * 접수일부터 STALE_QUOTE_DAYS 일 넘은 견적 대기는 카드에서 빼고 staleQuote 로 따로 센다(목록에는 남는다).
 */
export function stageCounts(records: ReceiptRecord[], filters: Filters, today: string): StageCounts {
  const counts: StageCounts = { toQuote: 0, toOrder: 0, ordered: 0, longWait: 0, staleQuote: 0 };
  const staleBefore = daysBefore(today, STALE_QUOTE_DAYS);
  for (const r of filterReceipts(records, filters, "status")) {
    const stage = stageOf(r).key;
    if (stage === "toQuote" && r.receipt_date < staleBefore) {
      counts.staleQuote += 1;
      continue;
    }
    counts[stage] += 1;
    if (stage === "toOrder" && (waitingDays(r, today) ?? 0) >= LONG_WAIT_DAYS) counts.longWait += 1;
  }
  return counts;
}

// ---------- 엑셀 내보내기 ----------

/** 회사 접수내역 파일과 같은 열 순서와 머리글. 머리글 위 두 줄도 원본처럼 비워 두거나 안내를 적는다. */
const SHEET_HEADER = [
  "견적", "발주", "견적번호", "접수일", "담당자", "품목", "규격\n(kg)", "주문수량\n(포)", "단가\n(포)",
  "아파트명", "핸드폰", "사무실번호", "팩스", "이메일", "주소(도-시-구)", "상세주소", "수작업,지게차",
  "지상/지하", "지하독차", "배송료", "결제일", "특이사항", "비고",
];
const SHEET_WIDTHS = [6, 6, 13, 12, 9, 18, 8, 10, 10, 34, 15, 15, 15, 22, 18, 44, 11, 11, 10, 10, 16, 36, 24];

/** 회사 접수내역 파일과 같은 양식으로 내보낸다. 품목 한 줄이 시트의 한 줄이고, 오래된 접수부터 적는다. */
export function receiptsSheet(records: ReceiptRecord[]): Sheet {
  const text = (value: string | null | undefined): Cell => ({ value: value ?? null, style: "text" });
  const number = (value: number | null | undefined): Cell => ({ value: value ?? null, style: "number" });
  const ordered = [...records].sort(
    (a, b) => a.receipt_date.localeCompare(b.receipt_date) || a.quote_no.localeCompare(b.quote_no, "ko", { numeric: true }),
  );
  const lines = ordered.flatMap((r) =>
    (r.items.length > 0 ? r.items : [null]).map((item): Cell[] => [
      text(r.is_quoted ? "O" : ""),
      text(r.is_ordered ? "O" : ""),
      text(r.quote_no),
      { value: r.receipt_date, style: "date" },
      text(r.contact_name),
      text(item?.product_name),
      item && item.spec_kg !== null ? number(item.spec_kg) : text(item?.spec_text),
      number(item?.qty),
      // 임의단가는 같은 칸에 표시한다. 값은 숫자 그대로라 계산할 수 있다.
      item?.price_is_temp ? { value: item.unit_price, style: "tempPrice" } : number(item?.unit_price),
      text(r.apartment_name),
      text(r.mobile),
      text(r.office_phone),
      text(r.fax),
      text(r.email),
      text(regionOf(r)),
      text(r.address_detail),
      text(unloadLabel(r.unload_method)),
      text(r.floor_info),
      number(r.underground_truck_fee),
      number(r.delivery_fee),
      text(r.payment_terms),
      text(r.special_note),
      text(r.memo),
    ]),
  );
  const hasTemp = ordered.some((r) => r.items.some((i) => i.price_is_temp));
  // 원본 파일은 셋째 줄이 머리글이고 둘째 줄에 '임의 단가' 안내가 있다.
  const note: Cell[] = SHEET_HEADER.map((_, index) => (index === 8 && hasTemp ? { value: "임의 단가", style: "notice" } : null));
  return {
    name: "접수내역",
    rows: [[], note, SHEET_HEADER.map((value): Cell => ({ value, style: "header" })), ...lines],
    widths: SHEET_WIDTHS,
  };
}

/** 저장된 접수를 입력 칸 모양(글자)으로 바꾼다. 접수 상세에서 고칠 때 쓴다. */
export function inputFromRecord(r: ReceiptRecord): ReceiptInput {
  return mergeDistrict(mergeSpecialIntoMemo(inputFromRecordRaw(r)));
}

function inputFromRecordRaw(r: ReceiptRecord): ReceiptInput {
  const text = (value: string | null) => value ?? "";
  const number = (value: number | null) => (value === null ? "" : withCommas(String(value)));
  return {
    isQuoted: r.is_quoted,
    isOrdered: r.is_ordered,
    receiptDate: r.receipt_date,
    orderDate: r.order_date ?? "",
    apartmentName: r.apartment_name,
    contactName: text(r.contact_name),
    mobile: text(r.mobile),
    officePhone: text(r.office_phone),
    fax: text(r.fax),
    email: text(r.email),
    sido: text(r.sido),
    sigungu: text(r.sigungu),
    district: text(r.district),
    addressDetail: text(r.address_detail),
    unloadMethod: r.unload_method ?? "",
    floorInfo: text(r.floor_info),
    undergroundTruckFee: number(r.underground_truck_fee),
    deliveryFee: number(r.delivery_fee),
    paymentMethod: text(r.payment_method ?? null),
    paymentTerms: text(r.payment_terms),
    specialNote: text(r.special_note),
    memo: text(r.memo),
    items: r.items.map((item) => ({
      product: item.product_name,
      spec: item.spec_kg !== null ? String(item.spec_kg) : text(item.spec_text),
      qty: number(item.qty),
      unitPrice: number(item.unit_price),
    })),
  };
}
