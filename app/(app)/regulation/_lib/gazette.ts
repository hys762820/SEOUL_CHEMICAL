// 전자관보 공고 고르기·저장(2026-12-05, 37단계). 서버에서만 쓴다.
//
// 남기는 것은 두 가지만(담당자 결정):
//   가. 제목에 "덤핑" 또는 "무역위원회"가 있고 우리 품목 이름(기본 28종 + 추가 품목 + 고시에서 확인한 이름, 예 "수산화나트륨")이 정확히 든 공고
//       (편집구분 "공고"만, 입법·행정예고 뺌: 부과 규칙·고시와 예고는 덤핑방지관세 표·예고 표로 이미 받는다)
//       → 변경 내역 "법령" 줄(field GAZETTE_AD_FIELD) + 메일 "■ 법령 변경"
//   나. 감시 법령(LAW_WATCH) 이름이 든 "정정" 공고(관보 정정 표시 또는 제목에 "정정") → 변경 내역 "법령" 줄(field GAZETTE_CORRECTION_FIELD)만
// 빼는 것: 처분 공고(제목에 과태료·위반·처분), 법령 이름 뒤에 바로 "제N조"가 오는 다른 규정(예 「관세법 제69조에 따른 …」).
//   법령 공포·입법예고는 국가법령정보·국민참여입법센터로 이미 받으므로 정정이 아니면 넣지 않는다.
// 품목 이름 맞추기는 KOTRA 와 같은 규칙(kotra-match.ts kotraNameHit: 두 글자 이름은 앞뒤에 한글이 붙으면 아님, 세 글자 이상은 앞에 한글이 붙으면 아님, 영문 약자는 단어 단위).
// 매일: 마지막 성공한 날(최대 14일 전, 83단계) ~ 오늘 발행분(하루 약 65건, 1000건까지 한 번에). 올해 이력: 제목 검색 "덤핑"·"무역위원회"·"정정"(load-history.mjs --add-gazette).
// 83단계: 같은 목록에서 입법·행정예고도 고른다(gazette-notices.ts, 추가 요청 없음).
// 처음 본 날: 매일 = 찾은 시각, 올해 이력 = 발행일 09:00(서울). 변경 내역 줄도 같은 날로 넣는다.

import { withChangeItems } from "./change-items";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { GazetteAdapter, GazetteItem } from "../_adapters/gazette";
import type { ListItem } from "./item-list";
import { kotraItemNames, kotraNameHit, type KotraName } from "./kotra-match";
import { LAW_WATCH } from "./law-watch";
import type { Change } from "./regulation-check";
import { GAZETTE_AD_FIELD, GAZETTE_CORRECTION_FIELD, GAZETTE_RUN_SOURCE, GAZETTE_SUPPLY_FIELD, GAZETTE_SUPPLY_TITLE, GAZETTE_TABLE, gazetteLawName, type GazetteNoticeView } from "./gazette-view";
import { BROAD_LABEL, GAZETTE_BROAD_FIELD, broadJudgeKo } from "./chem-broad";

const PROCESS_WORDS = /과태료|위반|처분/;

export type GazetteDecision =
  | { keep: "ad"; itemNos: number[]; terms: string[] }
  | { keep: "broad"; terms: string[] } // 58단계: 우리 품목이 아닌 화학 원료 무역위원회·덤핑 공고(화학 전반)
  | { keep: "correction"; lawName: string; terms: string[] }
  | { keep: "supply"; itemNos: number[]; terms: string[] } // 84단계: 매점매석·긴급수급조정·석유화학제품 원료등 공고(품목 이름이 없어도)
  | { keep: null; why: string };

