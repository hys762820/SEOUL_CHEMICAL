import { getForecastAdapter, gridKey, kmaConfigured, type FetchRequest, type MidPart, type VilagePart, type WrnPart } from "@/lib/adapters/kma";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AREAS } from "../data/areas";
import { WRN_ZONES } from "../data/wrn-zones";
import { kst, latestVilageBase, midToHalfDays, snowWarnings, type Cell } from "../engine";
import { issuedLabel, makeDays } from "../forecast";
import type { Forecast } from "../types";

// 예보 불러오기 (서버 전용).
// 1) 같은 발표 시각의 결과가 DB(weather_forecast_runs)에 있으면 그것을 쓴다(호출 횟수 절약).
// 2) 없거나 오래됐으면 기상청을 부르고 결과를 저장한다. 실패해도 기록한다(collection_runs).
// 3) 기상청을 부를 수 없으면 마지막으로 저장된 결과, 그것도 없으면 샘플을 쓴다.

const GRIDS = [...new Map(AREAS.map((a) => [gridKey(a), { nx: a.nx, ny: a.ny }])).values()];
const REG_IDS = [...new Set(AREAS.map((a) => a.mid))];
const WRN_TTL = 30 * 60e3; // 특보는 30분마다 다시 확인
const MID_TTL = 3 * 3600e3;

type Run<T> = { issued_at: string; fetched_at: string; payload: T };
const db = () => createSupabaseAdminClient();
/** 수집 기록. 저장소가 없어도 멈추지 않는다 */
const record = (r: Parameters<typeof recordCollectionRun>[0]) => recordCollectionRun(r).catch(() => {});

