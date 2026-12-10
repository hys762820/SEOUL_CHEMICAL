// 기업 공시 정보(quote_companies, DART)를 받아 두고, 번호로 회사를 찾는 서버 전용 함수.
// 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다. 아파트 공공자료(_lib/apartments.ts)와 같은 방식이다.
//
// 받는 순서(한 번 부를 때 정해진 시간만 일하고, 남으면 다음 번에 이어 받는다):
//   1) 고유번호 목록: 표가 비었거나 마지막으로 받은 지 30일이 지났으면 전체 목록(약 12만 곳, zip 하나)을 받는다. 이번 실행은 여기서 끝낸다.
//   2) 기업개황: 상장사부터, 아직 안 받았거나 30일이 지난 회사를 한 곳씩 받는다(부르는 쪽이 정한 간격).
//      OpenDART 는 하루 약 2만 번까지라 상장사(약 4천 곳)는 첫날, 나머지는 며칠에 나눠 받는다.
// 실행할 때마다 collection_runs 에 남긴다(출처 'quote-companies'). 실패해도 남긴다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { getCompanySource, type CorpInfo } from "../_adapters/companies";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { nextStep, resumeAtText, type ApartmentProgress, type SyncResult } from "./apartments";
import { companyCandidate, type CompanyRow } from "./company-candidate";

export const COMPANY_SOURCE = "quote-companies";

const DAY = 24 * 60 * 60 * 1000;
/** 이보다 오래된 목록 · 기업개황은 다시 받는다 */
const REFRESH_AFTER_MS = 30 * DAY;
/** 목록을 한 번에 저장하는 줄 수 */
const LIST_BATCH = 5000;
/** 한 곳에 쓰는 최소 시간. 아파트 공공자료와 같게 1초(OpenDART 는 과하게 부르면 하루 막힐 수 있어 서두르지 않는다) */
export const COMPANY_GAP_MS = 1000;
const RETRIES = 3;
/** 한 번 부를 때 일하는 시간(라우트 제한 60초 안) */
const DEFAULT_BUDGET_MS = 40_000;

export type CompanyProgress = {
  isSample: boolean;
  /** 표에 있는 회사 수 */
  total: number;
  /** 기업개황을 받은 회사 수 */
  fetched: number;
  /** 전화 또는 팩스가 있는 회사 수 */
  withPhone: number;
  /** 기업개황을 마지막으로 받은 때(ISO). 없으면 null */
  lastFetchedAt: string | null;
  /** 상장사 수와 그중 받은 수(상장사부터 받는다) */
  listedTotal: number;
  listedFetched: number;
};

/** 받기 결과(아파트와 같은 모양 + 상장사 진행) */
export type CompanySyncResult = CompanyProgress & Omit<SyncResult, keyof ApartmentProgress>;

type Db = ReturnType<typeof createSupabaseAdminClient>;

function fail(what: string, message: string): never {
  throw new Error(`${what} 실패: ${message}`);
}

