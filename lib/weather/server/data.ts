import { kmaConfigured } from "@/lib/adapters/kma";
import { isMobileNo } from "../recipients";
import { realSendEnabled } from "@/lib/adapters/sender";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { aggregate } from "../aggregate";
import { AREAS } from "../data/areas";
import { alertDrafts, alertKey, type AlertDraft } from "../engine";
import { makeSampleRecipients, type Recipient } from "../sample-recipients";
import { normalizeSettings, SET_DEF, type Settings } from "../settings";
import type { AlertRow, Channel, FilterRow, Forecast, JobRow, StageId, WeatherData, WeatherState } from "../types";
import { loadForecast } from "./forecast";

// 화면에 넘길 자료 모으기 (서버 전용). 모든 DB 읽기·쓰기는 secret 키로 서버에서만 한다.

const db = () => createSupabaseAdminClient();
const SEASON_DAYS = 120;

/* ───────── 행 → 화면 모양 ───────── */
type Row = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? null : String(v));
const arr = (v: unknown) => ((v as string[] | null) ?? []).filter(Boolean);
export const toRecipient = (r: Row): Recipient => {
  const officeCandidates = arr(r.office_candidates);
  // 엑셀의 사무실번호 칸에 휴대폰번호(010-…)만 적힌 거래처가 있다 (예: 딜러·철물점). 그 번호는 문자·알림톡을 보낼 휴대폰번호로 쓴다.
  // (이 번호를 사무실번호로만 보면 '연락처 없음'이 되어 수신처 목록·묶음 발송에서 빠졌다 — 2026-12-05 수정)
  const officeMobile = [s(r.office_selected), ...officeCandidates].find(isMobileNo) ?? null;
  return {
    id: String(r.id),
    kind: r.kind as Recipient["kind"],
    name: String(r.name),
    regionKey: String(r.region_key ?? ""),
    sido: String(r.sido ?? ""),
    sigungu: String(r.sigungu ?? ""),
    areaCode: String(r.area_code ?? ""),
    nx: Number(r.nx ?? 0),
    ny: Number(r.ny ?? 0),
    // 실제로 쓰는 번호: 직원이 고른 번호, 없으면 가장 최근 접수일의 번호
    fax: s(r.fax_selected) ?? s(r.fax),
    mobile: s(r.mobile) ?? officeMobile,
    email: s(r.email),
    consent: !!r.consent,
    optout: !!r.optout,
    typeSource: r.type_source === "manual" ? "manual" : "auto",
    typeReason: s(r.type_reason),
    regionStatus: (r.region_status as Recipient["regionStatus"]) ?? "ok",
    regionNote: s(r.region_note),
    detailAddress: s(r.detail_address),
    prevAddresses: arr(r.prev_addresses),
    faxCandidates: arr(r.fax_candidates).length ? arr(r.fax_candidates) : r.fax ? [String(r.fax)] : [],
    faxSelected: s(r.fax_selected),
    officeCandidates,
    officeSelected: s(r.office_selected),
    office: s(r.office_selected) ?? officeCandidates[0] ?? null,
    lastOrderDate: s(r.last_order_date),
    note: s(r.note),
  };
};
const toAlert = (r: Row): AlertRow => ({
  id: Number(r.id),
  source: r.source as AlertRow["source"],
  regionKey: String(r.region_key),
  level: String(r.level),
  issuedAt: String(r.issued_at),
  firstSeenAt: String(r.first_seen_at),
  ackedBy: s(r.acked_by),
  ackedAt: s(r.acked_at),
});
const toJob = (r: Row): JobRow => {
  const res = (r.weather_send_results as Row[] | undefined) ?? [];
  const alert = r.weather_alerts as Row | null | undefined;
  return {
    id: Number(r.id),
    regionKey: String(r.region_key),
    kind: r.kind as JobRow["kind"],
    stage: Number(r.stage) as StageId,
    issuedAt: String(r.issued_at),
    sigungu: (r.sigungu as string[]) ?? [],
    excludedIds: (r.excluded_ids as string[]) ?? [],
    channels: (r.channels as Channel[]) ?? [],
    targetCount: Number(r.target_count),
    optoutCount: Number(r.optout_count ?? 0),
    periodText: s(r.period_text),
    scheduledAt: s(r.scheduled_at),
    status: r.status as JobRow["status"],
    approvedBy: String(r.approved_by),
    approvedAt: String(r.approved_at),
    alertId: r.alert_id === null || r.alert_id === undefined ? null : Number(r.alert_id),
    alertFirstSeenAt: alert ? s(alert.first_seen_at) : null,
    retryOf: r.retry_of === null || r.retry_of === undefined ? null : Number(r.retry_of),
    isSample: !!r.is_sample,
    editedAt: s(r.edited_at),
    ok: res.reduce((a, x) => a + Number(x.ok ?? 0), 0),
    fail: res.reduce((a, x) => a + Number(x.fail ?? 0), 0),
  };
};
const toFilter = (r: Row): FilterRow => ({
  regionKey: String(r.region_key),
  kind: r.kind as FilterRow["kind"],
  issuedAt: String(r.issued_at),
  sigunguOn: (r.sigungu_on as string[]) ?? [],
  sigunguOff: (r.sigungu_off as string[]) ?? [],
  unitOff: (r.unit_off as string[]) ?? [],
});

