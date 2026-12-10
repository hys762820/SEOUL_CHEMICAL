// 공동주택(아파트) 공공자료(quote_apartments)를 받아 두고, 번호로 단지를 찾는 서버 전용 함수.
// 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.
//
// 받는 순서(한 번 부를 때 정해진 시간만 일하고, 남으면 다음 번에 이어 받는다):
//   1) 단지 목록: 표가 비었거나 마지막으로 받은 지 30일이 지났으면 전국 목록(약 2만 2천 곳, 1,000곳씩)을 다시 받는다.
//   2) 기본 정보: 아직 안 받았거나 30일이 지난 단지부터 단지마다 1번씩 받는다(한 곳씩, 부르는 쪽이 정한 간격. 막히면 화면이 간격을 늘린다).
// 실행할 때마다 collection_runs 에 남긴다(출처 'quote-apartments'). 실패해도 남긴다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { getApartmentSource, type AptInfo } from "../_adapters/apartments";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { apartmentCandidate, type AptRow } from "./apartment-candidate";

export const APARTMENT_SOURCE = "quote-apartments";

const DAY = 24 * 60 * 60 * 1000;
/** 이보다 오래된 목록 · 기본 정보는 다시 받는다 */
const REFRESH_AFTER_MS = 30 * DAY;
const LIST_ROWS = 1000;
const CONCURRENCY = 1;
/**
 * 한 곳에 쓰는 최소 시간(기본값). 부르는 쪽이 gapMs 로 바꾼다: 막히면 늘리고, 잘 되면 줄인다.
 * 2026-12-07 실측: 1초 간격으로 400번 이어서 모두 성공, 0.8초 간격은 몇 분 만에 막힘. 초당 3번 이상은 수십 번 만에 막혔고, 막히면 약 4분 반 동안 모든 호출이 안 된다.
 */
export const DEFAULT_GAP_MS = 1000;
export const MIN_GAP_MS = 1000;
export const MAX_GAP_MS = 3000;
/** 잠깐 생긴 오류면 다시 부르는 횟수 */
const RETRIES = 3;
/** 한 번 부를 때 일하는 시간(라우트 제한 60초 안) */
const DEFAULT_BUDGET_MS = 40_000;

export type ApartmentProgress = {
  isSample: boolean;
  /** 표에 있는 단지 수 */
  total: number;
  /** 기본 정보를 받은 단지 수 */
  fetched: number;
  /** 전화 또는 팩스가 있는 단지 수 */
  withPhone: number;
  /** 기본 정보를 마지막으로 받은 때(ISO). 없으면 null */
  lastFetchedAt: string | null;
};

export type SyncResult = ApartmentProgress & {
  ok: boolean;
  /** 이번에 받은 단지 수 */
  done: number;
  /** 아직 받을 것이 남았으면 true(다시 부르면 이어 받는다) */
  more: boolean;
  /** 포털이 잠시 막아 멈췄으면 true. 5분쯤 뒤에 다시 부르면 이어 받는다 */
  blocked: boolean;
  /** 다음에 부르기 전에 쉴 시간(밀리초). 막힘 · 잠깐 난 오류는 1분, 하루 한도는 다음 날(서울) 0시 10분까지 */
  waitMs: number;
  message: string;
};

/** 잠깐 난 오류(막힘 · DB 시간 초과 등) 뒤 다시 부르기까지 쉬는 시간 */
export const RETRY_WAIT_MS = 60_000;

/** 지금부터 다음 날 서울 0시 10분까지(하루 한도가 풀린 뒤 이어 받는다) */
export function msUntilNextSeoulDay(now = Date.now()): number {
  const seoul = new Date(now + 9 * 60 * 60 * 1000);
  const at = (days: number) => Date.UTC(seoul.getUTCFullYear(), seoul.getUTCMonth(), seoul.getUTCDate() + days, 0, 10) - 9 * 60 * 60 * 1000;
  // 0시 10분 전이면 오늘 0시 10분
  return (at(0) > now ? at(0) : at(1)) - now;
}

