// 지금 품목 목록 = items.ts 기본 28종 + 화면에서 더한 추가 품목(regulation_custom_items, is_active = true).
// 품목이 필요한 실행 코드(매일 비교, 화면, 관련 품목, 품목 거르기, 알림, 품목 설정)는 모두 loadItemList 하나로 읽는다.
// items.ts 는 고치지 않는다(28종 자체를 검사하는 check-items.mjs 만 items.ts 를 직접 읽는다).
// 추가 품목 표가 아직 없으면(표 파일 반영 전) 28종만 돌려준다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { REGULATION_ITEMS } from "./items";
import type { HskCandidate, RegulationItem } from "./items";

export const CUSTOM_ITEMS_TABLE = "regulation_custom_items";
/** 기본 품목 번호의 끝. 추가 품목은 29번부터(표의 identity). */
export const BASE_ITEM_MAX_NO = 28;

/** 목록의 한 품목. custom = 화면에서 더한 품목(빼기 가능). */
export type ListItem = RegulationItem & { custom: boolean };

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
};

const USES: RegulationItem["use"][] = ["미확인", "공업", "식품", "의약", "사료"];

function isMissingTable(error: { code?: string; message: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|Could not find the table/i.test(error.message);
}

/** 추가 품목 표의 줄(빼기한 줄 포함 여부 선택). 표가 없으면 빈 목록. */
export async function loadCustomItems(db: SupabaseClient, opts: { includeInactive?: boolean } = {}): Promise<CustomItemRow[]> {
  let q = db
    .from(CUSTOM_ITEMS_TABLE)
    .select("item_no, name_ko, cas, hs6, hsk10, use, note, is_active, created_at, created_by, updated_at")
    .order("item_no");
  if (!opts.includeInactive) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error) {
    if (isMissingTable(error)) return [];
    throw new Error(`추가 품목 읽기 실패: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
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
  }));
}

/** 추가 품목 줄 → 목록 품목. sharedCode(같은 10자리에 다른 물질도 묶이는지)는 추가 품목에서 받지 않아 "아니오"로 둔다(기준 파일 출력에만 쓰임). */
export function toListItem(r: CustomItemRow): ListItem {
  return { no: r.itemNo, nameKo: r.nameKo, cas: r.cas, hs6: r.hs6, hsk10: r.hsk10, sharedCode: "아니오", use: r.use, note: r.note, custom: true };
}

/** 기본 28종만(DB 없이 돌 때). */
export function baseItemList(): ListItem[] {
  return REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
}

/** 지금 품목 목록: 기본 28종 + 추가 품목(켜진 것), 번호 순. db가 없으면 28종만. */
export async function loadItemList(db: SupabaseClient | null): Promise<ListItem[]> {
  const base = baseItemList();
  if (!db) return base;
  const custom = (await loadCustomItems(db)).map(toListItem);
  return [...base, ...custom].sort((a, b) => a.no - b.no);
}