/* ───────── 읽기 ───────── */
/**
 * 어느 수신처를 쓸지: 가져온 실제 수신처가 있으면 그것을 쓴다('샘플로 보기'도 예보만 샘플이고 수신처는 실제 — 시연용).
 * 실제 수신처를 아직 가져오지 않았으면 가명 샘플을 쓴다. 화면·승인·발송이 모두 이 함수로 같은 쪽을 고른다.
 * 샘플 예보로 승인한 건은 실제 발송이 켜져 있어도 모의 발송한다(jobs.ts의 dispatchJob).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function sampleRecipientsFlag(_sampleMode: boolean): Promise<boolean> {
  const { count, error } = await db().from("weather_recipients").select("id", { count: "exact", head: true }).eq("is_sample", false).is("deleted_at", null);
  if (error) throw new Error(error.message);
  return !count;
}
export async function recipientsUpdatedAt(isSample: boolean): Promise<string | null> {
  const { data, error } = await db().from("weather_recipients").select("updated_at").eq("is_sample", isSample).order("updated_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0]?.updated_at as string | undefined) ?? null;
}
export async function loadRecipients(isSample: boolean): Promise<Recipient[]> {
  const out: Recipient[] = [];
  // 한 번에 1,000줄까지만 오므로 나눠 읽는다
  for (let from = 0; ; from += 1000) {
    // 삭제한 수신처(deleted_at)는 빼고 읽는다. 바뀐 시각(recipientsUpdatedAt)은 삭제도 다른 직원 화면에 알리도록 삭제한 줄까지 본다
    const { data, error } = await db().from("weather_recipients").select("*").eq("is_sample", isSample).is("deleted_at", null).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data as Row[]).map(toRecipient));
    if (!data || data.length < 1000) break;
  }
  return out;
}
export async function loadSettings(): Promise<Settings> {
  const { data, error } = await db().from("weather_settings").select("data").eq("id", 1).maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeSettings(data?.data ?? SET_DEF);
}
export async function listJobs(): Promise<JobRow[]> {
  const since = new Date(Date.now() - SEASON_DAYS * 864e5).toISOString();
  const { data, error } = await db()
    .from("weather_send_jobs")
    .select("*, weather_send_results(ok, fail), weather_alerts(first_seen_at)")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data as Row[]).map(toJob);
}
/** 내부 알림 기록 (최근 days일, 처음 뜬 시각 최신 순). 누가 언제 확인했는지 함께. 샘플 모드면 샘플 알림만 */
export async function listRecentAlerts(isSample: boolean, days = 7): Promise<AlertRow[]> {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data, error } = await db().from("weather_alerts").select("*").eq("is_sample", isSample).gte("first_seen_at", since).order("first_seen_at", { ascending: false }).limit(2000);
  if (error) throw new Error(error.message);
  return (data as Row[]).map(toAlert);
}
export async function listFilters(issuedAt: string): Promise<FilterRow[]> {
  const { data, error } = await db().from("weather_target_filters").select("*").eq("issued_at", issuedAt);
  if (error) throw new Error(error.message);
  return (data as Row[]).map(toFilter);
}

