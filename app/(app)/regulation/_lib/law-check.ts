// 법령 개정 확인: 감시 법령(law-watch.ts)의 지금 판을 국가법령정보 OPEN API로 조회해
// regulation_law_versions(지난번 판)와 비교하고, 판이 바뀌면 regulation_changes에 source = 'law'로 남긴다.
// - 지금 판 = 가장 최근에 공포(발령)된 판. 아직 시행 전인 판(시행 예정)도 포함한다(공포되는 날 바로 알리려고).
//   법령은 현행법령(시행일) 목록 nw=2,3(시행예정 + 현행), 행정규칙은 현행 목록(시행 전인 판도 옴)에서
//   이름이 같은 줄을 일련번호로 한 판씩 묶고(law-history.ts uniqueVersions, 시행일 규칙 같음) 공포일·일련번호가 가장 늦은 것.
// - 표가 비어 있으면(맨 처음) 기준 저장만, 변경 내역은 남기지 않는다.
// - 판 비교: 법령일련번호(version_key) 또는 공포일자·공포번호가 다르면 "개정".
//   시행 예정 판이 나중에 시행일이 되어 현행이 되어도 같은 판(같은 일련번호·공포일·번호)이라 다시 알리지 않는다(시행일만 고쳐 둔다).
// - 기준 보정: 새 판의 공포(발령)일이 그 법령을 처음 본 날(first_seen_at, 서울 날짜)보다 앞이면 감시를 시작하기 전에 나온 판이다.
//   변경 내역·알림 없이 표의 기준만 고친다(예: 2026-12-01 시행 예정 판까지 보게 바꿨을 때 9~10월 공포 판 5건. 과거 이력에 이미 있음).
// - 시행일이 여러 개인 판(2026-12-03): 같은 판(일련번호)이 시행일마다 한 줄씩 온다. 매일 목록(nw=2,3)에는 이미 지난 "연혁" 줄이 빠지므로
//   고른 판의 공포일 하루로 연혁까지(nw=1,2,3) 한 번 더 물어 시행일을 모두 모은다(effective_dates). 여럿이면 원문 기본정보 시행일자를
//   effective_on(법 전체 시행일)으로 쓴다. 원문을 못 받으면 effective_on 은 표의 지금 값 그대로. 시행일만 바뀌면 시행일이 하나뿐인 법률만 변경 내역을 남긴다(2026-12-12).
// - 조회에 실패했거나 못 찾은 법령은 그 법령만 판단하지 않는다(삭제로 보지 않는다).
// - 감시 목록에서 빠진 법령은 is_active = false 만 하고 변경 내역은 남기지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { LawAdapter, LawKind, LawVersion } from "../_adapters/law-go-kr";
import { lawVersionUrls } from "../_adapters/law-go-kr";
import { uniqueVersions } from "./law-history";
import { LAW_WATCH } from "./law-watch";
import type { LawWatch } from "./law-watch";
import type { Change } from "./regulation-check";
import { LAW_EFFECTIVE_FIELD, LAW_ENDED_FIELD } from "./change-words";

export const LAW_TABLE = "regulation_law_versions";

export type LawFetchResult = {
  found: { watch: LawWatch; version: LawVersion }[];
  failures: { name: string; error: string }[]; // 조회 실패 또는 못 찾음
  /** 2026-12-12: 현행·시행 예정 목록에 없고 연혁만 남은 감시 법령(폐지 또는 이름 변경). last = 마지막 판 */
  ended?: { watch: LawWatch; last: LawVersion }[];
  queried: number; // 부른 검색 수
  /** 84단계: 검색어별 현행 검색 결과("admrul|매점매석" 등). 키워드 감시(supply-watch.ts)가 같은 검색을 다시 부르지 않게 */
  searched?: Map<string, LawVersion[]>;
  /** 113단계: 판이 그대로라 시행일을 다시 묻지 않고 표 값을 쓴 법률 판 수(요청을 아낀 수) */
  reused?: number;
};

