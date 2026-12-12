// EU 수입 조치(참고, 2026-12-05 44단계): Access2Markets 로 품목 HS6 × 원산지(CN·IN·VN)의 일반 관세가 아닌 조치를 모으고
// regulation_overseas_measures 와 비교·저장한다. 해외 확인(overseas-check.ts)이 eu-a2m 사이트에서 부른다.
// - 매일: 갱신 시각(lastupdate) 1번 → 지난 성공 실행의 값과 같고 품목 HS6 목록도 같으면 끝(조치 조회 없음).
//   다르면 HS6 × 원산지 모두(28 × 3 = 84번) + 아직 확인 안 된 CELEX 를 EU 출판국 CELLAR 에 1번.
//   지난 값은 실행 기록(collection_runs regulation-overseas-eu-a2m 의 note "A2M 갱신 <값>", "HS목록 <값>")에서 읽는다.
// - 비교: 같은 줄 = HS6 + 원산지 + 조치 번호 + 근거 규정 + 세분 품목 설명. 생김(신설)·끝남(종료)·세율·회사별 세율·시작일·끝일 바뀜(변경).
//   처음(표에 줄이 하나도 없을 때)은 기준 저장만. 그 뒤 바뀐 것은 regulation_overseas_docs 에 한 줄(source eu-a2m, 문서 종류 "EU 수입 조치 신설/종료/변경")
//   → 해외 규제 목록·"새 해외 문서" 카드. 조회가 실패한 HS6 × 원산지의 줄은 끝남으로 보지 않는다.
// - 원문 링크: 근거 규정 번호를 CELEX 로 바꾸고(regulationCelex), CELLAR 에 그 번호가 있다고 확인된 것(celex_ok)만 EUR-Lex 링크.

import { FOUND_DATE } from "./overseas-dates";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, SiteStopError, type EuMeasure, type OverseasSiteAdapter, type PoliteClient } from "../_adapters/overseas";
import { EU_A2M_ORIGINS, ORIGIN_KO, eurLexCelexUrl, measureKo, regulationCelex, shortRate } from "./eu-measures-view";
import type { ListItem } from "./item-list";

export const MEASURES_TABLE = "regulation_overseas_measures";
export const EU_A2M_RUN_SOURCE = "regulation-overseas-eu-a2m";
/** 바뀐 조치 문서 줄의 문서 종류(doc_type) */
export const MEASURE_DOC_KIND = { 신설: "EU 수입 조치 신설", 종료: "EU 수입 조치 종료", 변경: "EU 수입 조치 변경" } as const;

/** knownCelex: CELLAR 에서 확인된 CELEX. pendingCelex: 켜진 줄 중 아직 확인 못 한 CELEX(갱신이 없는 날에도 다시 확인한다) */
export type MeasureState = { lastUpdate: string | null; hsKey: string | null; knownCelex: Set<string>; pendingCelex: string[] };

export type MeasureCollect = {
  lastUpdate: string;
  hsKey: string;
  skipped: boolean; // 갱신 시각·HS6 목록이 지난번과 같아 조치를 묻지 않음
  asked: number; // 물은 HS6 × 원산지 수
  failedCombos: string[]; // 실패한 "HS6 원산지"
  measures: EuMeasure[];
  celexOk: Set<string>; // 이번에 CELLAR 에서 확인된 CELEX(있음)
  celexMissing: string[]; // CELLAR 에 없는 번호(404). 표에는 확인 안 됨으로 남아 다음 날 다시 본다
  celexError: string | null; // 확인 못 함(5xx·시간 초과·막힘) "번호: 이유"들. 다음 날 다시 본다
};

export type MeasurePlanRow = EuMeasure & { celex: string; celexOk: boolean; itemNos: number[]; change: "신설" | "종료" | "변경" | "기준" | null; before?: string };
export type MeasurePlan = {
  firstRun: boolean;
  baseline: number; // 처음 저장 줄 수
  added: number;
  ended: number;
  changed: number;
  same: number;
  rows: MeasurePlanRow[]; // 이번에 본 줄(종료 줄 포함)
};