async function latestRun<T>(service: "vilage" | "mid" | "wrn"): Promise<Run<T> | null> {
  const { data, error } = await db()
    .from("weather_forecast_runs")
    .select("issued_at, fetched_at, payload")
    .eq("service", service)
    .eq("success", true)
    .order("issued_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Run<T> | null) ?? null;
}
async function lastSuccessAt(): Promise<string | null> {
  try {
    const { data } = await db().from("weather_forecast_runs").select("fetched_at").eq("service", "vilage").eq("success", true).order("fetched_at", { ascending: false }).limit(1).maybeSingle();
    return (data?.fetched_at as string | undefined) ?? null;
  } catch {
    return null;
  }
}
async function saveRun(service: "vilage" | "mid" | "wrn", issuedAt: string, ok: boolean, payload: unknown, error?: string, refresh = false) {
  try {
    // 같은 서비스+발표 시각이 이미 있으면 그대로 둔다(동시에 두 번 불러도 한 줄)
    // refresh: 같은 발표분을 다시 받았으면 내용과 받은 때(fetched_at)를 새로 적는다.
    //   중기예보는 받은 때로 3시간을 재므로, 이것을 안 하면 3시간 뒤부터 화면을 새로 읽을 때마다 다시 부른다 (2026-12-08 하루 한도 초과 원인)
    const row = { service, issued_at: issuedAt, success: ok, payload: ok ? payload : null, error: error ?? null, ...(refresh ? { fetched_at: new Date().toISOString() } : {}) };
    await db().from("weather_forecast_runs").upsert(row, { onConflict: "service,issued_at", ignoreDuplicates: ok && !refresh });
  } catch {}
}

/** 기상청 하루 요청 한도 초과(공공데이터포털 코드 22, HTTP 429) */
const isQuotaError = (msg: string) => /오류 22\b|요청제한|HTTP 429/.test(msg);
const RETRY_AFTER_FAIL = 30 * 60e3;
/**
 * 바로 전 시도가 실패였으면 쉬는 중인지. 실패 뒤 30분은 다시 부르지 않고, 하루 한도 초과면 그날 자정(서울)까지 부르지 않는다.
 * 쉬지 않으면 화면이 몇 초마다 상태를 새로 읽을 때마다 기상청을 다시 부른다.
 */
async function resting(source: "kma-mid" | "kma-wrn", now: Date): Promise<boolean> {
  try {
    const { data } = await db().from("collection_runs").select("started_at, success, error").eq("source", source).order("started_at", { ascending: false }).limit(1).maybeSingle();
    if (!data || data.success) return false;
    const at = new Date(data.started_at as string);
    if (isQuotaError(String(data.error ?? ""))) return kst(at).ymd === kst(now).ymd;
    return now.getTime() - at.getTime() < RETRY_AFTER_FAIL;
  } catch {
    return false;
  }
}
const ZONE = new Map(WRN_ZONES.map((z) => [z.code, z]));
async function saveWarnings(part: WrnPart) {
  const rows = snowWarnings(part.items).map((w) => {
    const z = ZONE.get(w.areaCode);
    return { area_code: w.areaCode, area_name: w.areaName, region_keys: z?.keys ?? [], sigungu: z?.note === "check" ? null : (z?.sigungu ?? null), level: w.level, status: w.status, issued_at: w.issuedAt, effective_at: w.effectiveAt };
  });
  if (!rows.length) return;
  try {
    await db().from("weather_warnings").upsert(rows, { onConflict: "area_code,level,status,issued_at", ignoreDuplicates: true });
  } catch {}
}

/** 한 서버 안에서 같은 순간에 여러 번 기상청을 부르지 않게 */
let inflight: Promise<Forecast> | null = null;

export async function loadForecast(opts: { sample: boolean; allowFetch: boolean; now?: Date }): Promise<{ forecast: Forecast; db: boolean }> {
  const now = opts.now ?? new Date();
  if (opts.sample || !kmaConfigured()) {
    const f = await fromAdapter(true, now);
    f.lastSuccessAt = await lastSuccessAt();
    if (!opts.sample) f.error = "기상청 인증키가 없습니다 (.env.local의 KMA_VILAGE_FCST_KEY)";
    return { forecast: f, db: true };
  }
  if (!inflight) inflight = loadReal(opts.allowFetch, now).finally(() => (inflight = null));
  try {
    return { forecast: await inflight, db: true };
  } catch (e) {
    // DB도 기상청도 안 되면 샘플
    const f = await fromAdapter(true, now);
    f.error = `예보를 불러오지 못했습니다: ${(e as Error).message}`;
    return { forecast: f, db: false };
  }
}

async function loadReal(allowFetch: boolean, now: Date): Promise<Forecast> {
  const adapter = getForecastAdapter();
  const req: FetchRequest = { grids: GRIDS, regIds: REG_IDS, now };
  const expected = latestVilageBase(now);
  let error: string | null = null;

  /* 단기예보 */
  let v = await latestRun<VilagePart>("vilage").catch(() => null);
  if ((!v || v.issued_at < expected) && allowFetch) {
    const started = new Date();
    try {
      const part = await adapter.fetchVilage(req);
      await saveRun("vilage", part.issuedAt, true, part);
      await record({ source: "kma-vilage", startedAt: started, success: true, itemCount: Object.keys(part.grids).length, note: part.failed.length ? `격자 ${part.failed.length}곳 실패` : undefined });
      v = { issued_at: part.issuedAt, fetched_at: new Date().toISOString(), payload: part };
    } catch (e) {
      error = (e as Error).message;
      await saveRun("vilage", expected, false, null, error);
      await record({ source: "kma-vilage", startedAt: started, success: false, error });
    }
  }
  if (!v) throw new Error(error ?? "저장된 단기예보가 없습니다");

  /* 중기예보 */
  let m = await latestRun<MidPart>("mid").catch(() => null);
  if ((!m || now.getTime() - new Date(m.fetched_at).getTime() > MID_TTL) && allowFetch && !(await resting("kma-mid", now))) {
    const started = new Date();
    try {
      const part = await adapter.fetchMid(req);
      if (part) {
        await saveRun("mid", part.tmFc, true, part, undefined, true);
        m = { issued_at: part.tmFc, fetched_at: new Date().toISOString(), payload: part };
      }
      await record({ source: "kma-mid", startedAt: started, success: true, itemCount: part ? Object.keys(part.items).length : 0, note: part ? undefined : "중기예보 자료 없음" });
    } catch (e) {
      await record({ source: "kma-mid", startedAt: started, success: false, error: (e as Error).message });
    }
  }

  /* 기상특보 */
  let w = await latestRun<WrnPart>("wrn").catch(() => null);
  if ((!w || now.getTime() - new Date(w.fetched_at).getTime() > WRN_TTL) && allowFetch && !(await resting("kma-wrn", now))) {
    const started = new Date();
    try {
      const part = await adapter.fetchWarnings(req);
      // 특보는 발표 시각이 따로 없어, 조회한 30분 단위 시각으로 한 줄씩 남긴다
      const k = kst(now),
        bucket = `${k.ymd}${String(k.h).padStart(2, "0")}${k.mi < 30 ? "00" : "30"}`;
      await saveRun("wrn", bucket, true, part);
      await saveWarnings(part);
      await record({ source: "kma-wrn", startedAt: started, success: true, itemCount: part.items.length });
      w = { issued_at: bucket, fetched_at: new Date().toISOString(), payload: part };
    } catch (e) {
      error = error ?? (e as Error).message;
      await record({ source: "kma-wrn", startedAt: started, success: false, error: (e as Error).message });
    }
  }

  const day0 = kst(now).ymd;
  // 저장된 단기예보가 어제 발표면 칸 위치를 오늘 기준으로 옮긴다
  const shift = (cells: Cell[]) => {
    const d = Math.round((Date.UTC(+day0.slice(0, 4), +day0.slice(4, 6) - 1, +day0.slice(6, 8)) - Date.UTC(+v!.payload.day0.slice(0, 4), +v!.payload.day0.slice(4, 6) - 1, +v!.payload.day0.slice(6, 8))) / 864e5);
    return d <= 0 ? cells : [...cells.slice(d * 2), ...Array.from({ length: d * 2 }, () => ({ p: 0, pAll: 0, pty: 0, sno: null, src: null }) as Cell)];
  };
  const grids = Object.fromEntries(Object.entries(v.payload.grids).map(([g, c]) => [g, shift(c)]));
  const mid = m ? Object.fromEntries(Object.entries(m.payload.items).map(([reg, it]) => [reg, midToHalfDays(it, m!.payload.tmFc, day0)])) : {};
  return {
    source: "kma",
    issuedAt: v.payload.issuedAt,
    issuedLabel: issuedLabel(v.payload.issuedAt),
    day0,
    days: makeDays(day0),
    grids,
    mid,
    midTmFc: m?.payload.tmFc ?? null,
    warnings: w ? snowWarnings(w.payload.items) : [],
    wrnCheckedAt: w?.payload.checkedAt ?? null,
    lastSuccessAt: v.fetched_at,
    error: error ?? (v.issued_at < expected ? `최신 발표(${issuedLabel(expected)})를 아직 받지 못했습니다` : null),
  };
}

/** 어댑터에서 바로 (샘플 모드) */
async function fromAdapter(sample: boolean, now: Date): Promise<Forecast> {
  const a = getForecastAdapter({ sample });
  const req: FetchRequest = { grids: GRIDS, regIds: REG_IDS, now };
  const [v, m, w] = await Promise.all([a.fetchVilage(req), a.fetchMid(req), a.fetchWarnings(req)]);
  return {
    source: "sample",
    issuedAt: v.issuedAt,
    issuedLabel: issuedLabel(v.issuedAt),
    day0: v.day0,
    days: makeDays(v.day0),
    grids: v.grids,
    mid: m ? Object.fromEntries(Object.entries(m.items).map(([reg, it]) => [reg, midToHalfDays(it, m.tmFc, v.day0)])) : {},
    midTmFc: m?.tmFc ?? null,
    warnings: snowWarnings(w.items),
    wrnCheckedAt: w.checkedAt,
    lastSuccessAt: null,
    error: null,
  };
}
