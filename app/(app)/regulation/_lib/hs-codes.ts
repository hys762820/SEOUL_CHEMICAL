// 우리 품목의 앞 6자리 아래 HS 10자리 목록(2026-12-09 76단계부터 DB 지금 판에서 읽음).
// - loadHsList(db, items): DB regulation_hs_codes 의 지금 판(regulation_hs_list_versions is_current)에서 품목들의 앞 6자리 아래 번호만.
// - 비상용: db 가 없거나(샘플 실행) 지금 판이 없거나 조회가 실패하면 저장소 hs-codes.json(update-hs-list.mjs 로 만든 것)을 그대로 쓴다.
//   운영 DB 에 처음 넣기(seed-hs-list.mjs)보다 배포가 먼저 될 수 있어서다. 비상용을 쓰면 서버 기록에만 한 줄 남기고 화면에는 표시하지 않는다.
// - 적용종료일로 거르지 않는다(지금 판에 든 줄이 곧 쓸 목록).

import type { SupabaseClient } from "@supabase/supabase-js";
import hsList from "./hs-codes.json" with { type: "json" };

export type HsCodeRow = { code: string; nameKo: string; hs6: string };

export type HsList = {
  source: string; // 원본 파일 이름
  sourceModified: string | null; // 원본 파일의 포털 수정일 YYYY-MM-DD
  savedAt: string;
  rows: HsCodeRow[];
  fromDb?: boolean; // DB 지금 판에서 읽었는지(false/없음 = 비상용 JSON)
};

/** 비상용(DB 지금 판이 없을 때): 저장소 hs-codes.json */
export const HS_LIST_JSON: HsList = hsList as HsList;

let warned = false;
/** 비상용 JSON 을 쓴다는 서버 기록(프로세스마다 한 번) */
export function warnHsFallback(why: string): void {
  if (warned) return;
  warned = true;
  console.warn(`[규제] HS 목록: DB 지금 판을 쓰지 못해 저장소 JSON 을 씁니다(${why})`);
}

/** 품목들의 앞 6자리(기본 6자리 + 후보 10자리 앞 6자리) */
export function itemHs6(items: readonly { hs6: string; hsk10: readonly { code: string }[] }[]): string[] {
  return [...new Set(items.flatMap((it) => [it.hs6, ...it.hsk10.map((h) => h.code.slice(0, 6))]).filter((h) => /^\d{6}$/.test(h)))].sort();
}

/** 우리 품목의 앞 6자리 아래 10자리 목록(DB 지금 판, 안 되면 비상용 JSON) */
export async function loadHsList(
  db: SupabaseClient | null,
  items: readonly { hs6: string; hsk10: readonly { code: string }[] }[],
): Promise<HsList> {
  if (!db) return HS_LIST_JSON;
  try {
    const { data: v, error: ve } = await db
      .from("regulation_hs_list_versions")
      .select("id, source_file, source_modified, uploaded_at")
      .eq("kind", "hs_codes")
      .eq("is_current", true)
      .maybeSingle();
    if (ve) throw new Error(ve.message);
    if (!v) throw new Error("지금 판 없음");
    const hs6 = itemHs6(items);
    const rows: HsCodeRow[] = [];
    // 앞 6자리마다 like(번호가 많지 않아 한 번에 묻는다)
    if (hs6.length) {
      const { data, error } = await db
        .from("regulation_hs_codes")
        .select("hs10, name_ko")
        .eq("version_id", v.id)
        .or(hs6.map((h) => `hs10.like.${h}*`).join(","))
        .order("hs10")
        .limit(5000);
      if (error) throw new Error(error.message);
      for (const r of data ?? []) rows.push({ code: String(r.hs10), nameKo: String(r.name_ko ?? ""), hs6: String(r.hs10).slice(0, 6) });
    }
    return {
      source: String(v.source_file),
      sourceModified: v.source_modified ? String(v.source_modified).slice(0, 10) : null,
      savedAt: String(v.uploaded_at),
      rows,
      fromDb: true,
    };
  } catch (e) {
    warnHsFallback(e instanceof Error ? e.message : String(e));
    return HS_LIST_JSON;
  }
}

/** 코드 → 행. 시험할 때는 list를 바꿔 넘긴다. */
export function hsIndex(list: HsList): Map<string, HsCodeRow> {
  return new Map(list.rows.map((r) => [r.code, r]));
}

/** 같은 앞 6자리 아래 코드 목록(코드 순). */
export function codesUnder(hs6: string, list: HsList): HsCodeRow[] {
  return list.rows.filter((r) => r.hs6 === hs6);
}

/** 수정일 a가 b보다 새로우면 true (YYYY-MM-DD 비교). b가 없으면 false. */
export function isNewer(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a > b);
}