/** HS6 목록 열쇠(짧은 해시). 품목이 늘거나 HS 가 바뀌면 갱신 시각이 같아도 다시 묻는다 */
export function hsKeyOf(hs6s: string[]): string {
  let h = 5381;
  for (const ch of [...new Set(hs6s)].sort().join(",")) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

export function itemHs6s(items: ListItem[]): string[] {
  return [...new Set(items.map((i) => i.hs6).filter((h) => /^\d{6}$/.test(h)))].sort();
}

/** 지난 성공 실행 기록의 갱신 시각·HS 목록, 그리고 표에서 이미 확인된 CELEX */
export async function loadMeasureState(db: SupabaseClient): Promise<MeasureState> {
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", EU_A2M_RUN_SOURCE)
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`EU 수입 조치 실행 기록 읽기 실패: ${error.message}`);
  const note = String(data?.[0]?.note ?? "");
  const { data: rows, error: e2 } = await db.from(MEASURES_TABLE).select("celex, celex_ok, is_active").eq("source", "eu-a2m");
  if (e2) throw new Error(`EU 수입 조치 표 읽기 실패: ${e2.message}`);
  const all = rows ?? [];
  const knownCelex = new Set(all.filter((r) => r.celex_ok).map((r) => String(r.celex)).filter(Boolean));
  return {
    // note 는 ", " 로 이어 쓰므로 쉼표 앞까지만 읽는다(2026-12-05: \S+ 가 쉼표까지 읽어 매일 전부 묻던 것 고침)
    lastUpdate: note.match(/A2M 갱신 ([^,\s]+)/)?.[1] ?? null,
    hsKey: note.match(/HS목록 ([^,\s]+)/)?.[1] ?? null,
    knownCelex,
    pendingCelex: [...new Set(all.filter((r) => r.is_active && !r.celex_ok && r.celex).map((r) => String(r.celex)))].filter((c) => !knownCelex.has(c)),
  };
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 200);

/**
 * CELEX 확인(CELLAR 자원 주소 HEAD, 어댑터 checkCelex). 결과를 out 에 적는다.
 * 확인 실패·막힘(403·429)은 조회 실패로 세지 않는다(원문 링크만 늦게 붙고, 다음 날 다시 본다).
 */
async function runCelexCheck(adapter: OverseasSiteAdapter, client: PoliteClient, list: string[], out: MeasureCollect): Promise<void> {
  if (!list.length || !adapter.checkCelex) return;
  // 링크 검증 때문에 이미 수집한 조치 비교를 버리지 않는다.
  if ((client.remaining() ?? Infinity) < 10_000 + list.length * 1100) {
    out.celexError = "남은 시간 부족, 다음 실행에서 링크 확인";
    return;
  }
  try {
    const r = await adapter.checkCelex(client, list);
    out.celexOk = r.found;
    out.celexMissing = r.missing;
    out.celexError = r.unknown.length ? r.unknown.join(", ").slice(0, 300) : null;
  } catch (e) {
    out.celexError = errText(e);
  }
}

