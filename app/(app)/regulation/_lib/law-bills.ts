// 국회 법률안 진행 상황(2026-12-04, 30단계). 서버에서만 쓴다.
//
// 받기(국회 열린국회정보 "법률안 심사 및 처리(의안검색)" TVBPMBILL11): 감시 법률 11개 이름마다 1번(AGE=22, BILL_NAME 글자 포함). 하루 11번.
//   가결된 안 중 공포일을 아직 모르는 것만 "의안정보 통합 API" ALLBILL 로 정부 이송일·공포일(매일 많아야 3번, 올해 이력은 전부).
// 맞추기(matchBill): 의안명에서 「」·띄어쓰기를 지우고 감시 법률 이름(가장 긴 것부터)으로 시작하고 바로 뒤가 일부개정·전부개정·폐지·제정·개정·"(" 이면 걸림,
//   뒤가 "등"이거나 의안명 가운데에 "<법률>등N개법률"이 있으면 "확인 필요"(여러 법을 함께 고치는 안). 이름 속에만 든 다른 법률은 넣지 않는다.
// 단계(billStage): 본회의 심의결과 → 위원회 폐기·철회·대안반영폐기 → 법사위 처리·상정·회부 → 소관위 처리·상정·회부 → 접수. 값은 원문 그대로.
// 변경 내역·메일: 처음 저장은 기준만. 그 뒤 "본회의 가결"(원안가결·수정가결)로 바뀐 안만 regulation_changes(source 'law', field "국회 본회의 가결").
//   새 발의·위원회·법사위 단계는 표(화면)에만. 올해 이력은 2026 년 본회의 가결을 의결일 09:00 으로 넣는다(--add-bills).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssemblyAdapter, BillRow } from "../_adapters/assembly";
import { LAW_WATCH } from "./law-watch";
import type { Change } from "./regulation-check";

export const BILLS_TABLE = "regulation_law_bills";
export const BILL_RUN_SOURCE = "regulation-assembly";
export const BILL_AGE = 22;
/** 변경 내역 field(국회 본회의 가결 줄) */
export const BILL_PASSED_FIELD = "국회 본회의 가결";
/** 매일 ALLBILL(이송·공포일) 상한 */
export const DAILY_AFTER_LIMIT = 3;

/** 감시 법률 11개(시행령·시행규칙·고시 빼고) */
export const BILL_LAWS: readonly string[] = LAW_WATCH.filter((w) => w.kind === "law" && !/ 시행(령|규칙)$/.test(w.name)).map((w) => w.name);

