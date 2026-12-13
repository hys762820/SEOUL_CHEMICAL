// 영국 정부 안내(uk-govuk)의 최초 게시일 채우기(2026-12-12, 1.5단계에서 overseas-check.ts 안의 것을 옮겨 고침).
// - 왜 따로: 매일 수집은 사이트마다 시간 상한(60초)이 있고 비교·저장은 모든 사이트가 끝난 뒤(약 160초)라, 수집에 쓰던 손잡이로 물으면 늘 시간 초과였다.
//   이제 모든 사이트의 비교·저장이 끝난 뒤, 새 손잡이와 이 일만의 시간 상한으로 묻는다. 실패해도 수집·저장·알림에 영향이 없다.
// - 고르는 줄: 켜져 있고 enacted_on 이 빈 줄. 하루 MAX 개, 날마다 시작 자리를 옮겨 실패하는 문서가 앞을 막지 않게 한다(기억 표 없이 날짜로만 정함).
// - 쓰는 칸은 enacted_on 하나, 빈칸일 때만(.is null). 처음 본 날·제목·품목을 건드리지 않아 카드·"새 문서"·메일에 오르지 않는다.
// - 두 실행이 겹쳐도 뒤의 쓰기는 조건에 걸려 아무것도 바꾸지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, SiteStopError, PoliteClient, type OverseasSiteAdapter } from "../_adapters/overseas/common";

export const FIRST_PUBLISHED_SOURCE = "uk-govuk";
export const FIRST_PUBLISHED_RUN_SOURCE = "regulation-first-published";
/** 하루에 묻는 문서 수. 요청 사이 1초라 약 13초(2026-12-12 대상 17건 → 2일) */
export const FIRST_PUBLISHED_MAX = 10;
/** 이 일만의 시간 상한 */
export const FIRST_PUBLISHED_LIMIT_MS = 25_000;

export type MissingRow = { id: number; doc_key: string };

/** 날짜(서울 YYYY-MM-DD) → 오늘 물을 줄. 줄 수가 max 보다 많으면 날마다 max 칸씩 옮겨 모두 차례가 온다 */
export function pickMissing<T extends MissingRow>(rows: readonly T[], day: string, max = FIRST_PUBLISHED_MAX): T[] {
  const sorted = [...rows].sort((a, b) => a.id - b.id);
  if (sorted.length <= max) return sorted;
  const dayNo = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const from = (dayNo * max) % sorted.length;
  return [...sorted.slice(from), ...sorted.slice(0, from)].slice(0, max);
}

const validDay = (d: string | null, today: string): d is string => d != null && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d <= today;

export type FirstPublishedResult = { missing: number; asked: number; filled: number; noDate: number; failed: string[]; stopped: string | null };

/** table = 해외 문서 표 이름. dryRun 이면 묻기만 하고 쓰지 않는다 */
export async function fillFirstPublished(opts: {
  db: SupabaseClient;
  table: string;
  adapter: Pick<OverseasSiteAdapter, "fetchFirstPublished">;
  today: string;
  dryRun: boolean;
  client?: PoliteClient;
}): Promise<FirstPublishedResult> {
  const { db, table, adapter, today, dryRun } = opts;
  const out: FirstPublishedResult = { missing: 0, asked: 0, filled: 0, noDate: 0, failed: [], stopped: null };
  if (!adapter.fetchFirstPublished) return out;
  const { data, error } = await db.from(table).select("id, doc_key").eq("source", FIRST_PUBLISHED_SOURCE).eq("is_active", true).is("enacted_on", null).order("id").limit(1000);
  if (error) throw new Error(`최초 게시일 빈 줄 읽기 실패: ${error.message}`);
  const rows = (data ?? []) as MissingRow[];
  out.missing = rows.length;
  const client = opts.client ?? new PoliteClient(SITE_BY_SOURCE[FIRST_PUBLISHED_SOURCE], { timeLimitMs: FIRST_PUBLISHED_LIMIT_MS });
  for (const row of pickMissing(rows, today)) {
    try {
      out.asked += 1;
      const day = await adapter.fetchFirstPublished(client, { docKey: row.doc_key });
      if (!validDay(day, today)) {
        out.noDate += 1; // 공식 자료에 날짜가 없거나 이상함: 짐작해 넣지 않는다
        continue;
      }
      if (!dryRun) {
        const res = await db.from(table).update({ enacted_on: day }).eq("id", row.id).is("enacted_on", null);
        if (res.error) throw new Error(`저장 실패: ${res.error.message}`);
      }
      out.filled += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof SiteStopError) {
        out.stopped = msg; // 막힘·시간 상한: 오늘은 멈추고 내일 이어서
        break;
      }
      out.failed.push(`${row.doc_key}: ${msg}`); // 그 문서만 건너뛰고 다음 문서로
    }
  }
  return out;
}

export function firstPublishedNote(r: FirstPublishedResult): string {
  return `빈 줄 ${r.missing}건 · 물음 ${r.asked} · 채움 ${r.filled} · 날짜 없음 ${r.noDate} · 실패 ${r.failed.length}${r.stopped ? ` · 멈춤(${r.stopped})` : ""}`;
}