/** 조회(DB 없음). SiteStopError 는 그대로 던진다(이 사이트 멈춤). */
export async function collectEuMeasures(
  adapter: OverseasSiteAdapter,
  client: PoliteClient,
  items: ListItem[],
  state: MeasureState | null,
  force = false,
): Promise<MeasureCollect> {
  if (!adapter.measuresLastUpdate || !adapter.fetchMeasures) throw new Error("EU 수입 조치 어댑터가 아닙니다");
  const hs6s = itemHs6s(items);
  const hsKey = hsKeyOf(hs6s);
  const lastUpdate = await adapter.measuresLastUpdate(client);
  const out: MeasureCollect = { lastUpdate, hsKey, skipped: false, asked: 0, failedCombos: [], measures: [], celexOk: new Set(), celexMissing: [], celexError: null };
  if (!force && state && state.lastUpdate === lastUpdate && state.hsKey === hsKey) {
    out.skipped = true;
    // 갱신이 없어도 아직 확인 안 된 CELEX(없음·확인 못 함)는 다시 확인한다(번호마다 요청 1번)
    await runCelexCheck(adapter, client, state.pendingCelex, out);
    return out;
  }
  for (const hs6 of hs6s) {
    for (const origin of EU_A2M_ORIGINS) {
      if ((client.remaining() ?? Infinity) < 10_000) {
        out.failedCombos.push(`${hs6} ${origin}: 시간 부족으로 미조회`);
        continue;
      }
      out.asked += 1;
      try {
        out.measures.push(...(await adapter.fetchMeasures(client, hs6, origin)));
      } catch (e) {
        if (e instanceof SiteStopError) throw e;
        out.failedCombos.push(`${hs6} ${origin}: ${errText(e)}`);
      }
    }
  }
  const todo = [...new Set(out.measures.map((m) => regulationCelex(m.regulationId)).filter((c) => c && !state?.knownCelex.has(c)))];
  await runCelexCheck(adapter, client, todo, out); // 실패해도 링크만 못 붙인다(조치 비교는 한다)
  return out;
}

const keyOf = (m: Pick<EuMeasure, "hs6" | "origin" | "measureType" | "regulationId" | "goodsDesc">) =>
  [m.hs6, m.origin, m.measureType, m.regulationId, m.goodsDesc].join("|");

type DbRow = {
  id: number;
  hs6: string;
  origin: string;
  measure_type: string;
  measure_name: string;
  measure_origin: string;
  goods_desc: string;
  regulation_id: string;
  celex: string;
  celex_ok: boolean;
  rate: string;
  company_rates: string;
  company_count: number;
  start_on: string | null;
  end_on: string | null;
  is_active: boolean;
};

const short = (m: { measureName: string; rate: string; companyRates: string }) =>
  `${measureKo(m.measureName)}${m.rate ? ` ${shortRate(m.rate)}` : ""}${m.companyRates ? ` (회사별 ${shortRate(m.companyRates)})` : ""}`;

/** 화면·문서에 쓰는 바뀐 값 글자 */
function valueText(r: { rate: string; company_rates: string; start_on: string | null; end_on: string | null }): string {
  return `세율 ${r.rate || "-"}${r.company_rates ? `, 회사별 ${r.company_rates}` : ""}, ${r.start_on ?? ""}~${r.end_on ?? ""}`;
}

/**
 * 비교하고(dry-run 이 아니면) 저장한다. 바뀐 조치는 해외 문서 줄로(처음 실행 제외).
 * 돌려주는 문서 줄은 regulation_overseas_docs 에 넣을 모양(실행 출력·"새 문서" 수에 쓴다).
 */
