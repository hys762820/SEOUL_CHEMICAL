// 법령 개정 확인: 감시 법령(law-watch.ts)의 현행 판을 국가법령정보 OPEN API로 조회해
// regulation_law_versions(지난번 판)와 비교하고, 판이 바뀌면 regulation_changes에 source = 'law'로 남긴다.
// - 표가 비어 있으면(맨 처음) 기준 저장만, 바뀐 내역은 남기지 않는다.
// - 판 비교: 법령일련번호(version_key) 또는 공포일자·공포번호가 다르면 "개정".
// - 조회에 실패했거나 못 찾은 법령은 그 법령만 판단하지 않는다(삭제로 보지 않는다).
// - 감시 목록에서 빠진 법령은 is_active = false 만 하고 바뀐 내역은 남기지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LawAdapter, LawKind, LawVersion } from "../_adapters/law-go-kr";
import { LAW_WATCH } from "./law-watch";
import type { LawWatch } from "./law-watch";
import type { Change } from "./regulation-check";

export const LAW_TABLE = "regulation_law_versions";

export type LawFetchResult = {
  found: { watch: LawWatch; version: LawVersion }[];
  failures: { name: string; error: string }[]; // 조회 실패 또는 못 찾음
  queried: number; // 부른 검색 수
};

export type DbLawRow = {
  id: number;
  kind: LawKind;
  lawKey: string;
  name: string;
  versionKey: string;
  promulgatedOn: string | null;
  promulgationNo: string;
  revisionType: string;
  effectiveOn: string | null;
  isActive: boolean;
};

export type LawPlan = {
  firstRun: boolean;
  insert: LawVersion[];
  update: { id: number; version: LawVersion; changed: boolean }[]; // changed: 판이 바뀜(아니면 이름 등만)
  touch: number[];
  deactivate: number[];
  changes: Change[];
  skipped: string[]; // 조회 실패·못 찾아 판단하지 않은 법령 이름
};

/** 감시 법령을 조회한다. 같은 검색어는 한 번만 부르고(법률·시행령·시행규칙이 함께 온다), 이름이 정확히 같은 것을 고른다. */
export async function fetchLawVersions(
  adapter: LawAdapter,
  watch: readonly LawWatch[] = LAW_WATCH,
  delayMs = 300,
): Promise<LawFetchResult> {
  const groups = new Map<string, LawWatch[]>();
  for (const w of watch) {
    const k = `${w.kind}|${w.query}`;
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  const found: LawFetchResult["found"] = [];
  const failures: LawFetchResult["failures"] = [];
  let i = 0;
  for (const [, list] of groups) {
    if (i++ > 0 && delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    const { kind, query } = list[0];
    let rows: LawVersion[];
    try {
      rows = await adapter.searchCurrent(kind, query);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      for (const w of list) failures.push({ name: w.name, error: msg });
      continue;
    }
    for (const w of list) {
      const hits = rows.filter((r) => r.name === w.name);
      // 같은 이름이 여럿이면(드묾) 공포일이 가장 늦은 판을 쓴다.
      const hit = hits.sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? ""))[0];
      if (hit) found.push({ watch: w, version: hit });
      else failures.push({ name: w.name, error: `검색 결과에 "${w.name}" 이(가) 없습니다 (검색어 "${query}", ${rows.length}건)` });
    }
  }
  return { found, failures, queried: groups.size };
}