/** 오류를 '키 문제(멈춤)' · '하루 한도(내일 이어 받기)' · '그 밖(1분 뒤 다시)'으로 나눈다 */
export function nextStep(error: string, keyError: RegExp, dailyLimit: RegExp): { stop: boolean; dailyLimit: boolean; waitMs: number } {
  if (!error) return { stop: false, dailyLimit: false, waitMs: 0 };
  if (keyError.test(error)) return { stop: true, dailyLimit: false, waitMs: 0 };
  if (dailyLimit.test(error)) return { stop: false, dailyLimit: true, waitMs: msUntilNextSeoulDay() };
  return { stop: false, dailyLimit: false, waitMs: RETRY_WAIT_MS };
}

/** 쉬고 나서 다시 받을 때(서울 시각, 예: 12. 10. 오전 12:10) */
export function resumeAtText(waitMs: number): string {
  return new Date(Date.now() + waitMs).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

type Db = ReturnType<typeof createSupabaseAdminClient>;

function fail(what: string, message: string): never {
  throw new Error(`${what} 실패: ${message}`);
}

export async function getApartmentProgress(): Promise<ApartmentProgress> {
  const db = createSupabaseAdminClient();
  const head = { count: "exact" as const, head: true };
  const [total, fetched, withPhone, last] = await Promise.all([
    db.from("quote_apartments").select("kapt_code", head),
    db.from("quote_apartments").select("kapt_code", head).not("info_fetched_at", "is", null),
    db.from("quote_apartments").select("kapt_code", head).or("tel_digits.not.is.null,fax_digits.not.is.null"),
    db.from("quote_apartments").select("info_fetched_at").not("info_fetched_at", "is", null).order("info_fetched_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  for (const r of [total, fetched, withPhone, last]) if (r.error) fail("아파트 자료 현황", r.error.message);
  return {
    isSample: getApartmentSource().isSample,
    total: total.count ?? 0,
    fetched: fetched.count ?? 0,
    withPhone: withPhone.count ?? 0,
    lastFetchedAt: (last.data?.info_fetched_at as string | undefined) ?? null,
  };
}

/** 목록을 다시 받아야 하나: 표가 비었거나 가장 최근에 목록에서 본 때가 30일 지남 */
async function listIsStale(db: Db, now: number): Promise<boolean> {
  const { data, error } = await db.from("quote_apartments").select("listed_at").order("listed_at", { ascending: false }).limit(1).maybeSingle();
  if (error) fail("아파트 목록 확인", error.message);
  return !data || now - new Date(data.listed_at as string).getTime() > REFRESH_AFTER_MS;
}

async function refreshList(db: Db): Promise<number> {
  const source = getApartmentSource();
  const listedAt = new Date().toISOString();
  let saved = 0;
  for (let page = 1; ; page++) {
    const { items, total } = await source.listPage(page, LIST_ROWS);
    if (items.length > 0) {
      const { error } = await db.from("quote_apartments").upsert(
        items.map((i) => ({ kapt_code: i.kaptCode, name: i.name, sido: i.sido || null, sigungu: i.sigungu || null, dong: i.dong || null, bjd_code: i.bjdCode || null, listed_at: listedAt })),
        { onConflict: "kapt_code" },
      );
      if (error) fail("아파트 목록 저장", error.message);
      saved += items.length;
    }
    if (items.length < LIST_ROWS || page * LIST_ROWS >= total) break;
  }
  return saved;
}

/** 먼저 받는 지역(회사가 경기 시흥이라 수도권부터, 2026-12-07 담당자) */
const FIRST_SIDO = ["경기도", "서울특별시", "인천광역시"];

/** 기본 정보를 받을 단지: 수도권 먼저, 그 안에서 안 받은 것 → 오래된 것 */
async function nextCodes(db: Db, now: number, limit: number): Promise<{ kapt_code: string; name: string }[]> {
  const old = new Date(now - REFRESH_AFTER_MS).toISOString();
  for (const first of [true, false]) {
    let query = db.from("quote_apartments").select("kapt_code, name").or(`info_fetched_at.is.null,info_fetched_at.lt.${old}`);
    if (first) query = query.in("sido", FIRST_SIDO);
    const { data, error } = await query.order("info_fetched_at", { ascending: true, nullsFirst: true }).limit(limit);
    if (error) fail("받을 단지 찾기", error.message);
    if (data && data.length > 0) return data as { kapt_code: string; name: string }[];
  }
  return [];
}

/**
 * 정해진 시간 동안 아파트 자료를 받아 표에 넣는다. 남은 것은 다음 번에 이어 받는다.
 * 한도 초과 등 API 오류가 나면 거기서 멈추고 받은 데까지는 남긴다.
 */
export async function syncApartments(gapMs = DEFAULT_GAP_MS, budgetMs = DEFAULT_BUDGET_MS): Promise<SyncResult> {
  const gap = Math.min(MAX_GAP_MS, Math.max(MIN_GAP_MS, Math.round(gapMs) || DEFAULT_GAP_MS));
  const startedAt = new Date();
  const deadline = startedAt.getTime() + budgetMs;
  const db = createSupabaseAdminClient();
  const source = getApartmentSource();
  let done = 0;
  let skipped = 0;
  let listed = 0;
  let error = "";
  let blocked = false;

  // 받은 줄은 모아 두었다가 한꺼번에 저장한다(멈추거나 실패해도 받은 데까지는 저장)
  let pending: ReturnType<typeof toRow>[] = [];
  const flush = async () => {
    if (pending.length === 0) return;
    const rows = pending;
    pending = [];
    const saved = await db.from("quote_apartments").upsert(rows, { onConflict: "kapt_code" });
    if (saved.error) fail("아파트 기본 정보 저장", saved.error.message);
    done += rows.length;
  };

  try {
    if (await listIsStale(db, startedAt.getTime())) listed = await refreshList(db);

    outer: while (Date.now() < deadline) {
      const codes = await nextCodes(db, startedAt.getTime(), 300);
      if (codes.length === 0) break;
      for (let i = 0; i < codes.length; i += CONCURRENCY) {
        if (Date.now() >= deadline) break outer;
        const chunk = codes.slice(i, i + CONCURRENCY);
        const chunkStarted = Date.now();
        const infos = await Promise.all(chunk.map((c) => infoWithRetry(source, c.kapt_code)));
        const fetchedAt = new Date().toISOString();
        skipped += infos.filter((i) => i === "skip").length;
        // 건너뛴 단지도 받은 때를 적어 다음 갱신(30일 뒤)에 다시 받는다
        pending.push(...chunk.map((c, j) => toRow(c, infos[j] === "skip" ? null : (infos[j] as AptInfo | null), fetchedAt)));
        if (pending.length >= 60) await flush();
        const rest = gap - (Date.now() - chunkStarted);
        if (rest > 0) await sleep(rest);
      }
      // 다음 단지를 고르기 전에 저장해 같은 단지를 다시 받지 않게 한다
      await flush();
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    blocked = e instanceof BlockedError;
    console.error("[quote] 아파트 자료 받기 실패:", error);
  }
  try {
    await flush();
  } catch (e) {
    error ||= e instanceof Error ? e.message : String(e);
  }

  // 현황을 못 읽으면 한 번 더. 그래도 못 읽으면 '다 받음'으로 보지 않는다(기업 자료에서 생긴 일, 2026-12-08)
  const progress = await getApartmentProgress().catch(() => getApartmentProgress().catch(() => null));
  const remaining = progress ? progress.total - progress.fetched : 0;
  await recordCollectionRun({
    source: APARTMENT_SOURCE,
    startedAt,
    success: !error,
    error: error || undefined,
    itemCount: done,
    note: [source.isSample ? "샘플 구현으로 실행" : "", listed ? `목록 ${listed}곳 받음` : "", skipped ? `오류로 건너뜀 ${skipped}곳` : ""].filter(Boolean).join(", ") || undefined,
  });

  const base = progress ?? { isSample: source.isSample, total: 0, fetched: 0, withPhone: 0, lastFetchedAt: null };
  // 키 문제만 멈추고, 하루 한도는 다음 날 0시 10분에, 막힘 · 그 밖의 오류는 1분 뒤에 화면이 다시 부른다
  const step = nextStep(error, KEY_ERROR, DAILY_LIMIT);
  return {
    ...base,
    ok: !error,
    done,
    more: !step.stop && (remaining > 0 || !progress || !!error),
    blocked,
    waitMs: step.waitMs,
    message: blocked
      ? `${done.toLocaleString()}곳 받음. 공공데이터포털이 잠시 막아 1분 뒤 다시 시도합니다(${remaining.toLocaleString()}곳 남음, ${error.replace(/^.*\((.*)\)$/, "$1")})`
      : step.dailyLimit
      ? `${done.toLocaleString()}곳 받음. 오늘 받을 수 있는 횟수를 다 써서 ${resumeAtText(step.waitMs)}에 이어 받습니다(${remaining.toLocaleString()}곳 남음, 창을 열어 두세요)`
      : step.stop
      ? `${done.toLocaleString()}곳 받고 멈췄습니다(인증키를 확인해 주세요): ${error}`
      : error
      ? `${done.toLocaleString()}곳 받음. 오류가 나서 1분 뒤 다시 시도합니다: ${error}`
      : !progress
        ? `${done.toLocaleString()}곳 받음. 현황을 읽지 못해 다음 번에 다시 확인합니다`
      : remaining > 0
        ? `${done.toLocaleString()}곳 받음${skipped ? `(오류로 건너뜀 ${skipped}곳)` : ""}, ${remaining.toLocaleString()}곳 남음`
        : `모두 받았습니다(${base.total.toLocaleString()}곳)`,
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 다시 부르면 안 되는 오류: 하루 한도 초과, 키 문제. 나머지(초당 한도, HTTP_ERROR, 연결 · 시간 초과)는 쉬었다 다시 부른다 */
const FATAL = /SERVICE_KEY|NOT_REGISTERED|UNREGISTERED|DEADLINE_HAS_EXPIRED|REQUESTS_EXCEEDS_ERROR(?!.*PER_SECOND)|NO_OPENAPI_SERVICE/;
/** 그중 키 문제(사람이 고쳐야 함)와 하루 한도(다음 날 풀림) */
const KEY_ERROR = /SERVICE_KEY|NOT_REGISTERED|UNREGISTERED|DEADLINE_HAS_EXPIRED|NO_OPENAPI_SERVICE/;
const DAILY_LIMIT = /REQUESTS_EXCEEDS_ERROR(?!.*PER_SECOND)/;

/** 막힘(초당 한도 · 포털 일시 차단). 이번 실행을 멈추고 5분쯤 뒤에 이어 받는다 */
export class BlockedError extends Error {}

/** 정상인 걸 아는 단지(포털 안내의 예시 단지코드). 오류가 단지 탓인지 포털이 막은 탓인지 가린다 */
const HEALTH_CODE = "A10027875";

/**
 * 잠깐 생긴 오류면 조금 쉬었다가 다시 부른다. 그래도 안 되면 예시 단지를 불러 본다:
 *   예시 단지도 안 되면 포털이 막은 것(BlockedError, 5분 뒤 이어 받기), 예시 단지는 되면 그 단지만 문제라 "skip"(30일 뒤 다시).
 * 하루 한도 · 키 문제는 그대로 던진다.
 */
async function infoWithRetry(source: ReturnType<typeof getApartmentSource>, kaptCode: string): Promise<AptInfo | null | "skip"> {
  let last = "";
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      return await source.info(kaptCode);
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
      if (!last.includes("PER_SECOND") && FATAL.test(last)) throw error;
      await sleep(1000 * (attempt + 1) + Math.random() * 300);
    }
  }
  const healthy = await source.info(HEALTH_CODE).then(() => true, () => false);
  if (!healthy) throw new BlockedError(`공공데이터포털이 잠시 막음(${last})`);
  console.warn(`[quote] 아파트 기본 정보 건너뜀 ${kaptCode}: ${last}`);
  return "skip";
}

function toRow(c: { kapt_code: string; name: string }, info: AptInfo | null, fetchedAt: string) {
  return {
    kapt_code: c.kapt_code,
    name: info?.name || c.name,
    road_address: info?.roadAddress || null,
    jibun_address: info?.jibunAddress || null,
    tel: info?.tel || null,
    fax: info?.fax || null,
    info_fetched_at: fetchedAt,
  };
}

/** 번호(숫자만)가 관리사무소 전화 또는 팩스와 같은 단지 */
export async function findApartmentsByPhone(digits: string): Promise<PhoneCandidate[]> {
  if (!/^\d{8,12}$/.test(digits)) return [];
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("quote_apartments")
    .select("kapt_code, name, sido, sigungu, dong, road_address, jibun_address, tel, fax, tel_digits, fax_digits")
    .or(`tel_digits.eq.${digits},fax_digits.eq.${digits}`)
    .limit(5);
  if (error) fail("아파트 번호 찾기", error.message);
  return ((data ?? []) as AptRow[]).map((row) => apartmentCandidate(row, digits));
}