export async function compareEuMeasures(
  db: SupabaseClient,
  collect: MeasureCollect,
  items: ListItem[],
  opts: { dryRun: boolean; seenAt: string; today: string; partial?: boolean },
): Promise<{ plan: MeasurePlan; docs: Record<string, unknown>[] }> {
  const { data, error } = await db
    .from(MEASURES_TABLE)
    .select("id, hs6, origin, measure_type, measure_name, measure_origin, goods_desc, regulation_id, celex, celex_ok, rate, company_rates, company_count, start_on, end_on, is_active")
    .eq("source", "eu-a2m");
  // dry-run 에서 표가 아직 없으면(적용 전) 빈 표로 본다(= 처음 기준 저장 모양)
  if (error && !opts.dryRun) throw new Error(`EU 수입 조치 표 읽기 실패: ${error.message}`);
  const existing = (error ? [] : (data ?? [])) as DbRow[];
  const firstRun = existing.length === 0;
  // 첫 기준이 일부만 저장되면 다음 실행에서 나머지를 신설로 잘못 알린다.
  if (firstRun && collect.failedCombos.length) throw new Error("EU 최초 기준 수집 미완료, 다음 실행에서 다시 확인");
  const byKey = new Map(existing.map((r) => [keyOf({ hs6: r.hs6, origin: r.origin, measureType: r.measure_type, regulationId: r.regulation_id, goodsDesc: r.goods_desc }), r]));
  const itemsOf = (hs6: string) => items.filter((i) => i.hs6 === hs6).map((i) => i.no).sort((a, b) => a - b);
  const failed = new Set(collect.failedCombos.map((f) => f.split(":")[0]));
  const plan: MeasurePlan = { firstRun, baseline: 0, added: 0, ended: 0, changed: 0, same: 0, rows: [] };
  const docs: Record<string, unknown>[] = [];
  const inserts: Record<string, unknown>[] = [];
  const updates: { id: number; cols: Record<string, unknown> }[] = [];
  const freshKeys = new Set<string>();

  const doc = (kind: keyof typeof MEASURE_DOC_KIND, m: MeasurePlanRow, title: string, publishedOn: string) => {
    docs.push({
      source: "eu-a2m",
      country: "EU",
      doc_key: `${keyOf(m)}@${kind}@${opts.today}`,
      title,
      doc_type: MEASURE_DOC_KIND[kind],
      issuer: "European Commission",
      published_on: publishedOn,
      date_basis: kind === "변경" || publishedOn === opts.today ? FOUND_DATE : kind === "신설" ? "조치 시작일" : "조치 종료일",
      effective_on: kind === "신설" ? m.startOn : null,
      url: m.celexOk ? eurLexCelexUrl(m.celex) : SITE_BY_SOURCE["eu-a2m"].home,
      item_nos: m.itemNos,
      matched_terms: [`HS ${m.hs6}`],
      first_seen_at: opts.seenAt,
      last_seen_at: opts.seenAt,
    });
  };
  const where = (m: EuMeasure) => `${ORIGIN_KO[m.origin] ?? m.origin}산, HS ${m.hs6}`;

  for (const m of collect.measures) {
    const k = keyOf(m);
    if (freshKeys.has(k)) continue; // 같은 응답에 같은 줄이 두 번 오면 처음 것
    freshKeys.add(k);
    const old = byKey.get(k);
    const celex = regulationCelex(m.regulationId);
    const celexOk = Boolean(celex) && (collect.celexOk.has(celex) || Boolean(old?.celex_ok && old.celex === celex));
    const row: MeasurePlanRow = { ...m, celex, celexOk, itemNos: itemsOf(m.hs6), change: null };
    const cols = {
      measure_name: m.measureName,
      measure_origin: m.measureOrigin,
      celex,
      celex_ok: celexOk,
      rate: m.rate,
      company_rates: m.companyRates,
      company_count: m.companyCount,
      start_on: m.startOn,
      end_on: m.endOn,
      last_seen_at: opts.seenAt,
      is_active: true,
    };
    if (!old) {
      inserts.push({ ...cols, source: "eu-a2m", hs6: m.hs6, origin: m.origin, measure_type: m.measureType, regulation_id: m.regulationId, goods_desc: m.goodsDesc, first_seen_at: opts.seenAt });
      if (firstRun) {
        row.change = "기준";
        plan.baseline += 1;
      } else {
        row.change = "신설";
        plan.added += 1;
        doc("신설", row, `EU 수입 조치 신설: ${short(m)} (${where(m)})`, m.startOn ?? opts.today);
      }
    } else if (!old.is_active) {
      updates.push({ id: old.id, cols });
      row.change = "신설";
      plan.added += 1;
      doc("신설", row, `EU 수입 조치 신설: ${short(m)} (${where(m)})`, m.startOn ?? opts.today);
    } else {
      const before = valueText(old);
      const after = valueText({ rate: m.rate, company_rates: m.companyRates, start_on: m.startOn, end_on: m.endOn });
      updates.push({ id: old.id, cols });
      if (before !== after) {
        row.change = "변경";
        row.before = before;
        plan.changed += 1;
        doc("변경", row, `EU 수입 조치 변경: ${short(m)} (${where(m)}) — 전: ${before} → 지금: ${after}`, opts.today);
      } else plan.same += 1;
    }
    plan.rows.push(row);
  }
  // 이번에 없는 켜진 줄 = 끝남(그 HS6 × 원산지 조회가 실패했으면 건너뜀). 품목을 줄인 시험 실행(partial)에서는 끝남을 보지 않는다
  for (const old of opts.partial ? [] : existing) {
    const k = keyOf({ hs6: old.hs6, origin: old.origin, measureType: old.measure_type, regulationId: old.regulation_id, goodsDesc: old.goods_desc });
    if (!old.is_active || freshKeys.has(k) || failed.has(`${old.hs6} ${old.origin}`)) continue;
    updates.push({ id: old.id, cols: { is_active: false } });
    const m: MeasurePlanRow = {
      hs6: old.hs6,
      origin: old.origin,
      measureType: old.measure_type,
      measureName: old.measure_name,
      measureOrigin: old.measure_origin,
      goodsDesc: old.goods_desc,
      regulationId: old.regulation_id,
      rate: old.rate,
      companyRates: old.company_rates,
      companyCount: old.company_count,
      startOn: old.start_on,
      endOn: old.end_on,
      celex: old.celex,
      celexOk: old.celex_ok,
      itemNos: itemsOf(old.hs6),
      change: "종료",
    };
    plan.ended += 1;
    plan.rows.push(m);
    doc("종료", m, `EU 수입 조치 종료: ${short(m)} (${where(m)})`, old.end_on ?? opts.today);
  }

  if (opts.dryRun) return { plan, docs };
  if (inserts.length) {
    const { error: e1 } = await db.from(MEASURES_TABLE).insert(inserts);
    if (e1) throw new Error(`EU 수입 조치 저장 실패: ${e1.message}`);
  }
  for (const u of updates) {
    const { error: e2 } = await db.from(MEASURES_TABLE).update(u.cols).eq("id", u.id);
    if (e2) throw new Error(`EU 수입 조치 고침 실패: ${e2.message}`);
  }
  if (docs.length) {
    const { error: e3 } = await db.from("regulation_overseas_docs").upsert(docs, { onConflict: "source,doc_key", ignoreDuplicates: true });
    if (e3) throw new Error(`EU 수입 조치 변경 줄 저장 실패: ${e3.message}`);
  }
  return { plan, docs };
}