/**
 * 이번 발표의 알림을 저장하고(이미 있으면 그대로) 이번 발표 알림 목록을 돌려준다.
 * 키(출처+지역+단계+발표 시각)에 유일 제약이 있어 여러 직원이 동시에 열어도 한 줄이다.
 */
export async function syncAlerts(f: Forecast, settings: Settings, now: Date): Promise<AlertRow[]> {
  const agg = aggregate(f);
  const drafts: AlertDraft[] = alertDrafts(Object.values(agg).map((r) => ({ key: r.key, cells: r.cells, warn: r.warn })), settings.rules, f.issuedAt, now);
  if (!drafts.length) return [];
  const isSample = f.source === "sample";
  const rows = drafts.map((d) => ({ source: d.source, region_key: d.regionKey, level: d.level, issued_at: d.issuedAt, is_sample: isSample }));
  const up = await db().from("weather_alerts").upsert(rows, { onConflict: "source,region_key,level,issued_at,is_sample", ignoreDuplicates: true });
  if (up.error) throw new Error(up.error.message);
  const keys = new Set(drafts.map(alertKey));
  const { data, error } = await db()
    .from("weather_alerts")
    .select("*")
    .eq("is_sample", isSample)
    .in("issued_at", [...new Set(drafts.map((d) => d.issuedAt))]);
  if (error) throw new Error(error.message);
  return (data as Row[]).map(toAlert).filter((a) => keys.has(alertKey({ source: a.source, regionKey: a.regionKey, level: a.level, issuedAt: a.issuedAt })));
}

/* ───────── 화면 첫 자료 ───────── */
export async function loadWeatherData(opts: { sample: boolean; user: string }): Promise<WeatherData> {
  const now = new Date();
  const { forecast } = await loadForecast({ sample: opts.sample, allowFetch: true, now });
  let dbOk = true,
    dbError: string | null = null;
  let recipients: Recipient[] = [],
    recipientSource: WeatherData["recipientSource"] = "sample",
    recipientsAt: string | null = null,
    settings = normalizeSettings(SET_DEF),
    alerts: AlertRow[] = [],
    jobs: JobRow[] = [],
    filters: FilterRow[] = [];
  try {
    const isSample = await sampleRecipientsFlag(opts.sample);
    recipientSource = isSample ? "sample" : "real";
    [recipients, recipientsAt, settings] = await Promise.all([loadRecipients(isSample), recipientsUpdatedAt(isSample), loadSettings()]);
    [alerts, jobs, filters] = await Promise.all([syncAlerts(forecast, settings, now), listJobs(), listFilters(forecast.issuedAt)]);
    if (!recipients.length) throw new Error("수신처가 없습니다 — npm run db:apply 로 샘플 수신처를 넣어 주세요");
  } catch (e) {
    dbOk = false;
    dbError = (e as Error).message;
    // 읽기 전용: 화면이 깨지지 않도록 같은 가명 샘플 수신처를 보여 준다
    if (!recipients.length) recipients = makeSampleRecipients(AREAS);
  }
  return {
    now: now.toISOString(),
    user: opts.user,
    db: dbOk,
    dbError,
    realSend: realSendEnabled(),
    kmaConfigured: kmaConfigured(),
    forecast,
    recipients,
    recipientSource,
    recipientsAt,
    settings,
    alerts,
    jobs,
    filters,
  };
}

/** 화면이 20초마다 받아 가는 바뀐 부분 (새 발표가 있으면 issuedAt이 달라진다) */
export async function loadWeatherState(opts: { sample: boolean }): Promise<WeatherState> {
  const now = new Date();
  const { forecast } = await loadForecast({ sample: opts.sample, allowFetch: true, now });
  const [settings, isSample] = await Promise.all([loadSettings(), sampleRecipientsFlag(opts.sample)]);
  const [alerts, jobs, filters, recipientsAt] = await Promise.all([syncAlerts(forecast, settings, now), listJobs(), listFilters(forecast.issuedAt), recipientsUpdatedAt(isSample)]);
  return { issuedAt: forecast.issuedAt, wrnCheckedAt: forecast.wrnCheckedAt, alerts, jobs, filters, recipientsAt };
}