export async function loadLawRows(db: SupabaseClient): Promise<DbLawRow[] | null> {
  const { data, error } = await db
    .from(LAW_TABLE)
    .select("id, kind, law_key, name, version_key, promulgated_on, promulgation_no, revision_type, effective_on, is_active")
    .order("id");
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205" || /does not exist|Could not find the table/i.test(error.message)) return null;
    throw new Error(`${LAW_TABLE} 읽기 실패: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    kind: r.kind as LawKind,
    lawKey: String(r.law_key),
    name: String(r.name),
    versionKey: String(r.version_key),
    promulgatedOn: r.promulgated_on == null ? null : String(r.promulgated_on).slice(0, 10),
    promulgationNo: String(r.promulgation_no ?? ""),
    revisionType: String(r.revision_type ?? ""),
    effectiveOn: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
    isActive: r.is_active === true,
  }));
}

/** "공포 2026-04-07 제21531호 (일부개정) / 시행 2026-10-08" (행정규칙은 "발령"). 시행일이 오늘보다 뒤면 "(시행 예정)". */
export function versionText(
  v: { kind: LawKind; promulgatedOn: string | null; promulgationNo: string; revisionType: string; effectiveOn: string | null },
  today: string,
): string {
  const word = v.kind === "law" ? "공포" : "발령";
  const no = v.promulgationNo ? ` 제${v.promulgationNo}호` : "";
  const type = v.revisionType ? ` (${v.revisionType})` : "";
  const eff = v.effectiveOn ? ` / 시행 ${v.effectiveOn}` : "";
  const upcoming = v.effectiveOn && v.effectiveOn > today ? " (시행 예정)" : "";
  return `${word} ${v.promulgatedOn ?? "날짜 없음"}${no}${type}${eff}${upcoming}`;
}

function versionChanged(old: DbLawRow, v: LawVersion): boolean {
  return old.versionKey !== v.versionKey || old.promulgatedOn !== v.promulgatedOn || old.promulgationNo !== v.promulgationNo;
}

/** 비교 계획. existing은 표의 모든 줄. */
export function planLaws(existing: DbLawRow[], fetched: LawFetchResult, today: string): LawPlan {
  const firstRun = existing.length === 0;
  const byKey = new Map(existing.map((r) => [`${r.kind}|${r.lawKey}`, r]));
  const plan: LawPlan = {
    firstRun,
    insert: [],
    update: [],
    touch: [],
    deactivate: [],
    changes: [],
    skipped: fetched.failures.map((f) => f.name),
  };
  const seen = new Set<string>();
  for (const { watch, version } of fetched.found) {
    const key = `${version.kind}|${version.lawKey}`;
    seen.add(key);
    const old = byKey.get(key);
    if (!old) {
      plan.insert.push(version);
      continue;
    }
    const changed = versionChanged(old, version);
    if (changed || !old.isActive || old.name !== version.name || old.effectiveOn !== version.effectiveOn) {
      plan.update.push({ id: old.id, version, changed });
    } else {
      plan.touch.push(old.id);
    }
    if (changed && !firstRun) {
      plan.changes.push({
        source: "law",
        change_type: "값 변경",
        item_no: null,
        name_ko: version.name,
        key: version.lawKey,
        field: "개정",
        before_value: versionText(old, today),
        after_value: versionText(version, today),
        applies: watch.applies,
        revised_on: version.promulgatedOn, // 새 판의 공포(발령)일
        effective_on: version.effectiveOn, // 새 판의 시행일
      });
    }
  }
  // 감시 목록에서 빠진 법령: 이름으로 목록에 없으면 끈다(조회 실패한 법령은 이름이 목록에 있으니 건드리지 않는다).
  const watchNames = new Set(LAW_WATCH.map((w) => `${w.kind}|${w.name}`));
  for (const r of existing) {
    if (!r.isActive || seen.has(`${r.kind}|${r.lawKey}`)) continue;
    if (!watchNames.has(`${r.kind}|${r.name}`)) plan.deactivate.push(r.id);
  }
  return plan;
}

function row(v: LawVersion) {
  return {
    kind: v.kind,
    law_key: v.lawKey,
    name: v.name,
    law_type: v.lawType,
    version_key: v.versionKey,
    promulgated_on: v.promulgatedOn,
    promulgation_no: v.promulgationNo,
    revision_type: v.revisionType,
    effective_on: v.effectiveOn,
    ministry: v.ministry,
  };
}

/** 계획대로 표를 고치고 바뀐 내역을 넣는다. */
export async function applyLawPlan(db: SupabaseClient, plan: LawPlan, now: Date): Promise<void> {
  const ts = now.toISOString();
  if (plan.insert.length > 0) {
    const { error } = await db
      .from(LAW_TABLE)
      .insert(plan.insert.map((v) => ({ ...row(v), first_seen_at: ts, last_seen_at: ts, is_active: true })));
    if (error) throw new Error(`${LAW_TABLE} 추가 실패: ${error.message}`);
  }
  for (const u of plan.update) {
    const { error } = await db.from(LAW_TABLE).update({ ...row(u.version), last_seen_at: ts, is_active: true }).eq("id", u.id);
    if (error) throw new Error(`${LAW_TABLE} 저장 실패: ${error.message}`);
  }
  if (plan.touch.length > 0) {
    const { error } = await db.from(LAW_TABLE).update({ last_seen_at: ts }).in("id", plan.touch);
    if (error) throw new Error(`${LAW_TABLE} 확인 시각 저장 실패: ${error.message}`);
  }
  if (plan.deactivate.length > 0) {
    const { error } = await db.from(LAW_TABLE).update({ is_active: false }).in("id", plan.deactivate);
    if (error) throw new Error(`${LAW_TABLE} 끄기 실패: ${error.message}`);
  }
  if (plan.changes.length > 0) {
    const { error } = await db.from("regulation_changes").insert(plan.changes.map((c) => ({ ...c, detected_at: ts })));
    if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  }
}
