// 화학 전반 다시 맞추기 기록과 되돌리기 규칙(2026-12-11, 110단계 3번). DB 를 부르지 않는 순수 함수라 바로 시험한다.
// - 품목을 더하며 화학 전반 줄을 새 품목으로 채울 때(broad-rematch.ts applyBroadRematch), 고친 줄(표·id)과 그 줄의 원래 matched_terms 를
//   기록표(regulation_item_setting_log)에 "화학 전반 맞추기" 한 줄로 남긴다(before_value 에 JSON).
// - 그 품목을 빼면(broad-rematch.ts undoBroadRematch) 이 기록을 읽어, 지금 item_nos 에 그 품목 번호가 있는 줄만 번호를 뺀다.
//   번호를 빼서 item_nos 가 비면 원래 matched_terms 로 되돌린다(다시 화학 전반 줄). 다른 품목 번호가 남으면 matched_terms 는 그대로 둔다.
// - 이 기록이 생기기 전(110단계 전)에 다시 맞춘 줄은 기록이 없어 되돌리지 않는다.

export const REMATCH_ACTION = "화학 전반 맞추기" as const;

/** 다시 맞추기가 고치는 표(이 밖의 표 이름이 기록에 있으면 무시한다) */
export const REMATCH_TABLES = ["regulation_overseas_docs", "regulation_overseas_cases", "regulation_gazette_notices"] as const;

export type RematchRecordRow = { table: string; id: number; before: string[] };

/** 기록표 before_value 에 넣을 글자 */
export function encodeRematchRecord(rows: RematchRecordRow[]): string {
  return JSON.stringify(rows.map((r) => ({ t: r.table, id: r.id, m: r.before })));
}

/** 기록표 before_value 읽기. 모양이 틀린 줄·모르는 표는 버린다 */
export function decodeRematchRecord(text: string | null | undefined): RematchRecordRow[] {
  if (!text) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const out: RematchRecordRow[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const { t, id, m } = r as { t?: unknown; id?: unknown; m?: unknown };
    if (typeof t !== "string" || !(REMATCH_TABLES as readonly string[]).includes(t)) continue;
    if (!Number.isInteger(id)) continue;
    out.push({ table: t, id: id as number, before: Array.isArray(m) ? m.filter((x): x is string => typeof x === "string") : [] });
  }
  return out;
}

export type RematchCurrentRow = { itemNos: number[]; matchedTerms: string[] };

/** 품목을 뺄 때 한 줄을 어떻게 바꿀지. 바꿀 것이 없으면 null(줄이 없거나 그 품목 번호가 이미 없음) */
export function undoRematchUpdate(
  itemNo: number,
  rec: RematchRecordRow,
  cur: RematchCurrentRow | null,
): { item_nos: number[]; matched_terms: string[] } | null {
  if (!cur || !cur.itemNos.includes(itemNo)) return null;
  const rest = cur.itemNos.filter((n) => n !== itemNo);
  return rest.length > 0 ? { item_nos: rest, matched_terms: cur.matchedTerms } : { item_nos: [], matched_terms: rec.before };
}

/** 여러 기록 줄을 하나로: 같은 줄(표·id)은 가장 이른 기록의 원래 matched_terms 를 쓴다(records 는 오래된 것부터) */
export function mergeRematchRecords(records: RematchRecordRow[][]): RematchRecordRow[] {
  const seen = new Map<string, RematchRecordRow>();
  for (const rows of records) for (const r of rows) if (!seen.has(`${r.table}:${r.id}`)) seen.set(`${r.table}:${r.id}`, r);
  return [...seen.values()];
}
