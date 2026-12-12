// 추가 품목 해외 검색 이름(regulation_custom_items 의 name_* 칸) 저장·다시 찾기·첫 검색 표시(2026-12-04, 23단계). 서버에서만 쓴다.
// - 품목 추가(custom-items.ts saveNewItem): 찾은 이름을 품목과 같이 저장한다(조회 실패여도 품목은 저장, 상태 "조회 실패").
// - 해외 매일 확인 시작(overseas-check.ts): 상태가 "조회 실패"·"조회 전"인 추가 품목만 하루 5품목까지 다시 찾는다(refreshPendingNames).
// - 첫 검색: 이름이 새로 생긴 품목은 처음 해외 검색에서 찾은 문서를 공포일 기준(처음 본 날 = 공포일 09:00)으로 저장해
//   카드·[최근 7일]에 지난 문서가 한꺼번에 "새 문서"로 몰리지 않게 한다. 검색을 마치면 names_searched_at 을 적는다(markNamesSearched).

import type { SupabaseClient } from "@supabase/supabase-js";
import { getKecoChemicalsAdapter } from "../_adapters/keco-chemicals";
import { getWikidataAdapter } from "../_adapters/wikidata";
import { CUSTOM_ITEMS_TABLE, type CustomOverseasNames, type ListItem } from "./item-list";
import { DAILY_RETRY_MAX, RETRY_STATUSES, lookupOverseasNames, type FoundOverseasNames } from "./overseas-name-lookup";

/** 찾은 이름 → 표 칸 */
export function namesToColumns(f: FoundOverseasNames): Record<string, unknown> {
  return {
    name_en: f.en,
    name_zh: f.zh,
    name_ja: f.ja,
    name_vi: f.vi,
    name_de: f.de,
    name_sv: f.sv,
    name_en_alt: f.enAlt,
    name_vi_alt: f.viAlt,
    names_source: f.source,
    names_status: f.status,
    names_checked_at: f.checkedAt,
  };
}

/** 찾은 이름 → 목록 품목의 overseasNames(처음 검색 전이라 searchedAt = null) */
export function toCustomNames(f: FoundOverseasNames, searchedAt: string | null = null): CustomOverseasNames {
  return {
    en: f.en,
    zh: f.zh,
    ja: f.ja,
    vi: f.vi,
    de: f.de,
    sv: f.sv,
    enAlt: f.enAlt,
    viAlt: f.viAlt,
    source: f.source,
    status: f.status,
    checkedAt: f.checkedAt,
    searchedAt,
  };
}

/** 한국환경공단 영문명(영어 다른 이름 근거). 키가 없거나 실패하면 빈 목록 */
export async function kecoEnglishNames(cas: string): Promise<string[]> {
  const keco = getKecoChemicalsAdapter();
  if (keco.source !== "real") return [];
  try {
    const r = await keco.lookupByCas(cas);
    return r.substances.map((s) => s.nameEng).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * 상태가 "조회 실패"·"조회 전"인 추가 품목을 하루 max(기본 5)품목까지 다시 찾는다. items 의 overseasNames 를 그 자리에서 바꾼다.
 * dryRun 이면 찾기만 하고 표에 쓰지 않는다. sample 이면 하지 않는다.
 */
export async function refreshPendingNames(opts: {
  db: SupabaseClient;
  items: ListItem[];
  dryRun: boolean;
  sample: boolean;
  log: (line: string) => void;
  max?: number;
}): Promise<{ tried: number; found: number; failed: number; changedNos: number[] }> {
  const out = { tried: 0, found: 0, failed: 0, changedNos: [] as number[] };
  if (opts.sample) return out;
  const pending = opts.items.filter((it) => it.custom && it.overseasNames && RETRY_STATUSES.includes(it.overseasNames.status)).slice(0, opts.max ?? DAILY_RETRY_MAX);
  if (pending.length === 0) return out;
  const wd = getWikidataAdapter();
  for (const it of pending) {
    out.tried += 1;
    const f = await lookupOverseasNames(wd, it.cas, await kecoEnglishNames(it.cas));
    if (f.status === "조회 실패") out.failed += 1;
    else out.found += 1;
    opts.log(`해외 검색 이름 다시 찾기: ${it.no}. ${it.nameKo} → ${f.status}${f.error ? `(${f.error})` : ""}`);
    if (!opts.dryRun) {
      const { error } = await opts.db.from(CUSTOM_ITEMS_TABLE).update(namesToColumns(f)).eq("item_no", it.no);
      if (error) {
        opts.log(`  저장 실패: ${error.message}`);
        continue;
      }
    }
    it.overseasNames = toCustomNames(f, it.overseasNames?.searchedAt ?? null);
    if (f.status !== "조회 실패") out.changedNos.push(it.no); // 70단계: 이름이 바뀐 품목(부르는 쪽이 화학 전반 줄을 다시 맞춘다)
  }
  return out;
}

/** 이 품목들의 이름으로 해외 검색을 처음 마쳤다고 적는다(이미 적힌 품목은 그대로). */
export async function markNamesSearched(db: SupabaseClient, itemNos: number[], at: string): Promise<void> {
  if (itemNos.length === 0) return;
  const { error } = await db.from(CUSTOM_ITEMS_TABLE).update({ names_searched_at: at }).in("item_no", itemNos).is("names_searched_at", null);
  if (error) throw new Error(`해외 검색 이름 첫 검색 표시 실패: ${error.message}`);
}