export async function getCompanyProgress(): Promise<CompanyProgress> {
  const db = createSupabaseAdminClient();
  const head = { count: "exact" as const, head: true };
  // 표 전체(약 12만 줄)를 한꺼번에 세면 시간 초과로 실패할 때가 있어(2026-12-08), 전체 = 받은 곳 + 안 받은 곳(둘 다 색인으로 셈)
  const [unfetched, fetched, withPhone, last, listedTotal, listedFetched] = await Promise.all([
    db.from("quote_companies").select("corp_code", head).is("info_fetched_at", null),
    db.from("quote_companies").select("corp_code", head).not("info_fetched_at", "is", null),
    db.from("quote_companies").select("corp_code", head).or("tel_digits.not.is.null,fax_digits.not.is.null"),
    db.from("quote_companies").select("info_fetched_at").not("info_fetched_at", "is", null).order("info_fetched_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("quote_companies").select("corp_code", head).not("stock_code", "is", null),
    db.from("quote_companies").select("corp_code", head).not("stock_code", "is", null).not("info_fetched_at", "is", null),
  ]);
  for (const r of [unfetched, fetched, withPhone, last, listedTotal, listedFetched]) if (r.error) fail("기업 자료 현황", r.error.message || "시간 초과");
  return {
    isSample: getCompanySource().isSample,
    total: (unfetched.count ?? 0) + (fetched.count ?? 0),
    fetched: fetched.count ?? 0,
    withPhone: withPhone.count ?? 0,
    lastFetchedAt: (last.data?.info_fetched_at as string | undefined) ?? null,
    listedTotal: listedTotal.count ?? 0,
    listedFetched: listedFetched.count ?? 0,
  };
}

async function listIsStale(db: Db, now: number): Promise<boolean> {
  const { data, error } = await db.from("quote_companies").select("listed_at").order("listed_at", { ascending: false }).limit(1).maybeSingle();
  if (error) fail("기업 목록 확인", error.message);
  return !data || now - new Date(data.listed_at as string).getTime() > REFRESH_AFTER_MS;
}

async function refreshList(db: Db): Promise<number> {
  const items = await getCompanySource().list();
  const listedAt = new Date().toISOString();
  for (let i = 0; i < items.length; i += LIST_BATCH) {
    const rows = items.slice(i, i + LIST_BATCH).map((c) => ({ corp_code: c.corpCode, name: c.name, stock_code: c.stockCode || null, listed_at: listedAt }));
    const { error } = await db.from("quote_companies").upsert(rows, { onConflict: "corp_code" });
    if (error) fail("기업 목록 저장", error.message);
  }
  return items.length;
}

/** 기업개황을 받을 회사: 상장사 먼저, 그 안에서 안 받은 것 → 오래된 것 */
async function nextCodes(db: Db, now: number, limit: number): Promise<{ corp_code: string; name: string }[]> {
  const old = new Date(now - REFRESH_AFTER_MS).toISOString();
  for (const listedOnly of [true, false]) {
    let query = db.from("quote_companies").select("corp_code, name").or(`info_fetched_at.is.null,info_fetched_at.lt.${old}`);
    if (listedOnly) query = query.not("stock_code", "is", null);
    const { data, error } = await query.order("info_fetched_at", { ascending: true, nullsFirst: true }).limit(limit);
    if (error) fail("받을 회사 찾기", error.message);
    if (data && data.length > 0) return data as { corp_code: string; name: string }[];
  }
  return [];
}

/** 다시 부르면 안 되는 오류: 키 문제(010 · 011 · 012 · 901), 하루 한도(020 · 021) */
const FATAL = /DART 오류: (010|011|012|020|021|901)\b/;
const DAILY_LIMIT = /DART 오류: (020|021)\b/;
/** 키 문제(사람이 고쳐야 함). 이것만 이어 받지 않는다 */
const KEY_ERROR = /DART 오류: (010|011|012|901)\b/;

/** 막힘(잠깐 연결이 안 됨). 이번 실행을 멈추고 1분쯤 뒤에 이어 받는다 */
class BlockedError extends Error {}

/** 정상인 걸 아는 회사(DART 안내의 예시 고유번호). 오류가 회사 탓인지 DART 가 막은 탓인지 가린다 */
const HEALTH_CODE = "00126380";

export async function syncCompanies(gapMs = COMPANY_GAP_MS, budgetMs = DEFAULT_BUDGET_MS): Promise<CompanySyncResult> {
  const gap = Math.min(3000, Math.max(COMPANY_GAP_MS, Math.round(gapMs) || COMPANY_GAP_MS));
  const startedAt = new Date();
  const deadline = startedAt.getTime() + budgetMs;
  const db = createSupabaseAdminClient();
  const source = getCompanySource();
  let done = 0;
  let skipped = 0;
  let listed = 0;
  let error = "";
  let blocked = false;

  let pending: ReturnType<typeof toRow>[] = [];
  const flush = async () => {
    if (pending.length === 0) return;
    const rows = pending;
    pending = [];
    const saved = await db.from("quote_companies").upsert(rows, { onConflict: "corp_code" });
    if (saved.error) fail("기업개황 저장", saved.error.message);
    done += rows.length;
  };

  try {
    // 목록(약 12만 곳)을 받은 실행은 저장에 시간이 걸려 기업개황은 다음 번부터 받는다
    if (await listIsStale(db, startedAt.getTime())) listed = await refreshList(db);
    else {
      outer: while (Date.now() < deadline) {
        const codes = await nextCodes(db, startedAt.getTime(), 300);
        if (codes.length === 0) break;
        for (const c of codes) {
          if (Date.now() >= deadline) break outer;
          const began = Date.now();
          const info = await infoWithRetry(source, c.corp_code);
          if (info === "skip") skipped += 1;
          pending.push(toRow(c, info === "skip" ? null : info, new Date().toISOString()));
          if (pending.length >= 60) await flush();
          const rest = gap - (Date.now() - began);
          if (rest > 0) await sleep(rest);
        }
        await flush();
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    blocked = e instanceof BlockedError;
    console.error("[quote] 기업 자료 받기 실패:", error);
  }
  try {
    await flush();
  } catch (e) {
    error ||= e instanceof Error ? e.message : String(e);
  }

  // 현황을 한 번 못 읽으면 한 번 더. 그래도 못 읽으면 '다 받음'으로 보지 않고 이어 받게 한다(2026-12-08: 현황 실패를 '남은 0곳'으로 읽어 멈춘 일)
  const progress = await getCompanyProgress().catch(() => getCompanyProgress().catch(() => null));
  const remaining = progress ? progress.total - progress.fetched : 0;
  await recordCollectionRun({
    source: COMPANY_SOURCE,
    startedAt,
    success: !error,
    error: error || undefined,
    itemCount: done,
    note: [source.isSample ? "샘플 구현으로 실행" : "", listed ? `목록 ${listed}곳 받음` : "", skipped ? `오류로 건너뜀 ${skipped}곳` : ""].filter(Boolean).join(", ") || undefined,
  });

  const base: CompanyProgress = progress ?? { isSample: source.isSample, total: 0, fetched: 0, withPhone: 0, lastFetchedAt: null, listedTotal: 0, listedFetched: 0 };
  // 키 문제만 멈추고, 하루 한도는 다음 날 0시 10분에, 막힘 · 그 밖의 오류는 1분 뒤에 화면이 다시 부른다
  const step = nextStep(error, KEY_ERROR, DAILY_LIMIT);
  return {
    ...base,
    ok: !error,
    done,
    more: !step.stop && (listed > 0 || remaining > 0 || !progress || !!error),
    blocked,
    waitMs: step.waitMs,
    message: step.dailyLimit
      ? `${done.toLocaleString()}곳 받음. 오늘 받을 수 있는 횟수(약 2만 번)를 다 써서 ${resumeAtText(step.waitMs)}에 이어 받습니다(${remaining.toLocaleString()}곳 남음, 창을 열어 두세요)`
      : listed
        ? `회사 목록 ${listed.toLocaleString()}곳을 받았습니다. 이어서 상장사부터 연락처를 받습니다`
        : blocked
          ? `${done.toLocaleString()}곳 받음. DART 가 잠시 응답하지 않아 1분 뒤 다시 시도합니다(${remaining.toLocaleString()}곳 남음)`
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

async function infoWithRetry(source: ReturnType<typeof getCompanySource>, corpCode: string): Promise<CorpInfo | null | "skip"> {
  let last = "";
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      return await source.info(corpCode);
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
      if (FATAL.test(last)) throw error;
      await sleep(1000 * (attempt + 1) + Math.random() * 300);
    }
  }
  if (source.isSample) return "skip";
  const healthy = await source.info(HEALTH_CODE).then(() => true, () => false);
  if (!healthy) throw new BlockedError(`DART 가 잠시 응답하지 않음(${last})`);
  console.warn(`[quote] 기업개황 건너뜀 ${corpCode}: ${last}`);
  return "skip";
}

function toRow(c: { corp_code: string; name: string }, info: CorpInfo | null, fetchedAt: string) {
  return {
    corp_code: c.corp_code,
    name: info?.name || c.name,
    address: info?.address || null,
    tel: info?.tel || null,
    fax: info?.fax || null,
    info_fetched_at: fetchedAt,
  };
}

/** 번호(숫자만)가 본사 대표 전화 또는 팩스와 같은 회사 */
export async function findCompaniesByPhone(digits: string): Promise<PhoneCandidate[]> {
  if (!/^\d{8,12}$/.test(digits)) return [];
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("quote_companies")
    .select("corp_code, name, address, tel, fax, tel_digits, fax_digits")
    .or(`tel_digits.eq.${digits},fax_digits.eq.${digits}`)
    .limit(5);
  if (error) fail("기업 번호 찾기", error.message);
  return ((data ?? []) as CompanyRow[]).map((row) => companyCandidate(row, digits));
}
