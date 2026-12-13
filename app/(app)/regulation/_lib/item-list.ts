// 지금 품목 목록 = items.ts 기본 28종 + 화면에서 더한 추가 품목(regulation_custom_items, is_active = true).
// 품목이 필요한 실행 코드(매일 비교, 화면, 관련 품목, 품목 거르기, 알림, 품목 설정)는 모두 loadItemList 하나로 읽는다.
// items.ts 는 고치지 않는다(28종 자체를 검사하는 check-items.mjs 만 items.ts 를 직접 읽는다).
// 추가 품목 표가 아직 없으면(표 파일 반영 전) 28종만 돌려준다.
// 추가 품목은 해외 검색 이름(외국어 이름, 2026-12-04 23단계: overseas-name-lookup.ts)도 같이 읽는다. 그 칸이 아직 없으면(표 파일 반영 전) 이름 없이.

import type { SupabaseClient } from "@supabase/supabase-js";
import { REGULATION_ITEMS } from "./items";
import type { HskCandidate, RegulationItem } from "./items";
import { removedName } from "./removed-item";
import { OVERSEAS_NAME_STATUSES, type OverseasNameSet, type OverseasNameStatus } from "./overseas-name-lookup";

export const CUSTOM_ITEMS_TABLE = "regulation_custom_items";
/** 기본 품목 번호의 끝. 추가 품목은 29번부터(표의 identity). */
export const BASE_ITEM_MAX_NO = 28;

/** 추가 품목의 해외 검색 이름(DB). 기본 28종은 overseas-names.ts 라 이 값이 없다. */
export type CustomOverseasNames = OverseasNameSet & {
  enAlt: string[];
  viAlt: string[];
  source: string;
  status: OverseasNameStatus;
  checkedAt: string | null;
  searchedAt: string | null; // 이 이름으로 해외 검색을 처음 마친 시각(null = 아직, 첫 검색 결과는 기준으로만)
};

/** 목록의 한 품목. custom = 화면에서 더한 품목(빼기 가능). overseasNames = 추가 품목의 해외 검색 이름(기본 28종은 없음). */
export type ListItem = RegulationItem & {
  custom: boolean;
  overseasNames?: CustomOverseasNames;
  /** 추가 품목을 더한(되살린) 시각. 표의 updated_at 은 더하기·되살리기·빼기 때만 바뀐다. 기본 28종은 없음 */
  addedAt?: string;
};

export type CustomItemRow = {
  itemNo: number;
  nameKo: string;
  cas: string;
  hs6: string;
  hsk10: HskCandidate[];
  use: RegulationItem["use"];
  note: string;
  isActive: boolean;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  overseasNames: CustomOverseasNames | null; // 해외 검색 이름 칸이 아직 없으면 null
};

const USES: RegulationItem["use"][] = ["미확인", "공업", "식품", "의약", "사료"];

function isMissingTable(error: { code?: string; message: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|Could not find the table/i.test(error.message);
}

const BASE_COLUMNS = "item_no, name_ko, cas, hs6, hsk10, use, note, is_active, created_at, created_by, updated_at";
const NAME_COLUMNS =
  "name_en, name_zh, name_ja, name_vi, name_de, name_sv, name_en_alt, name_vi_alt, names_source, names_status, names_checked_at, names_searched_at";

/** 해외 검색 이름 칸이 아직 없을 때(표 파일 반영 전)의 오류 */
function isMissingColumn(error: { code?: string; message: string }): boolean {
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(error.message);
}

const strList = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : []);

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- DB 줄
function namesOf(r: any): CustomOverseasNames | null {
  if (!("names_status" in r)) return null;
  const status = OVERSEAS_NAME_STATUSES.includes(r.names_status) ? (r.names_status as OverseasNameStatus) : "조회 전";
  return {
    en: String(r.name_en ?? ""),
    zh: String(r.name_zh ?? ""),
    ja: String(r.name_ja ?? ""),
    vi: String(r.name_vi ?? ""),
    de: String(r.name_de ?? ""),
    sv: String(r.name_sv ?? ""),
    enAlt: strList(r.name_en_alt),
    viAlt: strList(r.name_vi_alt),
    source: String(r.names_source ?? ""),
    status,
    checkedAt: r.names_checked_at ? String(r.names_checked_at) : null,
    searchedAt: r.names_searched_at ? String(r.names_searched_at) : null,
  };
}