/** 갱신이 없던 날: 이번에 확인된 CELEX 만 표에 적는다(원문 링크가 생긴다) */
export async function saveCelexOnly(db: SupabaseClient, collect: MeasureCollect, dryRun: boolean): Promise<number> {
  const list = [...collect.celexOk];
  if (dryRun || list.length === 0) return list.length;
  const { error } = await db.from(MEASURES_TABLE).update({ celex_ok: true }).eq("source", "eu-a2m").in("celex", list);
  if (error) throw new Error(`EU 수입 조치 CELEX 확인 저장 실패: ${error.message}`);
  return list.length;
}

/** 실행 기록 note 에 넣는 부분. "A2M 갱신 …", "HS목록 …" 은 다음 실행이 읽는다(지우지 말 것) */
export function measureNote(c: MeasureCollect | null, p: MeasurePlan | null): string {
  if (!c) return "";
  const parts = [`A2M 갱신 ${c.lastUpdate}`, `HS목록 ${c.hsKey}`];
  if (c.skipped) parts.push("갱신 없음(조치 묻지 않음)");
  else parts.push(`HS6×원산지 ${c.asked}개(실패 ${c.failedCombos.length})`, `조치 ${c.measures.length}줄`);
  // CELEX: 있음 N · 없음 N · 확인 못 함(이유). 없음·확인 못 함은 다음 날 다시 본다
  if (c.celexOk.size) parts.push(`CELEX 있음 ${c.celexOk.size}개`);
  if (c.celexMissing.length) parts.push(`CELEX 없음 ${c.celexMissing.join(" ")}`);
  if (c.celexError) parts.push(`CELEX 확인 못 함: ${c.celexError}`);
  if (p) parts.push(p.firstRun ? `기준 저장 ${p.baseline}` : `신설 ${p.added} · 종료 ${p.ended} · 변경 ${p.changed} · 그대로 ${p.same}`);
  return parts.join(", ");
}