/**
 * 113단계(2026-12-11): 시행일 다시 확인을 건너뛰어도 되는지. 표의 지금 판과 판(일련번호·공포일·공포번호)이 같고,
 * 표에 시행일 목록이 있고, 오늘 현행 검색의 시행일이 그 목록 안에 있으면 표의 시행일·목록을 그대로 쓴다(연혁 요청 1~2번 아낌).
 * fullCheck(월요일)면 늘 다시 확인한다(시행일 정정 같은 드문 경우를 놓치지 않게). 건너뛸 수 없으면 null.
 */
export function reuseEffectiveDates(hit: LawVersion, old: DbLawRow | undefined, fullCheck: boolean): LawVersion | null {
  if (fullCheck || !old || versionChanged(old, hit)) return null;
  if (!old.effectiveDates || old.effectiveDates.length === 0) return null;
  if (hit.effectiveOn && !old.effectiveDates.includes(hit.effectiveOn)) return null;
  return { ...hit, effectiveOn: old.effectiveOn ?? hit.effectiveOn, effectiveDates: old.effectiveDates };
}

/** 113단계: 시행일을 전부 다시 확인하는 날(서울 월요일) */
export const isLawFullCheckDay = (today: string): boolean => new Date(`${today}T12:00:00+09:00`).getUTCDay() === 1;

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
  effectiveDates?: string[] | null; // 같은 판의 시행일 전부(null = 아직 채우지 않음)
  isActive: boolean;
  firstSeenOn?: string | null; // first_seen_at 의 서울 날짜(YYYY-MM-DD). 없으면 기준 보정을 하지 않는다
};

export type LawPlan = {
  firstRun: boolean;
  insert: LawVersion[];
  update: { id: number; version: LawVersion; changed: boolean }[]; // changed: 판이 바뀜(아니면 이름 등만)
  corrected: { name: string; before: string; after: string }[]; // 기준 보정(감시 시작 전에 공포된 판, 변경 내역 없음)
  touch: number[];
  deactivate: number[];
  changes: Change[];
  skipped: string[]; // 조회 실패·못 찾아 판단하지 않은 법령 이름
};

/**
 * 이름이 정확히 같은 줄 중 "지금 판": 일련번호로 한 판씩 묶은 뒤(시행일 규칙은 uniqueVersions)
 * 공포(발령)일자가 가장 늦은 판, 같으면 일련번호가 큰 판. 시행 예정 판도 포함한다.
 */
export function latestVersion(rows: LawVersion[], name: string, today: string): LawVersion | null {
  return uniqueVersions(rows, name, today).at(-1) ?? null;
}

/**
 * 감시 법령을 조회한다. 같은 검색어는 한 번만 부르고(법률·시행령·시행규칙이 함께 온다), 이름마다 latestVersion으로 고른다.
 * today(YYYY-MM-DD, 서울)는 한 판이 시행일만 다른 여러 줄로 올 때 시행일을 고르는 데만 쓴다.
 */