const norm = (s: string) => s.replace(/[「」『』"'“”‘’\s·ㆍ]/g, "");
const LAW_KEYS = BILL_LAWS.map((n) => ({ n, k: norm(n) })).sort((a, b) => b.k.length - a.k.length);

export type BillMatch = { law: string; level: "걸림" | "확인 필요" };

export function matchBill(billName: string): BillMatch | null {
  const t = norm(billName);
  for (const { n, k } of LAW_KEYS) {
    if (t.startsWith(k)) {
      const rest = t.slice(k.length);
      if (/^등/.test(rest)) return { law: n, level: "확인 필요" };
      if (/^(일부개정|전부개정|폐지|제정|개정|\()/.test(rest)) return { law: n, level: "걸림" };
      return null; // 이름이 더 이어지는 다른 법률(가장 긴 이름에서만 판단)
    }
  }
  // 의안명 가운데의 "<법률> 등 N개 법률" — 여러 법을 함께 고치는 안
  for (const { n, k } of LAW_KEYS) if (new RegExp(`${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}등\\d+개법률`).test(t)) return { law: n, level: "확인 필요" };
  return null;
}

export type BillStatus = "계류 중" | "본회의 가결" | "대안반영폐기" | "폐기" | "철회" | "부결" | string;

export function billStage(r: BillRow): { stage: string; stageOn: string | null; status: BillStatus; result: string | null } {
  const on = (d: string) => d || null;
  if (r.procResult) return { stage: `본회의 ${r.procResult}`, stageOn: on(r.procDt), status: /가결/.test(r.procResult) ? "본회의 가결" : r.procResult, result: r.procResult };
  if (r.cmtProcResult && /폐기|철회|부결/.test(r.cmtProcResult)) return { stage: `위원회 ${r.cmtProcResult}`, stageOn: on(r.cmtProcDt), status: r.cmtProcResult, result: r.cmtProcResult };
  if (r.lawProcDt) return { stage: `법사위 처리${r.lawProcResult ? `(${r.lawProcResult})` : ""}`, stageOn: on(r.lawProcDt), status: "계류 중", result: null };
  if (r.lawPresentDt) return { stage: "법사위 상정", stageOn: on(r.lawPresentDt), status: "계류 중", result: null };
  if (r.lawSubmitDt) return { stage: "법사위 회부", stageOn: on(r.lawSubmitDt), status: "계류 중", result: null };
  if (r.cmtProcDt) return { stage: `위원회 처리${r.cmtProcResult ? `(${r.cmtProcResult})` : ""}`, stageOn: on(r.cmtProcDt), status: "계류 중", result: null };
  if (r.cmtPresentDt) return { stage: "위원회 상정", stageOn: on(r.cmtPresentDt), status: "계류 중", result: null };
  if (r.committeeDt) return { stage: "위원회 회부", stageOn: on(r.committeeDt), status: "계류 중", result: null };
  return { stage: "접수", stageOn: on(r.proposeDt), status: "계류 중", result: null };
}

export type FoundBill = BillRow & BillMatch & ReturnType<typeof billStage>;

/** 감시 법률 11개 이름마다 1번(쪽이 넘치면 더). 같은 의안은 하나로, 우리 법률에 맞는 것만 */
export async function fetchBills(adapter: AssemblyAdapter, age = BILL_AGE): Promise<{ found: FoundBill[]; received: number }> {
  const byId = new Map<string, BillRow>();
  for (const name of BILL_LAWS) for (const r of await adapter.listBillsByName(age, name)) byId.set(r.billId, r);
  const found: FoundBill[] = [];
  for (const r of byId.values()) {
    const m = matchBill(r.billName);
    if (m) found.push({ ...r, ...m, ...billStage(r) });
  }
  return { found, received: byId.size };
}

// ---- 계획 ----

type DbBill = {
  id: number;
  bill_id: string;
  stage: string;
  stage_on: string | null;
  status: string;
  committee: string;
  promulgated_on: string | null;
  transferred_on: string | null;
  stage_history: { stage: string; on: string | null; seen_at: string }[];
};

export type BillPlanLine = { bill: FoundBill; action: "새로" | "단계 바뀜" | "그대로"; id: number | null; prevStage: string | null; passedNow: boolean };

export type BillPlan = { firstRun: boolean; lines: BillPlanLine[]; changes: Change[]; afterTargets: FoundBill[] };

const lawApplies = (law: string) => LAW_WATCH.find((w) => w.name === law)?.applies ?? "확인 필요";

function passedChange(b: FoundBill, before: string | null): Change {
  return {
    source: "law",
    change_type: "값 변경",
    item_no: null,
    name_ko: b.law,
    key: b.billId,
    field: BILL_PASSED_FIELD,
    before_value: before,
    after_value: `${b.billName} | ${b.proposer} | ${b.stage} ${b.stageOn ?? ""}`.trim(),
    applies: lawApplies(b.law),
    revised_on: b.stageOn,
    effective_on: null,
  };
}

/**
 * historySince: 올해 이력(--add-bills). 표가 비어 있어도 그날 이후 본회의 가결 안은 변경 내역 줄을 만든다(처음 본 날 = 의결일 09:00, applyBills).
 * afterLimit: 공포일을 아직 모르는 가결 안 중 ALLBILL 로 물을 수(매일 3, 올해 이력은 전부).
 */
export async function planBills(
  db: SupabaseClient,
  found: FoundBill[],
  opts: { historySince?: string; afterLimit: number },
): Promise<BillPlan> {
  const existing = new Map<string, DbBill>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(BILLS_TABLE)
      .select("id, bill_id, stage, stage_on, status, committee, promulgated_on, transferred_on, stage_history")
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`법률안 표 읽기 실패: ${error.message}`);
    for (const r of (data ?? []) as DbBill[]) existing.set(r.bill_id, r);
    if (!data || data.length < 1000) break;
  }
  const firstRun = existing.size === 0;
  const plan: BillPlan = { firstRun, lines: [], changes: [], afterTargets: [] };
  // 74단계(2026-12-09): 표에 없던 법률안이 이미 가결돼 있으면, 가결일이 최근 7일 안일 때만 새 가결로 본다.
  // 감시 법령을 새로 더하면 그 법의 지난 가결안이 처음 보이는데, 그것을 오늘의 변경으로 잡지 않게(기준만 저장)
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const recentFrom = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
  for (const b of found) {
    const old = existing.get(b.billId);
    const changed = old && (old.stage !== b.stage || (old.stage_on ?? null) !== (b.stageOn ?? null) || old.committee !== b.committee);
    const passedNow =
      b.status === "본회의 가결" && (old ? old.status !== "본회의 가결" : Boolean(opts.historySince) || (b.stageOn ?? "") >= recentFrom);
    plan.lines.push({ bill: b, action: !old ? "새로" : changed ? "단계 바뀜" : "그대로", id: old?.id ?? null, prevStage: old ? `${old.stage} ${old.stage_on ?? ""}`.trim() : null, passedNow });
    if (opts.historySince) {
      if (b.status === "본회의 가결" && (b.stageOn ?? "") >= opts.historySince && passedNow) plan.changes.push(passedChange(b, null));
    } else if (!firstRun && passedNow) {
      plan.changes.push(passedChange(b, old ? `${old.stage} ${old.stage_on ?? ""}`.trim() : null));
    }
    if (b.status === "본회의 가결" && !old?.promulgated_on) plan.afterTargets.push(b);
  }
  plan.afterTargets.sort((a, b) => (a.stageOn ?? "").localeCompare(b.stageOn ?? ""));
  plan.afterTargets = plan.afterTargets.slice(0, opts.afterLimit);
  return plan;
}

// ---- 저장 ----

const firstSeen = (d: string | null, now: Date) => (d ? new Date(`${d}T09:00:00+09:00`).toISOString() : now.toISOString());

export async function applyBills(
  db: SupabaseClient,
  adapter: AssemblyAdapter,
  plan: BillPlan,
  now: Date,
  opts: { history: boolean },
): Promise<{ inserted: number; updated: number; touched: number; after: number; changes: number }> {
  const ts = now.toISOString();
  const after = new Map<string, { transferred_on: string | null; promulgated_on: string | null }>();
  for (const b of plan.afterTargets) {
    const a = await adapter.getBillAfter(b.billNo);
    after.set(b.billId, { transferred_on: a.transferredOn, promulgated_on: a.promulgatedOn });
  }
  let inserted = 0;
  let updated = 0;
  let touched = 0;
  for (const l of plan.lines) {
    const b = l.bill;
    const cols = {
      bill_no: b.billNo,
      age: b.age,
      bill_name: b.billName,
      law_name: b.law,
      match_level: b.level,
      proposer: b.proposer,
      proposer_kind: b.proposerKind,
      proposed_on: b.proposeDt || null,
      committee: b.committee,
      stage: b.stage,
      stage_on: b.stageOn,
      status: b.status,
      result: b.result,
      link_url: b.linkUrl,
      last_seen_at: ts,
      ...(after.get(b.billId) ?? {}),
    };
    if (l.id == null) {
      const { error } = await db.from(BILLS_TABLE).insert({
        ...cols,
        bill_id: b.billId,
        stage_history: [{ stage: b.stage, on: b.stageOn, seen_at: ts }],
        first_seen_at: firstSeen(b.proposeDt || null, now),
      });
      if (error) throw new Error(`법률안 저장 실패(${b.billNo}): ${error.message}`);
      inserted++;
    } else if (l.action === "단계 바뀜") {
      const { data } = await db.from(BILLS_TABLE).select("stage_history").eq("id", l.id).maybeSingle();
      const hist = [...((data?.stage_history ?? []) as unknown[]), { stage: b.stage, on: b.stageOn, seen_at: ts }];
      const { error } = await db.from(BILLS_TABLE).update({ ...cols, stage_history: hist }).eq("id", l.id);
      if (error) throw new Error(`법률안 고치기 실패(${b.billNo}): ${error.message}`);
      updated++;
    } else {
      const { error } = await db.from(BILLS_TABLE).update({ last_seen_at: ts, ...(after.get(b.billId) ?? {}) }).eq("id", l.id);
      if (error) throw new Error(`법률안 확인 시각 저장 실패(${b.billNo}): ${error.message}`);
      touched++;
    }
  }
  if (plan.changes.length) {
    const rows = plan.changes.map((c) => ({ ...c, detected_at: opts.history ? firstSeen(c.revised_on ?? null, now) : ts }));
    const { error } = await db.from("regulation_changes").insert(rows);
    if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  }
  return { inserted, updated, touched, after: after.size, changes: plan.changes.length };
}