export function decideGazette(g: Pick<GazetteItem, "title" | "isCorrection" | "editKind">, names: KotraName[]): GazetteDecision {
  if (PROCESS_WORDS.test(g.title)) return { keep: null, why: "처분 공고" };
  // 84단계: 매점매석·긴급수급조정·석유화학제품 원료등 공고(석유화학 규정 제2조 2·3호 "공동 공고" 물품 등). 입법·행정예고는 83단계 예고로 받는다.
  // 편집구분 "고시"(고시 자체)는 법령 감시·키워드 감시(supply-watch.ts)가 "개정"·"새 고시"로 잡으므로 빼서 두 번 남기지 않는다
  if (GAZETTE_SUPPLY_TITLE.test(g.title) && !/입법예고|행정예고/.test(g.title) && g.editKind !== "고시") {
    const hit = names.filter((n) => kotraNameHit(g.title, n.name));
    const words = ["매점매석", "긴급수급조정", "석유화학제품 원료등"].filter((w) => g.title.replace(/\s+/g, "").includes(w.replace(/\s+/g, "")));
    return { keep: "supply", itemNos: [...new Set(hit.map((h) => h.no))].sort((a, b) => a - b), terms: [...new Set(hit.map((h) => h.name)), ...words] };
  }
  // 가: 편집구분 "공고"(무역위원회 조사개시결정·공청회 등)만. 부과 규칙·고시(공포)와 입법·행정예고는 덤핑방지관세 표·예고 표로 이미 받는다
  if (/덤핑|무역위원회/.test(g.title) && g.editKind === "공고" && !/입법예고|행정예고/.test(g.title)) {
    const hit = names.filter((n) => kotraNameHit(g.title, n.name));
    if (hit.length) {
      const words = ["덤핑", "무역위원회"].filter((w) => g.title.includes(w));
      return { keep: "ad", itemNos: [...new Set(hit.map((h) => h.no))].sort((a, b) => a - b), terms: [...new Set(hit.map((h) => h.name)), ...words] };
    }
    // 화학 전반(58단계): 품목 이름은 없지만 화학 원료(초산에틸·PVC 수지 등) 공고. 강재·섬유·필름 같은 제품은 뺀다(chem-broad.ts)
    if (broadJudgeKo(g.title.replace(/^[^(]*\(/, "")).keep) return { keep: "broad", terms: [BROAD_LABEL, ...["덤핑", "무역위원회"].filter((w) => g.title.includes(w))] };
  }
  if (g.isCorrection || /정정/.test(g.title)) {
    const lawName = gazetteLawName(g.title);
    if (lawName) return { keep: "correction", lawName, terms: ["정정", lawName] };
  }
  return { keep: null, why: "걸린 것 없음" };
}

export type GazettePlanLine = { item: GazetteItem; decision: Exclude<GazetteDecision, { keep: null }>; isNew: boolean };
export type GazettePlan = { lines: GazettePlanLine[]; received: number; changes: Change[]; mailChanges: Change[] };

function changeOf(l: GazettePlanLine): Change {
  const g = l.item;
  const ad = l.decision.keep === "ad";
  const broad = l.decision.keep === "broad";
  const supply = l.decision.keep === "supply";
  // 111단계: 걸린 품목 전체를 적어 둔다(메일 알림 거르기, change-items.ts). 표에는 첫 품목만
  const allNos = ad || supply ? (l.decision as { itemNos: number[] }).itemNos : [];
  return withChangeItems({
    source: "law",
    change_type: "추가",
    item_no: l.decision.keep === "ad" || l.decision.keep === "supply" ? (l.decision.itemNos[0] ?? null) : null,
    name_ko: g.title, // 관보 제목 원문
    key: g.pdfUrl, // 원문 링크(관보 PDF 화면)
    field: ad ? GAZETTE_AD_FIELD : broad ? GAZETTE_BROAD_FIELD : supply ? GAZETTE_SUPPLY_FIELD : GAZETTE_CORRECTION_FIELD,
    before_value: null,
    after_value: `${g.institution} · ${g.editKind} · 발행 ${g.publishedOn}`,
    applies: ad || supply ? "확인 필요" : broad ? "해당 없음(다른 물질)" : (LAW_WATCH.find((w) => w.name === (l.decision as { lawName: string }).lawName)?.applies ?? "확인 필요"),
    revised_on: g.publishedOn,
    effective_on: null,
  } satisfies Change, allNos);
}

/** 받은 관보를 고르고 표와 비교한다(읽기만). 새로 고른 줄만 변경 내역·메일 대상 */
export async function planGazette(db: SupabaseClient, items: GazetteItem[], list: Pick<ListItem, "no" | "nameKo">[]): Promise<GazettePlan> {
  const names = kotraItemNames(list);
  const picked = new Map<string, GazettePlanLine>();
  for (const g of items) {
    const d = decideGazette(g, names);
    if (d.keep) picked.set(g.seqNo, { item: g, decision: d, isNew: true });
  }
  const keys = [...picked.keys()];
  if (keys.length) {
    const { data, error } = await db.from(GAZETTE_TABLE).select("seq_no").in("seq_no", keys);
    if (error) throw new Error(`관보 표 읽기 실패: ${error.message}`);
    for (const r of data ?? []) {
      const l = picked.get(String(r.seq_no));
      if (l) l.isNew = false;
    }
  }
  const lines = [...picked.values()].sort((a, b) => b.item.publishedOn.localeCompare(a.item.publishedOn));
  const changes = lines.filter((l) => l.isNew).map(changeOf);
  // 메일: 우리 품목 공고만(58단계: 화학 전반 공고는 DB 에만)
  return { lines, received: items.length, changes, mailChanges: changes.filter((c) => c.field === GAZETTE_AD_FIELD || c.field === GAZETTE_SUPPLY_FIELD) }; // 84단계: 매점매석·긴급수급조정 공고도 메일
}

/** 새 줄을 넣고(이미 있는 줄은 last_seen_at 만), 새 줄의 변경 내역을 넣는다. history = 처음 본 날·변경 내역 날을 발행일 09:00 으로 */
export async function applyGazette(db: SupabaseClient, plan: GazettePlan, now: Date, history = false): Promise<{ inserted: number; touched: number }> {
  const ts = now.toISOString();
  const seenOf = (d: string) => (history ? new Date(`${d}T09:00:00+09:00`).toISOString() : ts);
  const fresh = plan.lines.filter((l) => l.isNew);
  if (fresh.length) {
    const rows = fresh.map((l) => ({
      seq_no: l.item.seqNo,
      title: l.item.title,
      published_on: l.item.publishedOn,
      institution: l.item.institution,
      edit_kind: l.item.editKind,
      basis_law: l.item.basisLaw,
      is_correction: l.item.isCorrection,
      pdf_path: l.item.pdfUrl,
      item_nos: l.decision.keep === "ad" || l.decision.keep === "supply" ? l.decision.itemNos : [],
      matched_terms: l.decision.terms,
      first_seen_at: seenOf(l.item.publishedOn),
      last_seen_at: ts,
    }));
    const { error } = await db.from(GAZETTE_TABLE).insert(rows);
    if (error) throw new Error(`관보 표 저장 실패: ${error.message}`);
    const changeRows = plan.changes.map((c) => ({ ...c, detected_at: seenOf(c.revised_on ?? ts.slice(0, 10)) }));
    if (changeRows.length) {
      const { error: e2 } = await db.from("regulation_changes").insert(changeRows);
      if (e2) throw new Error(`regulation_changes 저장 실패: ${e2.message}`);
    }
  }
  const old = plan.lines.filter((l) => !l.isNew).map((l) => l.item.seqNo);
  if (old.length) {
    const { error } = await db.from(GAZETTE_TABLE).update({ last_seen_at: ts }).in("seq_no", old);
    if (error) throw new Error(`관보 표 고치기 실패: ${error.message}`);
  }
  return { inserted: fresh.length, touched: old.length };
}

/**
 * 매일 받을 범위의 최대 일수(83단계). 마지막으로 성공한 날부터 이만큼까지는 앞 날짜를 버리지 않고 1000건씩 쪽을 나눠(요청 사이 1.1초, 어댑터) 다 받는다.
 * 이보다 오래 쉬었으면 최근 60일 치만 받고, 빠진 기간을 실행 기록 note 에 남겨 화면이 "관보를 ○월 ○일부터 받지 못했습니다"를 띄운다.
 */
export const GAZETTE_DAILY_MAX_DAYS = 60;
/** 60일 치 관보(하루 약 65~100건)를 받을 수 있는 쪽 수(1000건씩) */
const GAZETTE_DAILY_MAX_PAGES = 10;
/** 실행 기록 note 의 빠진 기간 글자: "빠진 기간 2026-09-01~2026-10-10" */
export const GAZETTE_GAP_RE = /빠진 기간 (\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})/;

/**
 * 매일 받을 범위(83단계): 마지막으로 성공한 관보 확인(실행 기록 regulation-gazette)의 날(서울) ~ 오늘, 적어도 전날부터.
 * 기록이 없으면 전날(예전과 같음). 60일을 넘게 쉬었으면 최근 60일만 받고 missed = 받지 못한 기간.
 * 같은 관보·같은 예고는 관보 번호·공고번호로 걸러 두 번 넣지 않는다.
 */
export async function gazetteDailyRange(db: SupabaseClient, today: string): Promise<{ from: string; missed: { from: string; to: string } | null }> {
  const back = (n: number) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  const { data } = await db.from("collection_runs").select("started_at").eq("source", GAZETTE_RUN_SOURCE).eq("success", true).order("started_at", { ascending: false }).limit(1);
  const last = data?.[0]?.started_at ? new Date(Date.parse(String(data[0].started_at)) + 9 * 3600_000).toISOString().slice(0, 10) : null;
  if (!last) return { from: back(1), missed: null };
  const floor = back(GAZETTE_DAILY_MAX_DAYS);
  if (last < floor) return { from: floor, missed: { from: last, to: back(GAZETTE_DAILY_MAX_DAYS + 1) } };
  return { from: last > back(1) ? back(1) : last, missed: null }; // 적어도 전날부터(오늘 새벽 발행분이 늦게 오르는 일)
}

/** 매일: from ~ 오늘(서울) 발행분(1000건씩 쪽을 나눠, 보통 요청 1번) */
export async function fetchGazetteDaily(adapter: GazetteAdapter, today: string, from?: string): Promise<GazetteItem[]> {
  const y = from ?? new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const { items, total } = await adapter.list({ from: y, to: today }, GAZETTE_DAILY_MAX_PAGES);
  if (items.length < total) throw new Error("관보 페이지 누락. 다음 조회에서 재시도");
  return items;
}

/**
 * 화면 안내(83단계): 최근 14일 안의 관보 확인 기록 중 빠진 기간이 적힌 것이 있으면 그 시작일. 없으면 null.
 * (빠진 기간은 매일 확인이 다시 채우지 않으므로 그 뒤 2주 동안 알린다)
 */
export async function loadGazetteGap(db: SupabaseClient, now: Date = new Date()): Promise<string | null> {
  const since = new Date(now.getTime() - 14 * 86_400_000).toISOString();
  const { data, error } = await db.from("collection_runs").select("note").eq("source", GAZETTE_RUN_SOURCE).gte("started_at", since).like("note", "%빠진 기간%").order("started_at", { ascending: false }).limit(1);
  if (error || !data?.length) return null;
  return String(data[0].note ?? "").match(GAZETTE_GAP_RE)?.[1] ?? null;
}

/** 올해 이력: 제목 검색 "덤핑"·"무역위원회"·"정정"(since ~ today), 관보번호로 겹침 없앰 */
export async function fetchGazetteHistory(adapter: GazetteAdapter, since: string, today: string): Promise<GazetteItem[]> {
  const out = new Map<string, GazetteItem>();
  // 84단계: 매점매석·긴급수급조정·석유화학제품 원료등 공고도
  for (const search of ["덤핑", "무역위원회", "정정", "매점매석", "긴급수급조정", "석유화학제품"]) {
    for (const g of (await adapter.list({ from: since, to: today, search }, 10)).items) out.set(g.seqNo, g);
  }
  return [...out.values()];
}

/** 화면: 우리 품목에 걸린 무역위원회·덤핑 공고(가), 최신 순. 표가 없으면 빈 목록 */
export async function loadGazetteAdNotices(db: SupabaseClient): Promise<GazetteNoticeView[]> {
  const { data, error } = await db
    .from(GAZETTE_TABLE)
    .select("id, title, published_on, institution, pdf_path, item_nos")
    .neq("item_nos", "{}")
    .order("published_on", { ascending: false })
    .order("id", { ascending: false });
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return [];
    throw new Error(`관보 공고 읽기 실패: ${error.message}`);
  }
  // 84단계: 매점매석·긴급수급조정 공고는 덤핑 공고 줄(품목 상세)에 섞지 않는다
  return (data ?? []).filter((r) => !GAZETTE_SUPPLY_TITLE.test(String(r.title))).map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    publishedOn: String(r.published_on).slice(0, 10),
    institution: String(r.institution ?? ""),
    url: String(r.pdf_path),
    itemNos: ((r.item_nos ?? []) as number[]).map(Number),
  }));
}

/** 최근 14일 중 일일 조회에서 빠진 예고만 재확인. 관보 번호로 중복 제거한다. */
export async function recoverGazetteNotices(adapter: GazetteAdapter, today: string, from: string, daily: GazetteItem[]) {
  const shift = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
  const start = shift(today, -13);
  if (from <= start) return daily;
  const { items, total } = await adapter.list({ from: start, to: shift(from, -1), search: "예고" }, GAZETTE_DAILY_MAX_PAGES);
  if (items.length < total) throw new Error("관보 예고 소급 조회 일부 누락");
  return [...new Map([...items, ...daily].map(x => [x.seqNo, x])).values()];
}