/** 추가 품목 표의 줄(빼기한 줄 포함 여부 선택). 표가 없으면 빈 목록. 해외 검색 이름 칸이 없으면 이름 없이(overseasNames = null). */
export async function loadCustomItems(db: SupabaseClient, opts: { includeInactive?: boolean } = {}): Promise<CustomItemRow[]> {
  const run = (cols: string) => {
    let q = db.from(CUSTOM_ITEMS_TABLE).select(cols).order("item_no");
    if (!opts.includeInactive) q = q.eq("is_active", true);
    return q;
  };
  let { data, error } = await run(`${BASE_COLUMNS}, ${NAME_COLUMNS}`);
  if (error && isMissingColumn(error)) ({ data, error } = await run(BASE_COLUMNS));
  if (error) {
    if (isMissingTable(error)) return [];
    throw new Error(`추가 품목 읽기 실패: ${error.message}`);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- DB 줄
  return ((data ?? []) as any[]).map((r) => ({
    itemNo: Number(r.item_no),
    nameKo: String(r.name_ko),
    cas: String(r.cas),
    hs6: String(r.hs6),
    hsk10: Array.isArray(r.hsk10)
      ? (r.hsk10 as { code?: unknown; label?: unknown }[]).map((h) => ({ code: String(h.code ?? ""), label: String(h.label ?? "") }))
      : [],
    use: USES.includes(r.use as RegulationItem["use"]) ? (r.use as RegulationItem["use"]) : "미확인",
    note: String(r.note ?? ""),
    isActive: r.is_active === true,
    createdAt: String(r.created_at),
    createdBy: String(r.created_by ?? ""),
    updatedAt: String(r.updated_at),
    overseasNames: namesOf(r),
  }));
}

/** 추가 품목 줄 → 목록 품목. sharedCode(같은 10자리에 다른 물질도 묶이는지)는 추가 품목에서 받지 않아 "아니오"로 둔다(기준 파일 출력에만 쓰임). */
export function toListItem(r: CustomItemRow): ListItem {
  return {
    no: r.itemNo,
    nameKo: r.nameKo,
    cas: r.cas,
    hs6: r.hs6,
    hsk10: r.hsk10,
    sharedCode: "아니오",
    use: r.use,
    note: r.note,
    custom: true,
    addedAt: r.updatedAt,
    ...(r.overseasNames ? { overseasNames: r.overseasNames } : {}),
  };
}

/** 뺀 추가 품목의 번호 → "이름 (뺀 품목)". 지난 기록·목록에 번호만 보이지 않게(2026-12-13). 못 읽으면 빈 표 */
export async function loadRemovedNames(db: SupabaseClient): Promise<Map<number, string>> {
  const rows = await loadCustomItems(db, { includeInactive: true }).catch((e: unknown) => {
    console.error("[규제] 뺀 품목 이름 읽기 실패:", e instanceof Error ? e.message : e);
    return [];
  });
  return new Map(rows.filter((r) => !r.isActive).map((r) => [r.itemNo, removedName(r.nameKo)]));
}

export function mergeWatchItems(custom: ListItem[]): ListItem[] {
  const items = [...baseItemList(), ...custom];
  return items.sort((a, b) => a.no - b.no);
}

/** 회사 원본의 기본 28종. */
export function baseItemList(): ListItem[] {
  return REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
}

/** 회사 기본 품목과 활성 추가 품목을 번호 순으로 반환한다. */
export async function loadItemList(db: SupabaseClient | null): Promise<ListItem[]> {
  return mergeWatchItems(db ? (await loadCustomItems(db)).map(toListItem) : []);
}