export async function fetchLawVersions(
  adapter: LawAdapter,
  today: string,
  watch: readonly LawWatch[] = LAW_WATCH,
  delayMs = 300,
  /** 113단계: 표의 지금 판(kind|law_key → 줄)과 전부 다시 확인하는 날인지. 없으면 예전처럼 늘 시행일을 다시 묻는다 */
  reuse: { known: ReadonlyMap<string, DbLawRow>; fullCheck: boolean } | null = null,
): Promise<LawFetchResult> {
  const groups = new Map<string, LawWatch[]>();
  for (const w of watch) {
    const k = `${w.kind}|${w.query}`;
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  const found: LawFetchResult["found"] = [];
  const failures: LawFetchResult["failures"] = [];
  const ended: NonNullable<LawFetchResult["ended"]> = [];
  const searched = new Map<string, LawVersion[]>();
  let reused = 0;
  let i = 0;
  for (const [, list] of groups) {
    if (i++ > 0 && delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    const { kind, query } = list[0];
    let rows: LawVersion[];
    try {
      rows = await adapter.searchCurrent(kind, query);
      searched.set(`${kind}|${query}`, rows);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      for (const w of list) failures.push({ name: w.name, error: msg });
      continue;
    }
    for (const w of list) {
      // 84단계: 같은 이름 다른 ID 가 있는 고시는 그 행정규칙ID 만
      let hit = latestVersion(w.lawKey ? rows.filter((r) => r.lawKey === w.lawKey) : rows, w.name, today);
      // 84단계: 적용시한이 지나 현행 검색에 없는 한시 고시는 연혁 검색으로 마지막 판(효력 끝남은 실패가 아님, 그 고시만 요청 1번)
      if (!hit && w.allowEnded) {
        try {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
          const hist = await adapter.searchHistory(kind, query, { maxPages: 3 });
          hit = latestVersion(w.lawKey ? hist.filter((r) => r.lawKey === w.lawKey) : hist, w.name, today);
        } catch (e) {
          failures.push({ name: w.name, error: e instanceof Error ? e.message : String(e) });
          continue;
        }
      }
      // 113단계: 판이 그대로면 표의 시행일을 그대로(월요일은 다시 확인)
      const kept = hit && kind === "law" && reuse ? reuseEffectiveDates(hit, reuse.known.get(`${hit.kind}|${hit.lawKey}`), reuse.fullCheck) : null;
      if (kept) reused += 1;
      if (hit) found.push({ watch: w, version: kind === "law" ? (kept ?? (await withEffectiveDates(adapter, query, hit, delayMs))) : hit });
      else {
        const last = await endedVersion(adapter, w, today, delayMs);
        if (last) ended.push({ watch: w, last });
        else failures.push({ name: w.name, error: `검색 결과에 "${w.name}" 이(가) 없습니다 (검색어 "${query}", ${rows.length}건)` });
      }
    }
  }
  return { found, failures, ended, queried: groups.size, searched, reused };
}

/**
 * 현행 검색은 성공했는데 감시 법령이 없을 때: 연혁 검색(요청 1번)에 같은 이름 판이 있고 모두 "연혁"이면 폐지(또는 이름 변경)로 본다.
 * 2026-12-12 확인: 폐지된 법(외국환관리법·염관리법 등)은 현행 검색에서 빠지고 연혁에만 "연혁"으로 남는다.
 * 현행·시행 예정 판이 하나라도 있거나 연혁도 못 찾으면 null(예전처럼 실패로 남긴다. 짐작하지 않음).
 */
async function endedVersion(adapter: LawAdapter, w: LawWatch, today: string, delayMs: number): Promise<LawVersion | null> {
  try {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    const hist = (await adapter.searchHistory(w.kind, w.query, { maxPages: 3 })).filter((r) => r.name === w.name && (!w.lawKey || r.lawKey === w.lawKey));
    return hist.length > 0 && hist.every((r) => r.status === "연혁") ? latestVersion(hist, w.name, today) : null;
  } catch {
    return null;
  }
}

/**
 * 법령 판의 시행일 전부(같은 일련번호)와 법 전체 시행일. 공포일 하루로 연혁까지 묻고(요청 1번), 여럿이면 원문 기본정보(요청 1번).
 * 묻다 실패하면 effectiveDates 없이 그대로(표의 effective_dates 는 고치지 않음).
 */
export async function withEffectiveDates(adapter: LawAdapter, query: string, hit: LawVersion, delayMs = 300): Promise<LawVersion> {
  if (!hit.promulgatedOn) return hit;
  const wait = () => (delayMs > 0 ? new Promise((r) => setTimeout(r, delayMs)) : Promise.resolve());
  try {
    await wait();
    const rows = await adapter.searchHistory("law", query, { from: hit.promulgatedOn, to: hit.promulgatedOn, maxPages: 1 });
    const dates = [...new Set(rows.filter((r) => r.name === hit.name && r.versionKey === hit.versionKey).map((r) => r.effectiveOn).filter((d): d is string => !!d))];
    if (hit.effectiveOn && !dates.includes(hit.effectiveOn)) dates.push(hit.effectiveOn);
    dates.sort();
    if (dates.length <= 1) return { ...hit, effectiveDates: dates };
    await wait();
    let base: string | null = null;
    try {
      base = await adapter.getBaseEffective(hit.versionKey);
    } catch {
      base = null;
    }
    return base ? { ...hit, effectiveOn: base, effectiveDates: dates } : { ...hit, effectiveDates: dates, baseMissing: true };
  } catch {
    return hit;
  }
}

export async function loadLawRows(db: SupabaseClient): Promise<DbLawRow[] | null> {
  const { data, error } = await db
    .from(LAW_TABLE)
    .select("id, kind, law_key, name, version_key, promulgated_on, promulgation_no, revision_type, effective_on, effective_dates, is_active, first_seen_at")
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
    effectiveDates: Array.isArray(r.effective_dates) ? (r.effective_dates as string[]).map((d) => String(d).slice(0, 10)) : null,
    isActive: r.is_active === true,
    firstSeenOn:
      r.first_seen_at == null
        ? null
        : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(String(r.first_seen_at))),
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

function effectiveChange(old: DbLawRow, version: LawVersion): boolean {
  if (!old.effectiveOn || !version.effectiveOn || version.baseMissing) return false;
  if (version.kind === "admrul" || (onlyDate(old) && onlyDate(version))) return old.effectiveOn !== version.effectiveOn;
  if (!old.effectiveDates?.length || !version.effectiveDates?.length) return false;
  const key = (xs: string[]) => [...new Set(xs)].sort().join("|");
  return key(old.effectiveDates) !== key(version.effectiveDates);
}

function dateSummary(v: Parameters<typeof versionText>[0] & { effectiveDates?: string[] | null }, today: string) {
  return versionText(v, today) + ((v.effectiveDates?.length ?? 0) > 1 ? " / 조항별 시행 " + v.effectiveDates?.join(", ") : "");
}

/** 시행일이 하나뿐인 판인지(시행일 목록을 받았고 그 하나가 법 전체 시행일) */
const onlyDate = (v: { effectiveOn: string | null; effectiveDates?: string[] | null }): boolean =>
  v.effectiveOn != null && v.effectiveDates?.length === 1 && v.effectiveDates[0] === v.effectiveOn;

/** 비교 계획. existing은 표의 모든 줄. */
export function planLaws(existing: DbLawRow[], fetched: LawFetchResult, today: string): LawPlan {
  const firstRun = existing.length === 0;
  const byKey = new Map(existing.map((r) => [`${r.kind}|${r.lawKey}`, r]));
  const plan: LawPlan = {
    firstRun,
    insert: [],
    update: [],
    corrected: [],
    touch: [],
    deactivate: [],
    changes: [],
    skipped: fetched.failures.map((f) => f.name),
  };
  const seen = new Set<string>();
  for (const found of fetched.found) {
    const { watch } = found;
    let { version } = found;
    const key = `${version.kind}|${version.lawKey}`;
    seen.add(key);
    const old0 = byKey.get(key);
    if (!old0) {
      plan.insert.push(version);
      continue;
    }
    const old = old0;
    const changed = versionChanged(old, version);
    // 시행일이 여러 개인데 원문 기본정보를 못 받았으면, 같은 판의 effective_on 은 표의 지금 값 그대로 둔다
    if (version.baseMissing && !changed) version = { ...version, effectiveOn: old.effectiveOn };
    const datesChanged = version.effectiveDates !== undefined && JSON.stringify(version.effectiveDates) !== JSON.stringify(old.effectiveDates ?? null);
    if (changed || !old.isActive || old.name !== version.name || old.effectiveOn !== version.effectiveOn || datesChanged) {
      plan.update.push({ id: old.id, version, changed });
    } else {
      plan.touch.push(old.id);
    }
    // 감시 시작 전에 공포된 판: 기준만 고친다(위 update에 이미 들어감).
    const beforeWatch = Boolean(old.firstSeenOn && version.promulgatedOn && version.promulgatedOn < old.firstSeenOn);
    if (changed && !firstRun && beforeWatch) {
      plan.corrected.push({ name: version.name, before: versionText(old, today), after: versionText(version, today) });
    } else if (changed && !firstRun) {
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
    } else if (!firstRun && old.isActive && effectiveChange(old, version)) {
      // 복수 시행일은 대표 날짜 대신 비교 가능한 날짜 집합이 바뀐 경우만 알린다.
      plan.changes.push({
        source: "law",
        change_type: "값 변경",
        item_no: null,
        name_ko: version.name,
        key: version.lawKey,
        field: LAW_EFFECTIVE_FIELD,
        before_value: dateSummary(old, today),
        after_value: dateSummary(version, today),
        applies: watch.applies,
        revised_on: version.promulgatedOn,
        effective_on: version.effectiveOn,
      });
    }
  }
  // 폐지(또는 이름 변경)된 감시 법령: 켜져 있던 줄만 한 번 알리고 끈다(다음 날 다시 알리지 않음)
  for (const { watch, last } of fetched.ended ?? []) {
    const old = byKey.get(`${last.kind}|${last.lawKey}`);
    if (!old?.isActive) continue;
    seen.add(`${last.kind}|${last.lawKey}`);
    plan.deactivate.push(old.id);
    plan.changes.push({
      source: "law",
      change_type: "삭제",
      item_no: null,
      name_ko: last.name,
      key: last.lawKey,
      field: LAW_ENDED_FIELD,
      before_value: versionText(old, today),
      after_value: null,
      applies: watch.applies,
      revised_on: null, // 폐지한 날은 이 자료에 없다(원문 확인)
      effective_on: null,
    });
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
    ...(v.effectiveDates !== undefined ? { effective_dates: v.effectiveDates } : {}),
    ministry: v.ministry,
  };
}

/** 계획대로 표를 고치고 변경 내역을 넣는다. */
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

/** 타법개정·타법폐지 판을 만든 다른 법령(53단계): 이름·제개정 구분·원문 주소 */
export type RevisionCause = { name: string; revisionType: string; url: string };

/**
 * 타법개정 판(공포번호·공포일)을 바뀌게 한 법령을 찾는다: 같은 날 같은 공포번호로 공포된 법령 중 "타법…"이 아닌 판(목록 1번).
 * 못 찾거나 조회가 실패하면 null(부르는 쪽은 "다른 법 개정에 따라 바뀜"만 보여 준다).
 */
export async function findRevisionCause(adapter: LawAdapter, name: string, no: string, promulgatedOn: string): Promise<RevisionCause | null> {
  try {
    const same = await adapter.searchHistory("law", "", { from: promulgatedOn, to: promulgatedOn, promulgationNo: no, maxPages: 1 });
    const v = same.find((x) => x.promulgationNo === no && !/^타법/.test(x.revisionType) && x.name !== name);
    return v ? { name: v.name, revisionType: v.revisionType, url: lawVersionUrls("law", v.name, v.promulgationNo, promulgatedOn).page } : null;
  } catch {
    return null;
  }
}

/** "다른 법 개정에 따라 바뀜(노동감독관 직무집행법 시행령 제정)" */
export function revisionCauseText(cause: RevisionCause | null): string {
  return cause ? `다른 법 개정에 따라 바뀜(${cause.name} ${cause.revisionType})` : "다른 법 개정에 따라 바뀜";
}
