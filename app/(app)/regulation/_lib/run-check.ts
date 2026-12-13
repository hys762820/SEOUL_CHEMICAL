// 규제 변경 확인 실행: 새로 조회 → DB와 비교·저장 → (선택) 알림 메일 → collection_runs 기록.
// 실행 파일(run-regulation-check.mjs)과 매일 예약 실행 경로(PR에 요청할 /api/cron/regulation-check)가
// 이 함수 하나를 같이 쓴다.
//
// - dryRun: 비교만 하고 DB에 아무것도 쓰지 않는다(collection_runs도 쓰지 않는다).
// - simulate: dryRun과 같이만 쓴다. 메모리 안에서 줄 하나를 빼고, 하나의 값을 바꾸고, 가짜 줄 하나를 더한다.
// - notify: 변경 내역이 있으면 알림 메일을 보낸다. 기본은 모의 발송, REAL_SEND_ENABLED='true'이고 공용 SMTP 값이 있으면 실제 발송
//   (_adapters/email, 72단계). dryRun 이면 늘 모의 발송.
// - 키가 없어 샘플 구현으로 돌면 DB를 읽거나 쓰지 않는다.
// 로그와 결과에는 키, DB 주소 같은 비밀 값을 넣지 않는다(요청 주소는 키를 가린 것만 쓴다).

import { ABORTED_ERROR, DOMESTIC_MAIL_LIMIT_MS, DOMESTIC_STEP_LIMIT_MS, DOMESTIC_TIME_SKIP_NOTE, checkRunNote, closeStaleRuns, finishCheckRun, loadLastMail, loadToldFailures, loadMissedChanges, loadMissedNotices, startCheckRun, type MissedRow, type StepTime } from "./check-run-record";
import { NO_RECIPIENT_NOTE, planNotify, sentOutcome } from "./alert-outcome";
import { changeAlertsOff, noticeAlertsOff } from "./alert-scope";
import { getFoodAdditiveAdapter } from "../_adapters/food-additive";
import { FOOD_LABEL, FOOD_RUN_SOURCE, newFoodItemCas, runFoodStep } from "./food-additive";
import { getCustomsRequirementsAdapter } from "../_adapters/customs-requirements";
import { collectRetries } from "../_adapters/data-go-kr/common";
import type { RetryEvent } from "../_adapters/data-go-kr/common";
import { getEmailAdapter } from "../_adapters/email";
import { getKecoChemicalsAdapter } from "../_adapters/keco-chemicals";
import { getKecoGhsAdapter } from "../_adapters/keco-ghs";
import { getKoshaMsdsAdapter } from "../_adapters/kosha-msds";
import { getMofImdgAdapter } from "../_adapters/mof-imdg";
import { getNfaHazmatAdapter } from "../_adapters/nfa-hazmat";
import { recoverGazetteNotices } from "./gazette";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { alertSiteUrl, buildRegulationAlert, getAlertRecipients, lawCauseKey, seoulDate } from "./alert";
import type { ChangeRef } from "./alert";
import { NOTICES_TABLE } from "./law-notices";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseLawVersionText } from "./change-words";
import type { AlertOverseasDoc } from "./alert";
import { getAlertRecipientEmails } from "./recipients";
import type { AlertFailure } from "./alert";
import { buildChemBaseline, CHEM_SOURCE_LIST } from "./chem-baseline";
import { customsAllBlank, guardBlanks } from "./collect-guard";
import type { ChemBaseline, ChemSource } from "./chem-baseline";
import { buildCustomsBaseline } from "./customs-baseline";
import type { CustomsBaseline } from "./customs-baseline";
import { getCatalogAdapter, HS_CODE_DATASET_ID, STD_NAME_DATASET_ID } from "../_adapters/data-go-kr-catalog";
import { hsFileUnder, hsKnownCodes, hsListInfo } from "./hs-files";
import { isNewer, loadHsList } from "./hs-codes";
import { HS_UPLOAD_HINT } from "../_components/banner-rules";
import { activeCodes, alertsOffItemNos, hsCodeIssues, itemsForLookup, loadItemSettings } from "./item-settings";
import type { ItemSetting } from "./item-settings";
import { baseItemList, loadCustomItems, loadItemList } from "./item-list";
import type { ListItem } from "./item-list";
import { hsCodeChanges, hsGoneAdvice, newHsCodeChanges } from "./hs-check";
import * as check from "./regulation-check";
import type { Change, ChangeSource, CheckPlan, Fact, TableName } from "./regulation-check";
import { getLawAdapter } from "../_adapters/law-go-kr";
import { applyLawPlan, fetchLawVersions, findRevisionCause, isLawFullCheckDay, LAW_TABLE, loadLawRows, planLaws } from "./law-check";
import { koItemMentions, lawRevisionNote } from "./item-mention";
import { withLawNote } from "./law-note";
import type { RevisionCause } from "./law-check";
import { loadOverseasAlertDocs, overseasMailSince } from "./overseas-screen";
import type { DbLawRow } from "./law-check";
import { HS_TABLE_RULE, HS_TABLE_RULE_NOTICE, LAW_WATCH } from "./law-watch";
import {
  STRATEGIC_OPEN_FAIL_NOTE,
  STRATEGIC_RULE,
  STRATEGIC_RUN_SOURCE,
  loadStrategicHits,
  loadStrategicState,
  stateNote,
  strategicChanges,
  strategicDiff,
  toStrategicState,
  type StrategicState,
} from "./strategic-goods";
import { FEED_OPEN_FAIL_NOTE, FEED_RULE, FEED_TABLE_LABEL, feedChanges, feedDiff, feedItemHits, loadFeedTable } from "./feed-inspection";
import { QUOTA_TABLE_LABEL, TARIFF_QUOTA_LAW, loadQuotaHits, quotaChangeNotice, quotaRevisionDecision } from "./tariff-quota";
import { DESIGNATION_RUN_SOURCE, checkDesignations, designationNote, loadDesignationState, newDesignationChanges } from "./chem-designation";
import { loadLawItems } from "./law-items";
import { FAILURE_STREAK_ALERT, alertingStreaks, loadRecentRuns } from "./failure-streak";
import { FAILURE_NOTICE_ON } from "./failure-notice";
import { TELL_AGAIN_DAYS, failureId, failuresToTell, type ToldFailure } from "./failure-mail";
import { failureNotice, safeItem } from "./failure-cause";
import { getLawmakingAdapter, LawmakingAccessError, noticePageUrl } from "../_adapters/lawmaking";
import type { AlertLawNotice } from "./alert";
import { fetchDailyNotices, planNotices, saveNotices } from "./law-notices";
import { NOTICE_RUN_SOURCE } from "./notice-screen";
import { adNoticeMatcher, applyAntidumping, fetchAdList, loadAdItemIndex, loadAdRows, planAntidumping, readAdRates } from "./antidumping";
import { AD_RUN_SOURCE } from "./antidumping-view";
import { AssemblyStopError, getAssemblyAdapter } from "../_adapters/assembly";
import { BILL_RUN_SOURCE, DAILY_AFTER_LIMIT, applyBills, fetchBills, planBills } from "./law-bills";
import { getAgencyNoticesAdapter } from "../_adapters/agency-notices";
import { AGENCY_RUN_SOURCE, agencyDailySince, applyAgencyNotices, fetchAgencyDaily, planAgencyNotices } from "./agency-notices";
import type { RunRecord } from "./failure-streak";
import { getGazetteAdapter } from "../_adapters/gazette";
import { applyGazette, fetchGazetteDaily, gazetteDailyRange, planGazette } from "./gazette";
import { applyGazetteNotices, gazetteNoticeAlerts, planGazetteNotices } from "./gazette-notices";
import { loadSupplyAnnexHits, runSupplyWatch, supplyAnnexChanges } from "./supply-watch";
import { loadSupplyState } from "./supply-state";
import { SUPPLY_RUN_SOURCE, SUPPLY_WATCHED, supplyStateNote, type SupplyState } from "./supply-view";
import { GAZETTE_RUN_SOURCE } from "./gazette-view";
import { getMfdsBoardAdapter } from "../_adapters/mfds-board";
import { applyMfds, fetchMfdsRss, mfdsDailySince, mfdsItems, planMfds } from "./mfds-posts";
import { IMPFOOD_RUN_SOURCE, MFDS_RUN_SOURCE } from "./mfds-view";
import { getImpfoodAdapter } from "../_adapters/impfood";
import { applyImpfood, fetchImpfoodDaily, impfoodDailySince, lastSeenNote, loadLastSeen, planImpfood } from "./impfood";

export type RunOptions = {
  dryRun?: boolean;
  simulate?: boolean;
  notify?: boolean;
  /** 식품첨가물공전을 일주일 간격과 상관없이 오늘 받는다(60단계, --food-now) */
  forceFood?: boolean;
  /** 시험(dryRun만): HS 목록에서 이 코드를 메모리 안에서만 뺀 것처럼 점검한다. 파일은 바꾸지 않는다. */
  testHsMissing?: string;
  /** 시험(dryRun만): 목록을 만든 파일의 수정일을 메모리 안에서만 이 날짜로 본다. */
  testSourceModified?: string;
  /** 시험(dryRun만): 법령 비교의 "오늘"(YYYY-MM-DD)을 메모리 안에서만 이 날짜로 본다(시행 예정 판이 시행된 뒤를 흉내). */
  testToday?: string;
  log?: (line: string) => void;
  progress?: (text: string) => void; // 조회 진행 표시 (선택)
  /**
   * 112단계: 시간 상한(ms). 단계를 시작하기 전마다 보고 넘었으면 남은 단계는 "시간 부족, 다음 날 이어서"로 기록(상태 그대로).
   * 기본: 저장하는 실행(예약 경로)은 DOMESTIC_STEP_LIMIT_MS(240초), dry-run 은 없음. 손 명령(run-regulation-check.mjs)은 null(없음)을 넘긴다
   */
  timeLimitMs?: number | null;
};

export type RunResult = {
  mode: "real" | "sample";
  dryRun: boolean;
  simulate: boolean;
  lookups: {
    customs: { codes: number; rows: number; failures: number };
    A: { rows: number; failures: number };
    B: { rows: number; failures: number };
    C: { rows: number; failures: number };
    D: { rows: number; failures: number };
    E: { rows: number; failures: number };
  };
  retries: number;
  failedSources: ChangeSource[];
  tables: { table: TableName; firstRun: boolean; baselineSaved: number }[];
  changes: { total: number; added: number; removed: number; modified: number };
  dbWritten: boolean;
  notification: {
    sent: boolean;
    mode: "mock" | "real" | null;
    recipients: number;
    reason?: string; // 보내지 않은 이유
    warning?: string;
  };
  law: {
    mode: "real" | "sample";
    watched: number;
    found: number;
    failures: number;
    baselineSaved: number;
    changes: number;
    error?: string;
  };
};

const COLLECTION_SOURCE = {
  customs: "regulation-customs",
  chem: "regulation-chem",
  law: "regulation-law",
  hs: "regulation-hs", // 매일 HS 점검(UNI-PASS) — 2026-12-05(40단계)부터 남기지 않음(지난 기록 읽기용 이름)
} as const;
const TABLE_LABEL: Record<TableName, string> = {
  regulation_customs_requirements: "세관장확인",
  regulation_chem_facts: "A·B·C·D·E",
};
const CHEM_SOURCES = CHEM_SOURCE_LIST;

/**
 * 112단계: 국내 확인 묶음 기록(check-run-record.ts). 시작하자마자 collection_runs 에 regulation-check "진행 중" 한 줄을 넣고,
 * 끝나면(실패해도) 단계 시간·메일 결과·메일 줄 번호로 고친다. 300초에 잘리면 "진행 중"이 남고 다음 실행이 "중단됨(시간 초과 추정)"으로 정리한다.
 */
export async function runRegulationCheck(opts: RunOptions = {}): Promise<RunResult> {
  const log = opts.log ?? console.log;
  const startedAt = new Date();
  const rec: CheckRecorder = { startedAt, t0: Date.now(), id: null, steps: [], lanes: [], mailNote: "", mailedUpTo: null, mailedNoticesUpTo: null, toldFailures: [], extra: "" };
  const writing = !(opts.dryRun ?? false) && getCustomsRequirementsAdapter().source === "real";
  const db = writing ? createSupabaseAdminClient() : null;
  if (db) {
    try {
      const n = await closeStaleRuns(db, startedAt);
      if (n) log(`끝나지 않은 지난 국내 확인 ${n}건을 "${ABORTED_ERROR}"로 정리했습니다.`);
    } catch (e) {
      log(`지난 진행 중 기록을 정리하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`);
    }
    rec.id = await startCheckRun(db, startedAt);
  }
  try {
    const result = await runCheckBody(opts, rec);
    await endCheckRun(db, rec, null, log);
    return result;
  } catch (e) {
    await endCheckRun(db, rec, e instanceof Error ? e.message : String(e), log);
    throw e;
  }
}

type CheckRecorder = { startedAt: Date; t0: number; id: number | null; steps: StepTime[]; lanes: { name: string; seconds: number }[]; mailNote: string; mailedUpTo: number | null; mailedNoticesUpTo: number | null; toldFailures: string[]; extra: string };

const secSince = (t: number) => Math.round((Date.now() - t) / 100) / 10;

/** 113단계: 묶음 기록 note 의 단계 순서(국내 확인 예전 순서) */
const STEP_ORDER = ["세관장확인", "화학", "식품첨가물", "비교·저장", "법령", "반덤핑", "국회 법률안", "관보", "지정 고시", "식약처", "수입식품", "입법예고", "기관 공지", "메일"];
const stepOrder = (name: string) => {
  const i = STEP_ORDER.indexOf(name);
  return i < 0 ? STEP_ORDER.length : i;
};

/** 112단계: 시간 부족으로 돌리지 않은 단계의 결과(변경 없음). record 면 실행 기록에 실패 "시간 부족, 다음 날 이어서" */
function skipped<T>(record: boolean): T {
  return { mode: "real", changes: [], mailChanges: [], newNotices: [], found: 0, record, success: false, errorText: DOMESTIC_TIME_SKIP_NOTE, note: DOMESTIC_TIME_SKIP_NOTE } as unknown as T;
}

/** 112단계: 묶음 기록 닫기(dry-run 은 화면에만). fatal = 단계 밖에서 멈춘 오류 */
async function endCheckRun(db: SupabaseClient | null, rec: CheckRecorder, fatal: string | null, log: (line: string) => void): Promise<void> {
  const failed = rec.steps.filter((s) => s.failed).map((s) => s.name);
  const skippedNames = rec.steps.filter((s) => s.skipped).map((s) => s.name);
  // 113단계: 단계는 묶음이 끝난 차례가 아니라 예전 순서로, 묶음 시간도 같이
  const steps = [...rec.steps].sort((x, y) => stepOrder(x.name) - stepOrder(y.name));
  const lanes = [...rec.lanes].sort((x, y) => x.name.localeCompare(y.name));
  const note = checkRunNote({ steps, lanes, totalSeconds: secSince(rec.t0), mailNote: rec.mailNote, mailedUpTo: rec.mailedUpTo, mailedNoticesUpTo: rec.mailedNoticesUpTo, toldFailures: rec.toldFailures, extra: rec.extra });
  const error = [fatal ? `멈춤: ${fatal}` : "", failed.length ? `실패한 단계: ${failed.join(", ")}` : "", skippedNames.length ? `${DOMESTIC_TIME_SKIP_NOTE}: ${skippedNames.join(", ")}` : ""]
    .filter(Boolean)
    .join("\n");
  log("");
  log(`== 국내 확인 ${note}`);
  if (db && rec.id) await finishCheckRun(db, rec.id, { success: !error, error: error || null, note: note });
}

async function runCheckBody(opts: RunOptions, rec: CheckRecorder): Promise<RunResult> {
  const dryRun = opts.dryRun ?? false;
  const simulate = opts.simulate ?? false;
  const notify = opts.notify ?? false;
  const log = opts.log ?? console.log;
  if (simulate && !dryRun) throw new Error("simulate는 dryRun과 같이만 쓸 수 있습니다.");
  if ((opts.testHsMissing || opts.testSourceModified || opts.testToday) && !dryRun) {
    throw new Error("testHsMissing·testSourceModified·testToday는 dryRun과 같이만 쓸 수 있습니다.");
  }
  if (opts.testToday && !/^\d{4}-\d{2}-\d{2}$/.test(opts.testToday)) throw new Error("testToday 형식은 YYYY-MM-DD 입니다.");

  const startedAt = rec.startedAt;
  const customsAdapter = getCustomsRequirementsAdapter();
  const chemAdapters = {
    A: getKecoChemicalsAdapter(),
    B: getKoshaMsdsAdapter(),
    C: getNfaHazmatAdapter(),
    D: getKecoGhsAdapter(), // 유독물 GHS(42단계)
    E: getMofImdgAdapter(), // 해상 위험물 IMDG(42단계), C 의 UN 번호로
  };
  const isReal = customsAdapter.source === "real";
  log(isReal ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음 — DB를 읽거나 쓰지 않습니다");
  if (dryRun) log(simulate ? "(시험: dry-run + simulate, DB에 쓰지 않음)" : "(dry-run, DB에 쓰지 않음)");

  // ---- 0. 지금 품목 목록(기본 28종 + 추가 품목)과 품목 설정(지금 조회할 코드, 알림 꺼진 품목) ----
  const db = isReal ? createSupabaseAdminClient() : null;
  // 112단계: 시간 상한·단계 시간·단계마다 바로 기록
  const writing = Boolean(db) && !dryRun;
  const limitMs = opts.timeLimitMs === undefined ? (dryRun ? null : DOMESTIC_STEP_LIMIT_MS) : opts.timeLimitMs;
  const outOfTime = () => limitMs != null && Date.now() - rec.t0 >= limitMs;
  // 113단계: 단계가 예상 밖 오류를 던져도 그 단계만 실패로(다른 묶음·단계로 번지지 않게). lg = 그 묶음의 로그
  const step = async <T,>(name: string, run: () => Promise<T>, onSkip: () => T, ok: (r: T) => boolean, lg: (line: string) => void = log): Promise<T> => {
    if (outOfTime()) {
      rec.steps.push({ name, seconds: null, skipped: true });
      lg(`${name}: ${DOMESTIC_TIME_SKIP_NOTE}(시작부터 ${secSince(rec.t0)}초, 상한 ${(limitMs ?? 0) / 1000}초)`);
      return onSkip();
    }
    const t = Date.now();
    try {
      const r = await run();
      rec.steps.push({ name, seconds: secSince(t), failed: !ok(r) });
      return r;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      rec.steps.push({ name, seconds: secSince(t), failed: true });
      lg(`${name}: 예상 밖 오류 — ${msg}`);
      return { ...(onSkip() as object), errorText: `예상 밖 오류: ${msg}`.slice(0, 4000), note: "예상 밖 오류(다음 날 다시)" } as T;
    }
  };
  const recordStep = async (source: string, r: { record: boolean; success: boolean; errorText?: string; note: string }, itemCount: number, showDry: unknown, lg: (line: string) => void = log) => {
    if (r.record) {
      await recordCollectionRun({ source, startedAt, success: r.success, error: r.errorText, itemCount, note: r.note });
      lg(`collection_runs에 ${source} 1줄 기록했습니다.`);
    } else if (showDry) {
      lg(`  ${source}: ${r.note} (저장하지 않음)`);
    }
  };
  // 법령: 법령 표에 쓴 실행(또는 쓰려다 실패한 실행)만 regulation-law 로 기록한다. 84단계 매점매석·82단계 전략물자 상태도 이어서
  const recordLawRuns = async (law: LawStepResult, lg: (line: string) => void = log) => {
    await recordStep(COLLECTION_SOURCE.law, law, law.found, db, lg);
    if ((law.supplyState || law.supplyError) && db && !dryRun && law.mode === "real") {
      await recordCollectionRun({
        source: SUPPLY_RUN_SOURCE,
        startedAt,
        success: !law.supplyError,
        error: law.supplyError,
        itemCount: law.supplyState?.knownIds.length ?? 0,
        note: law.supplyState ? supplyStateNote(law.supplyState) : "매점매석 고시 확인 실패",
      });
      lg(`collection_runs에 ${SUPPLY_RUN_SOURCE} 1줄 기록했습니다.`);
    }
    if ((law.strategicState || law.strategicError) && db && !dryRun && law.mode === "real") {
      const st = law.strategicState;
      await recordCollectionRun({
        source: STRATEGIC_RUN_SOURCE,
        startedAt,
        success: Boolean(st) && st!.unreadable.length === 0,
        error: law.strategicError ?? (st?.unreadable.join("\n") || undefined),
        itemCount: st?.hits.length ?? 0,
        note: st ? stateNote(st) : "전략물자 별표 확인 실패",
      });
      lg(`collection_runs에 ${STRATEGIC_RUN_SOURCE} 1줄 기록했습니다.`);
    }
  };
  // 75단계: 이번 실행이 넣는 변경 내역 줄을 메일 링크에서 찾으려고, 시작할 때의 가장 큰 줄 번호를 적어 둔다(저장하는 실행만)
  const changeIdFloor = db && !dryRun ? await maxChangeId(db).catch(() => null) : null;
  // 112단계: 시작할 때 예고 표의 가장 큰 줄 번호(이번 실행이 넣는 새 예고는 이보다 커서, 놓친 예고 보충과 겹치지 않는다)
  const noticeIdFloor = db ? await maxNoticeId(db).catch(() => null) : null;
  let settings = new Map<number, ItemSetting>();
  let items: ListItem[] = baseItemList();
  if (db) {
    try {
      settings = await loadItemSettings(db);
      items = await loadItemList(db);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // 설정을 모르고 기본 코드로 비교하면 거짓 추가·삭제가 생기므로, 저장하는 실행은 멈춘다.
      if (!dryRun) {
        log(`실패: ${msg}`);
        await recordEarlyFailure(startedAt, msg);
        throw new Error(msg);
      }
      log(`주의: ${msg}. dry-run이라 items.ts 기본값으로 비교합니다.`);
    }
  }
  const lookupItems = itemsForLookup(settings, items);
  const itemLookup = check.buildItemLookup(lookupItems, items);
  const casLookup = check.buildCasLookup(items);
  const customCount = items.filter((it) => it.custom).length;
  if (customCount > 0) log(`품목: 기본 ${items.length - customCount}종 + 추가 ${customCount}종`);
  const alertsOff = alertsOffItemNos(settings);
  const changedItems = [...settings.values()].filter((s) => s.codeSlots).map((s) => s.itemNo);
  if (settings.size > 0) {
    log(
      `품목 설정: ${settings.size}개 품목` +
        (changedItems.length ? `, 코드 바꾼 품목 ${changedItems.join(", ")}번` : "") +
        (alertsOff.size ? `, 알림 꺼진 품목 ${[...alertsOff].join(", ")}번` : ""),
    );
  }

  // ---- 113단계: 사이트별 묶음을 동시에(묶음 안은 차례대로: 같은 사이트에 동시에 여러 요청을 보내지 않는다) ----
  //   A 공공데이터포털(apis.data.go.kr): 세관장확인 → 화학 → 비교·저장 → 관보 → 입법예고(관보가 넣은 예고 줄을 입법예고가 채우므로 관보 먼저). 식품첨가물(A′, 다른 사이트)은 조회와 동시에
  //   B 국가법령정보(law.go.kr): 법령 → 반덤핑 → 지정 / C 국회 / E 수입식품: 처음부터 A 와 동시에
  //   D 식약처(www.mfds.go.kr): 식약처 RSS → 기관 공지. 식약처 RSS 가 그날 법령 변경 내역·관보 예고·식품첨가물과 겹침을 보므로 법령·관보가 끝난 뒤 시작(예전 순서와 같게)
  //   묶음 B~E 의 로그는 묶음이 끝날 때 한꺼번에 찍는다(동시에 돌면 섞여 읽기 어려워서). 메일 내용은 모든 묶음이 끝난 뒤 예전과 같은 순서로 합친다
  const runLane = async <T,>(name: string, work: (lg: (line: string) => void) => Promise<T>): Promise<T> => {
    const lines: string[] = [];
    const t = Date.now();
    try {
      return await work((l) => lines.push(l));
    } finally {
      rec.lanes.push({ name, seconds: secSince(t) });
      log("");
      log(`==== 묶음 ${name} (${secSince(t)}초) ====`);
      for (const l of lines) log(l);
    }
  };
  let markLawDone: () => void = () => {};
  const lawDone = new Promise<void>((r) => (markLawDone = r));
  let markGazetteDone: () => void = () => {};
  const gazetteDone = new Promise<void>((r) => (markGazetteDone = r));
  const laneB = runLane("B 국가법령정보", async (lg) => {
    try {
      const law = await step("법령", () => runLawStep({ db, dryRun, simulate, testToday: opts.testToday, startedAt, log: lg, progress: opts.progress, items }), () => ({
        ...skipped<LawStepResult>(writing), failures: [], baselineSaved: 0, error: null,
      }), (r) => r.success, lg);
      await recordLawRuns(law, lg);
      markLawDone();
      // ---- 덤핑방지관세(국가법령정보, 28단계). 목록 2번 + 바뀐 규칙만 본문. 실패해도 계속, 연속 실패 세기에는 넣지 않는다 ----
      const ad = await step("반덤핑", () => runAntidumpingStep({ db, dryRun, startedAt, log: lg, progress: opts.progress }), () => skipped<AdStepResult>(writing), (r) => r.success, lg);
      await recordStep(AD_RUN_SOURCE, ad, ad.found, db && ad.mode === "real", lg);
      // ---- 유해화학물질 지정 고시(국가법령정보, 50단계 3). 판 검색 3번, 바뀐 날만 목록 파일. 우리 품목 지정·해제만 변경 내역·메일 ----
      const designation = await step("지정 고시", () => runDesignationStep({ db, dryRun, startedAt, log: lg, items }), () => skipped<DesignationStepResult>(writing), (r) => r.success, lg);
      await recordStep(DESIGNATION_RUN_SOURCE, designation, designation.changes.length, db, lg);
      return { law, ad, designation };
    } finally {
      markLawDone();
    }
  });
  // ---- 국회 법률안(열린국회정보, 30단계). 인증 누락과 시간 초과도 운영 기록에 남긴다 ----
  const laneC = runLane("C 국회", async (lg) => {
    const bills = await step("국회 법률안", () => runBillsStep({ db, dryRun, startedAt, log: lg, progress: opts.progress }), () => skipped<BillsStepResult>(writing), (r) => r.success, lg);
    await recordStep(BILL_RUN_SOURCE, bills, bills.found, db && bills.mode === "real", lg);
    return bills;
  });
  const laneD = runLane("D 식약처", async (lg) => {
    await Promise.all([lawDone, gazetteDone]);
    // ---- 식약처 공지·공고·국외법령 RSS(77단계). RSS 3번. 우리 품목이 제목·요약에 나온 공지·공고만 변경 내역·메일 ----
    const mfds = await step("식약처", () => runMfdsStep({ db, dryRun, startedAt, log: lg, items, progress: opts.progress }), () => skipped<MfdsStepResult>(writing), (r) => r.success, lg);
    await recordStep(MFDS_RUN_SOURCE, mfds, mfds.found, db, lg);
    // ---- 기관 누리집 행정예고(식약처·농진청·관세청, 31단계). 목록 3번 + 새로 걸린 식약처 글만 상세 ----
    const agency = await step("기관 공지", () => runAgencyNoticesStep({ db, dryRun, startedAt, log: lg, progress: opts.progress }), () => skipped<AgencyStepResult>(writing), (r) => r.success, lg);
    await recordStep(AGENCY_RUN_SOURCE, agency, agency.found, db, lg);
    return { mfds, agency };
  });
  // ---- 수입식품정보마루(78단계). 목록 4번 + 새 글 상세. 우리 품목이 제목·대상 줄·제품명에 든 글만 변경 내역·메일 ----
  const laneE = runLane("E 수입식품", async (lg) => {
    const impfood = await step("수입식품", () => runImpfoodStep({ db, dryRun, startedAt, log: lg, items, progress: opts.progress }), () => skipped<MfdsStepResult>(writing), (r) => r.success, lg);
    await recordStep(IMPFOOD_RUN_SOURCE, impfood, impfood.found, db, lg);
    return impfood;
  });
  const otherLanes = Promise.all([laneB, laneC, laneD, laneE]);
  // A 가 비교·저장에서 멈추면(failRun) 다른 묶음이 끝나고 기록을 남기기를 기다린 뒤 멈춘다
  const settleOtherLanes = async () => {
    markGazetteDone();
    await Promise.allSettled([otherLanes]);
  };
  const tLaneA = Date.now();

  // ---- 1. 새로 조회 (4·5단계 로직). 일시 오류는 공통 도구가 다시 시도하고, 그 기록을 모은다 ----
  // 112단계: 이 단계(조회)와 비교·저장은 중간에 끊으면 거짓 추가·삭제가 생기므로 시간 상한으로 건너뛰지 않는다(시간만 잰다)
  let tStep = Date.now();
  // 113단계: 식품첨가물공전(A′, openapi.foodsafetykorea.go.kr)은 다른 사이트라 세관장확인·화학 조회와 동시에
  const tFood = Date.now();
  const foodTask = runFoodStep({
    adapter: getFoodAdditiveAdapter(),
    db,
    items: lookupItems.map((it) => ({ no: it.no, nameKo: it.nameKo, cas: it.cas })),
    casLookup,
    now: startedAt,
    today: seoulDate(startedAt),
    force: opts.forceFood,
  }).then((r) => ({ r, sec: secSince(tFood) }));
  const { result: fetched, retries } = await collectRetries(async () => {
    tStep = Date.now();
    const customs = await buildCustomsBaseline({
      adapter: customsAdapter,
      items: lookupItems,
      onCode: (code, i, total) => opts.progress?.(`세관장확인 조회 중 ${i + 1}/${total} ${code}`),
    });
    const customsSec = secSince(tStep);
    tStep = Date.now();
    const chem = await buildChemBaseline({
      adapters: chemAdapters,
      items,
      onLookup: (item, source, i, total) =>
        opts.progress?.(`화학물질 조회 중 ${i + 1}/${total} ${item.no}. ${item.nameKo} ${source}`),
    });
    return { customs, chem, customsSec, chemSec: secSince(tStep) };
  }).catch(async (e) => {
    // 113단계: 조회가 통째로 실패해 멈출 때도 다른 묶음(B~E)이 끝나고 기록을 남긴 뒤 멈춘다(식약처 묶음이 관보를 기다리다 멈추지 않게)
    await settleOtherLanes();
    throw e;
  });
  const { customs, chem } = fetched;
  rec.steps.push({ name: "세관장확인", seconds: fetched.customsSec, failed: customs.failures.length > 0 }, { name: "화학", seconds: fetched.chemSec, failed: chem.failures.length > 0 });

  let customsFacts = check.factsFromCustoms(customs, itemLookup);
  let chemFacts = check.factsFromChem(chem, casLookup);
  // F. 식품첨가물공전(60단계): 일주일에 한 번 전체를 받아 우리 품목 기준을 화학물질 표 F 줄로 더한다. 받지 않는 날·실패한 날은
  // F 를 "오늘 보지 않음"으로 두어 지난 기준을 지우지 않는다(unseenSources). 처음 받는 날은 기준만(planTable baselineOnlySources)
  opts.progress?.("식품첨가물공전 확인 중");
  const { r: food, sec: foodSec } = await foodTask;
  if (food.ran && !food.error) chemFacts = [...chemFacts, ...food.facts];
  rec.steps.push({ name: "식품첨가물", seconds: foodSec, failed: Boolean(food.ran && food.error) });
  // 식품첨가물공전(60단계): 받은 날만 기록(성공·실패). 받지 않는 날은 기록하지 않는다(일주일 간격 판단이 지난 성공 기록을 본다). 112단계: 받은 직후에 기록
  if (isReal && !dryRun && food.ran && getFoodAdditiveAdapter().source === "real") {
    await recordCollectionRun({ source: FOOD_RUN_SOURCE, startedAt, success: !food.error, error: food.error ?? undefined, itemCount: food.facts.length, note: food.note });
    log(`collection_runs에 ${FOOD_RUN_SOURCE} 1줄 기록했습니다.`);
  } else if (db) {
    log(`  ${FOOD_RUN_SOURCE}: ${food.note} (저장하지 않음)`);
  }
  // 실패한 출처(실행 결과·종료 코드). F 는 받다가 실패했을 때만 실패다: 받지 않는 날·키가 없어 건너뛴 날은 실패가 아니다(2026-12-08)
  const failedSources = new Set<ChangeSource>([
    ...(food.ran && food.error ? (["F"] as const) : []),
    ...(customs.failures.length > 0 ? (["customs"] as const) : []),
    ...chem.failures.map((f) => f.source),
  ]);
  // 오늘 보지 않은 출처(비교에서 지난 줄을 지우지 않음): 실패한 출처 + 받지 않은·건너뛴 F
  const unseenSources = new Set<ChangeSource>([...failedSources, ...(!food.ran ? (["F"] as const) : [])]);

  log("");
  log("== 조회 건수");
  log(`세관장확인: 코드 ${customs.queriedCodeCount}개 조회, 요건 ${customsFacts.length}줄, 실패 ${customs.failures.length}개`);
  for (const s of CHEM_SOURCES) {
    const n = chemFacts.filter((f) => f.source === s).length;
    const fail = chem.failures.filter((f) => f.source === s).length;
    const asked = s === "E" ? `UN 번호 있는 품목 ${chem.summaries.filter((x) => x.E !== "UN 번호 없음" && x.E !== "UN 번호 없음(MSDS)" && x.E !== "실패").length}개` : `품목 ${items.length}개`;
    log(`${s}: ${asked} 조회, ${n}줄, 실패 ${fail}개`);
  }
  log(`화학물질 API 요청: ${chem.lookupCount}번`);
  log(`F(${FOOD_LABEL}): ${food.note}`);
  log(`다시 시도: ${retries.length}회`);
  for (const r of retries) log(`  다시 시도 ${r.attempt}번째: ${r.reason}`);
  for (const f of customs.failures) log(`  실패 세관장확인 ${f.hsCode}: ${f.error}`);
  for (const f of chem.failures) log(`  실패 ${f.source} ${f.no}. ${f.nameKo}: ${f.error}`);

  // ---- 2. DB의 현재 상태 읽기 ----
  let existingCustoms: (Fact & { dbId: number; isActive: boolean })[] = [];
  let existingChem: (Fact & { dbId: number; isActive: boolean })[] = [];
  let plan: CheckPlan | null = null;

  const failRun = async (e: unknown): Promise<never> => {
    const msg = e instanceof Error ? e.message : String(e);
    log("");
    log(`실패: ${msg}`);
    if (isReal && !dryRun) {
      await recordRuns({ startedAt, customs, chem, customsFacts, chemFacts, plan, retries, dbError: msg, notifyNote: "" });
    }
    await settleOtherLanes(); // 113단계: 다른 묶음이 끝나고 기록을 남긴 뒤 멈춘다
    throw e instanceof Error ? e : new Error(msg);
  };

  if (db) {
    const missing: string[] = [];
    try {
      const c = await check.loadTable(db, "regulation_customs_requirements", itemLookup, casLookup);
      const h = await check.loadTable(db, "regulation_chem_facts", itemLookup, casLookup);
      if (c === null) missing.push("regulation_customs_requirements");
      if (h === null) missing.push("regulation_chem_facts");
      existingCustoms = c ?? [];
      existingChem = h ?? [];
    } catch (e) {
      return failRun(e);
    }
    if (missing.length > 0) {
      const msg = `표가 아직 없습니다: ${missing.join(", ")} (npm run db:apply로 표 파일을 반영해야 합니다)`;
      if (!dryRun) return failRun(new Error(msg));
      log("");
      log(`주의: ${msg}. 빈 표로 보고 비교합니다.`);
    }
  }

  // ---- 3. 시험(simulate): 메모리 안에서만 바꾼다 ----
  if (simulate) {
    // DB가 비어 있으면 지금 조회 결과를 "지난번 상태"로 삼아 비교한다.
    const asExisting = (facts: Fact[]) => facts.map((f, i) => ({ ...f, dbId: -(i + 1), isActive: true }));
    if (existingCustoms.length === 0) existingCustoms = asExisting(customsFacts);
    if (existingChem.length === 0) existingChem = asExisting(chemFacts);

    const removed = customsFacts[0];
    customsFacts = customsFacts.slice(1);
    const changedIdx = chemFacts.findIndex((f) => f.source === "A");
    chemFacts = chemFacts.map((f, i) =>
      i === changedIdx
        ? {
            ...f,
            compare: { ...f.compare, value: `${f.compare.value} (시험 변경)` },
            row: { ...f.row, value: `${f.row.value} (시험 변경)` },
          }
        : f,
    );
    const fake = check.customsFact(
      {
        hs_code: "2841610000",
        law_code: "99",
        law_name: "시험용 가짜 법령",
        agency_code: "999",
        agency_name: "시험 기관",
        document_name: "시험 서류",
        start_date: "20261130",
      },
      itemLookup,
    );
    customsFacts = [...customsFacts, fake];
    log("");
    log("== 시험용으로 바꾼 것 (메모리 안에서만)");
    if (removed) log(`뺀 줄: 세관장확인 ${removed.keyValue} ${removed.label}`);
    if (changedIdx >= 0) {
      const f = chemFacts[changedIdx];
      log(`값 바꾼 줄: ${f.source} ${f.keyValue} ${f.label}`);
    }
    log(`더한 줄: 세관장확인 ${fake.keyValue} ${fake.label}`);

    // 긴 값(120자 넘음) 하나가 바뀐 경우: 값이 가장 긴 A·B·C 줄을 골라, 메모리 안에서만
    // "지난번 값" = 원래 값 + 시험용 지난 줄, "새 값" = 원래 값 + 시험용 새 줄 두 개로 만든다(메일의 빠짐/추가 줄 확인용).
    const longIdx = chemFacts.reduce(
      (best, f, i) => (i !== changedIdx && f.compare.value.length > (chemFacts[best]?.compare.value.length ?? -1) ? i : best),
      -1,
    );
    if (longIdx >= 0) {
      const target = chemFacts[longIdx];
      const pad = target.compare.value.length < 130 ? "\n● (시험용) 120자를 넘기려고 붙인 줄입니다. 저장된 값과는 상관없습니다." : "";
      const oldValue = `${target.compare.value}${pad}\n● (시험용) 지난번에만 있던 줄`;
      const newValue = `${target.compare.value}${pad}\n● (시험용) 이번에 새로 생긴 줄 1\n● (시험용) 이번에 새로 생긴 줄 2`;
      existingChem = existingChem.map((f) =>
        f.key === target.key ? { ...f, compare: { ...f.compare, value: oldValue }, row: { ...f.row, value: oldValue } } : f,
      );
      chemFacts = chemFacts.map((f, i) =>
        i === longIdx ? { ...f, compare: { ...f.compare, value: newValue }, row: { ...f.row, value: newValue } } : f,
      );
      log(`긴 값 바꾼 줄: ${target.source} ${target.keyValue} ${target.label} (${oldValue.length}자 → ${newValue.length}자)`);
    }

    // 위험물 지정·해제(49단계): 위험물인 품목 하나는 "해당 없음"으로(해제), 위험물이 아닌 품목 하나는 시험용 품명으로(지정)
    const hzIdx = chemFacts.findIndex((f) => f.source === "C" && f.label === "위험물안전관리법 품명" && f.compare.value !== "해당 없음");
    const nhIdx = chemFacts.findIndex((f) => f.source === "C" && f.label === "위험물안전관리법 품명" && f.compare.value === "해당 없음");
    const setValue = (i: number, v: string) => {
      chemFacts = chemFacts.map((f, j) => (j === i ? { ...f, compare: { ...f.compare, value: v }, row: { ...f.row, value: v } } : f));
    };
    if (hzIdx >= 0) {
      log(`위험물 해제 시험: ${chemFacts[hzIdx].keyValue} ${chemFacts[hzIdx].compare.value} → 해당 없음`);
      setValue(hzIdx, "해당 없음");
    }
    if (nhIdx >= 0) {
      log(`위험물 지정 시험: ${chemFacts[nhIdx].keyValue} 해당 없음 → 제1류 산화성고체 (시험용)`);
      setValue(nhIdx, "제1류 산화성고체 (시험용)");
    }
  }

  // ---- 4. 비교 ----
  // 2026-12-12: 조회는 성공했는데 어제까지 있던 값이 비어 온 것은 삭제·비해당으로 바꾸지 않는다(collect-guard.ts). 지난 값을 지키고 실패로 기록한다
  const guard = guardBlanks(existingChem, chemFacts, chem.blanks);
  chemFacts = guard.facts;
  for (const f of guard.failures) {
    log(`  비어 옴 ${f.source} ${f.no}. ${f.nameKo}: ${f.error}`);
    chem.failures.push(f);
    failedSources.add(f.source);
  }
  if (customs.failures.length === 0 && customsAllBlank(existingCustoms, customsFacts)) {
    const error = "조회는 됐지만 모든 코드의 요건이 비어 있음(지난 값을 그대로 둠)";
    log(`  비어 옴 세관장확인: ${error}`);
    customs.failures.push(...[...new Set(existingCustoms.filter((f) => f.isActive).map((f) => f.keyValue))].map((hsCode) => ({ hsCode, items: [], error })));
    failedSources.add("customs");
    unseenSources.add("customs");
  }
  const c1 = check.planTable("regulation_customs_requirements", existingCustoms, customsFacts, unseenSources);
  // 품목을 더한 뒤 처음 받은 식품첨가물 기준은 기준으로만(변경 내역·메일에 넣지 않음)
  const newFoodCas = newFoodItemCas(items, food.lastSuccess);
  const isNewFood = (f: Fact) => f.source === "F" && newFoodCas.has(f.keyValue);
  const c2 = check.planTable("regulation_chem_facts", existingChem, chemFacts, unseenSources, isNewFood, guard.held);
  // 위험물 지정·해제(49단계): 품목의 국내·해상 위험물 여부가 바뀌면 한 줄 더(hazmat-view.ts). 맨 앞에 둔다
  const failedCas = new Set(chem.failures.map((f) => `${f.cas}|${f.source}`));
  const hz = check.hazmatChanges(existingChem, chemFacts, c2.plan, failedCas);
  plan = { tables: [c1.plan, c2.plan], changes: [...hz, ...c1.changes, ...c2.changes] };
  if (hz.length) {
    log("");
    log(`== 위험물 지정·해제 ${hz.length}건`);
    for (const c of hz) log(`  ${c.item_no}. ${c.name_ko} | ${c.field}: ${c.before_value} → ${c.after_value}`);
  }
  const changes = plan.changes;

  log("");
  log("== 비교 결과");
  for (const t of plan.tables) {
    const name = TABLE_LABEL[t.table];
    if (t.firstRun) {
      log(`${name}: 표가 비어 있음 → 기준 저장 ${t.insert.length}줄 (변경 내역은 남기지 않음)`);
      continue;
    }
    const isCustoms = t.table === "regulation_customs_requirements";
    const n = (type: string) =>
      changes.filter((c) => isCustoms === (c.source === "customs") && c.change_type === type).length;
    log(
      `${name}: 추가 ${n("추가")} / 삭제 ${n("삭제")} / 값 변경 ${n("값 변경")} / 그대로 ${t.touch.length}줄` +
        (t.skippedDeleteSources.length ? ` (조회 실패·오늘 보지 않음으로 삭제 판단 건너뜀: ${t.skippedDeleteSources.join(", ")})` : ""),
    );
    for (const s of t.baselineOnlySources) {
      log(`  ${s}: 처음 붙인 출처 → 기준 저장 ${t.insert.filter((f) => f.source === s).length}줄 (변경 내역은 남기지 않음)`);
    }
    const newFood = [...t.insert, ...t.reactivate.map((r) => r.fact)].filter(isNewFood);
    if (newFood.length) log(`  F: 더한 뒤 처음 받은 품목(${[...new Set(newFood.map((f) => `${f.itemNo}. ${f.nameKo}`))].join(", ")}) → 기준 저장 ${newFood.length}줄 (변경 내역은 남기지 않음)`);
    // 49단계: MSDS UN 번호로 찾은 해상 위험물 줄(처음 한 번은 기준 저장만)
    const msdsE = t.insert.filter((f) => f.source === "E" && (f.compare.notice_info ?? "").includes("MSDS"));
    if (msdsE.length && !changes.some((c) => c.source === "E" && c.change_type === "추가")) {
      log(`  E: MSDS UN 번호로 찾은 해상 위험물 줄 → 기준 저장 ${msdsE.length}줄 (변경 내역은 남기지 않음)`);
      for (const f of msdsE) log(`    ${f.itemNo}. ${f.nameKo} | ${f.label || "검색 결과"} = ${f.compare.value} | ${f.compare.notice_info}`);
    }
  }

  log("");
  log("== 변경 내역");
  if (changes.length === 0) log("없음");
  for (const c of changes) {
    const who = c.item_no ? `${c.item_no}. ${c.name_ko}` : "-";
    const src = c.source === "customs" ? "세관장확인" : c.source;
    const what =
      c.change_type === "값 변경"
        ? `${c.before_value} → ${c.after_value}`
        : c.change_type === "추가"
          ? c.after_value
          : c.before_value;
    const off = c.item_no != null && alertsOff.has(c.item_no) ? " | 알림 꺼짐" : "";
    log(`[${c.change_type}] ${src} | ${who} | ${c.key} | ${c.field} | ${what} | 해당: ${c.applies}${off}`);
  }

  // ---- 4-1. 점검: HS 코드가 목록에 있는지, 새 HS부호 파일이 올라왔는지 (실패해도 비교는 계속) ----
  // 76단계: HS 목록은 DB 지금 판(우리 품목 6자리 아래만 + 그 밖 번호는 있는지만 묻기). 지금 판이 없거나 실패하면 저장소 JSON(비상용)
  const hsT0 = Date.now();
  const hsLoaded = await loadHsList(db, items);
  const hsList = opts.testHsMissing ? { ...hsLoaded, rows: hsLoaded.rows.filter((r) => r.code !== opts.testHsMissing) } : hsLoaded;
  const sourceModified = opts.testSourceModified ?? hsList.sourceModified;
  const activeAll = items.flatMap((it) => activeCodes(it, settings.get(it.no)));
  const known = opts.testHsMissing ? new Set([...(await hsKnownCodes(activeAll))].filter((c) => c !== opts.testHsMissing)) : await hsKnownCodes(activeAll);
  const hsIssues = hsCodeIssues(settings, items, hsList, known);
  const notices: string[] = [];
  const noteParts: string[] = [];
  log("");
  log("== 점검");
  if (opts.testHsMissing) log(`(시험: HS 목록에서 ${opts.testHsMissing} 을 메모리 안에서만 뺐습니다)`);
  if (opts.testSourceModified) log(`(시험: 목록을 만든 파일의 수정일을 메모리 안에서만 ${opts.testSourceModified} 로 바꿨습니다)`);
  if (hsIssues.length === 0) {
    log(`HS 코드: 지금 조회할 코드가 모두 HS 목록(${hsList.source}${hsList.fromDb ? ", DB 지금 판" : ", 저장소 JSON"})에 있습니다.`);
  } else {
    const text = `HS 코드 확인 필요: ${hsIssues.map((i) => `${i.itemNo}번 ${i.code}`).join(", ")}`;
    log(text);
    notices.push(`${text} (${hsGoneAdvice(hsIssues.map((i) => ({ custom: items.find((it) => it.no === i.itemNo)?.custom === true })))})`);
    noteParts.push(text);
    // HS 코드 변경 줄(53단계): 없어지거나 나뉜 코드마다 변경 내역 한 줄(같은 줄이 이미 있으면 넣지 않음). 아래 저장(applyPlan)에서 함께 넣는다
    try {
      // 나뉨 판단은 앞 8자리가 같은 번호만 보면 된다(목록 전체를 읽지 않음, 76단계)
      const near = await Promise.all([...new Set(hsIssues.map((i) => i.code.slice(0, 8)))].map((p) => hsFileUnder(p, 200)));
      const fileCodes = new Set([...hsList.rows.map((r) => r.code), ...near.flat().map((r) => r.code)].filter((c) => c !== opts.testHsMissing));
      const fresh = hsCodeChanges(hsIssues, fileCodes, sourceModified ?? null);
      const hsLines = db ? await newHsCodeChanges(db, fresh) : fresh;
      for (const c of hsLines) log(`  HS 코드 변경 줄: ${c.item_no}. ${c.name_ko} | ${c.before_value} → ${c.after_value}`);
      if (fresh.length > hsLines.length) log(`  (이미 남긴 HS 코드 변경 줄 ${fresh.length - hsLines.length}건은 다시 넣지 않음)`);
      plan.changes.push(...hsLines);
    } catch (e) {
      log(`HS 코드 변경 줄을 만들지 못했습니다(안내 띠는 그대로): ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // 매일 HS 점검은 HS부호 파일 점검(위)만 한다(2026-12-05 40단계). UNI-PASS 는 통관포털 이용약관 제15·16조(사전 승낙 없는
  // 영리 이용·정보 제공 금지) 때문에 부르지 않는다. HS부호가 바뀐 것은 「관세ㆍ통계통합품목분류표」 고시 개정(법령 확인)과 아래 포털 새 파일로 안다.
  try {
    const info = await getCatalogAdapter(!isReal).getDataset(HS_CODE_DATASET_ID);
    log(`HS부호 파일: 포털 수정일 ${info.modified} / 목록을 만든 파일 수정일 ${sourceModified ?? "모름"}`);
    if (isNewer(info.modified, sourceModified)) {
      const text = `새 HS부호 파일이 올라왔어요 (수정일 ${info.modified}). ${HS_UPLOAD_HINT}`;
      log(text);
      notices.push(`${text} 받는 곳: https://www.data.go.kr/data/15049722/fileData.do`); // 76-2b
      noteParts.push(`새 HS부호 파일(수정일 ${info.modified})`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`HS부호 파일 수정일 확인 실패(비교는 계속): ${msg}`);
    noteParts.push("HS부호 수정일 확인 실패");
  }
  // 표준품명 파일(15049721, 40단계): 같은 모양으로 포털 새 파일을 알린다
  try {
    const std = (await hsListInfo()).std; // 76단계: 지금 판의 원본 수정일(비상용이면 JSON 값)
    const info = await getCatalogAdapter(!isReal).getDataset(STD_NAME_DATASET_ID);
    log(`표준품명 파일: 포털 수정일 ${info.modified} / 목록을 만든 파일 수정일 ${std.sourceModified ?? "모름"}`);
    if (isNewer(info.modified, std.sourceModified)) {
      const text = `새 표준품명 파일이 올라왔어요 (수정일 ${info.modified}). ${HS_UPLOAD_HINT}`;
      log(text);
      notices.push(`${text} 받는 곳: https://www.data.go.kr/data/15049721/fileData.do`); // 76-2b
      noteParts.push(`새 표준품명 파일(수정일 ${info.modified})`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`표준품명 파일 수정일 확인 실패(비교는 계속): ${msg}`);
    noteParts.push("표준품명 수정일 확인 실패");
  }

  log(`HS 목록 확인 ${((Date.now() - hsT0) / 1000).toFixed(1)}초(${hsList.fromDb ? "DB 지금 판" : "저장소 JSON"})`);

  // ---- 5. 저장 ----
  tStep = Date.now();
  let dbWritten = false;
  if (!isReal) {
    log("");
    log("샘플 구현으로 실행해서 DB에 쓰지 않았습니다.");
  } else if (dryRun) {
    log("");
    log("dry-run: DB에 쓰지 않았습니다.");
  } else {
    try {
      await check.applyPlan(db!, plan, startedAt);
      dbWritten = true;
    } catch (e) {
      return failRun(e);
    }
  }
  rec.steps.push({ name: "비교·저장", seconds: secSince(tStep) });
  // 112단계: 세관장확인·화학 기록은 저장 직후에(메일 결과는 묶음 기록 regulation-check 로 옮김)
  if (dbWritten) {
    await recordRuns({ startedAt, customs, chem, customsFacts, chemFacts, plan, retries, notifyNote: "", extraNote: noteParts.join(" / ") });
    log("");
    log("DB에 저장했습니다. collection_runs에 2줄 기록했습니다.");
  } else if (isReal) {
    const notes = runNotes({ plan, retries, notifyNote: "", extraNote: noteParts.join(" / ") });
    log("");
    log("collection_runs note (dry-run이라 저장하지 않음):");
    log(`  regulation-customs: ${notes.customs}`);
    log(`  regulation-chem: ${notes.chem}`);
  }

  // ---- 5-1. A 묶음 뒷부분(113단계): 관보 → 입법예고. 법령·반덤핑·지정(B)·국회(C)·식약처·기관 공지(D)·수입식품(E)은 다른 묶음에서 동시에 ----
  // 112단계: 단계마다 시간을 재고(묶음 기록 note), 240초를 넘으면 남은 단계는 돌리지 않고 "시간 부족, 다음 날 이어서"로 기록한다(상태 그대로).
  // ---- 전자관보(37단계). 전날~오늘 발행분 1번. 우리 품목 무역위원회·덤핑 공고는 메일, 감시 법령 정정 공고는 변경 내역만 ----
  let gazette: GazetteStepResult;
  try {
    gazette = await step("관보", () => runGazetteStep({ db, dryRun, startedAt, log, items, progress: opts.progress }), () => skipped<GazetteStepResult>(writing), (r) => r.success);
    await recordStep(GAZETTE_RUN_SOURCE, gazette, gazette.found, db);
  } finally {
    markGazetteDone();
  }
  // ---- 입법예고·행정예고 (국민참여입법센터). 관보 뒤(관보가 넣은 예고 줄을 채움). 관보 성공과 별도로 기록한다 ----
  const noticeStep = await step("입법예고", () => runNoticeStep({ db, dryRun, startedAt, log, progress: opts.progress }), () => skipped<NoticeStepResult>(writing), (r) => r.success);
  await recordStep(NOTICE_RUN_SOURCE, noticeStep, noticeStep.found, db && noticeStep.mode === "real");
  rec.lanes.push({ name: "A 공공데이터포털", seconds: secSince(tLaneA) });
  // 다른 묶음 기다리기(각 단계는 오류를 밖으로 던지지 않는다)
  const [{ law, ad, designation }, bills, { mfds, agency }, impfood] = await otherLanes;
  // 「관세ㆍ통계통합품목분류표」 고시가 바뀌었으면(40단계) 메일 "■ 확인할 것"에 HS부호 목록 갱신 안내
  if (law.changes.some((c) => c.name_ko === HS_TABLE_RULE)) {
    notices.push(HS_TABLE_RULE_NOTICE);
    noteParts.push("품목분류표 고시 개정");
    log(`안내: ${HS_TABLE_RULE_NOTICE}`);
  }
  // 할당관세 규정(50단계, 53단계 고침): 우리 품목 대상·세율이 앞 판과 달라진 개정만 변경 내역에 남고(runLawStep),
  // 그때만 메일 "■ 확인할 것"에 새 판 우리 품목과 바뀐 것을 한 줄
  if (law.quotaFailure) {
    notices.push(`${law.quotaFailureNotice ?? law.quotaFailure} (실패 출처 목록에도 남깁니다)`);
    noteParts.push("할당관세 규정 별표 확인 실패");
  }
  if (law.quotaNotice) {
    notices.push(law.quotaNotice);
    noteParts.push("할당관세 규정 개정(우리 품목 바뀜)");
    log(`안내: ${law.quotaNotice}`);
  }
  // 메일 순서는 예전과 같게(묶음이 끝난 차례와 상관없이)
  const allChanges = [...changes, ...law.changes, ...designation.changes, ...ad.changes, ...bills.changes, ...gazette.mailChanges, ...mfds.changes, ...impfood.changes];

  // ---- 5-2. 연속 실패 세기: 지난 실행 기록(읽기만) + 이번 실행(메모리 안, 기록과 같은 모양) ----
  // 하루 이틀 실패는 메일에 넣지 않고, FAILURE_STREAK_ALERT번 이상 이어진 것만 넣는다(화면 팝업과 같다, failure-streak.ts).
  // 다시 시도·실패 기록·"못 가져온 출처는 기준을 그대로 둔다" 규칙은 그대로다.
  const runAt = startedAt.toISOString();
  const thisRun: RunRecord[] = [
    { source: COLLECTION_SOURCE.customs, startedAt: runAt, success: customs.failures.length === 0, error: customs.failures.map((f) => `${f.hsCode}: ${f.error}`).join("\n") || null },
    { source: COLLECTION_SOURCE.chem, startedAt: runAt, success: chem.failures.length === 0, error: chem.failures.map((f) => `${f.source} ${f.cas}: ${f.error}`).join("\n") || null },
    ...(law.mode === "real" ? [{ source: COLLECTION_SOURCE.law, startedAt: runAt, success: law.success, error: law.errorText ?? null }] : []),
  ];
  let pastRuns: RunRecord[] = [];
  if (db) {
    try {
      pastRuns = await loadRecentRuns(db);
    } catch (e) {
      log(`주의: 연속 실패를 세려고 실행 기록을 읽지 못했습니다(이번 실행만 셉니다): ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const streaks = alertingStreaks([...pastRuns, ...thisRun]);
  log("");
  log("== 연속 실패");
  log(`${FAILURE_STREAK_ALERT}일 이상 연속 실패: ${streaks.length}곳`);
  for (const st of streaks) log(`  ${st.label}${st.key ? ` ${st.key}` : ""}: ${st.days}일째 (처음 ${st.firstDay}) 원인 ${st.cause}`);

  // ---- 6. 알림 메일 ----
  const notification: RunResult["notification"] = { sent: false, mode: null, recipients: 0 };
  let notifyNote = "알림 안 함";
  const tMail = Date.now();
  if (notify) {
    // 품목 열쇠(HS 10자리·CAS)를 "번호. 품명"으로. 못 찾으면 열쇠 그대로(법령은 법령 이름).
    const itemLabel = (key: string) => {
      if (!key) return "";
      const hit = items.find((it) => it.cas === key || it.hsk10.some((h) => h.code === key));
      return hit ? `${hit.no}. ${hit.nameKo}` : safeItem(key);
    };
    // 2026-12-13: 이미 메일로 알린 장애(같은 출처·품목·원인)는 7일 동안 다시 넣지 않는다(failure-mail.ts). 기록을 못 읽으면 거르지 않고 넣는다
    let told: ToldFailure[] = [];
    if (db && streaks.length > 0) {
      try {
        told = await loadToldFailures(db, startedAt);
      } catch (e) {
        log(`주의: 이미 알린 장애를 읽지 못해 모두 넣습니다: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const oldestRunDay = pastRuns.length ? seoulDate(new Date(Math.min(...pastRuns.map((r) => Date.parse(r.startedAt))))) : null;
    // 이관 전까지 실패 부분을 메일에 넣지 않는다(failure-notice.ts). 넣지 않았으니 알린 것으로도 남기지 않는다
    const tellStreaks = FAILURE_NOTICE_ON ? failuresToTell(streaks, told, seoulDate(startedAt), oldestRunDay) : [];
    if (!FAILURE_NOTICE_ON) log("수집 실패 알림이 꺼져 있어 메일에 넣지 않습니다.");
    else if (tellStreaks.length < streaks.length) log(`이미 메일로 알린 장애 ${streaks.length - tellStreaks.length}곳은 이번 메일에서 뺐습니다(${TELL_AGAIN_DAYS}일마다 한 번).`);
    const alertFailures: AlertFailure[] = tellStreaks.map((st) => ({
      ...failureNotice(st, itemLabel(st.key)),
      days: st.days,
      firstDay: st.firstDay,
    }));
    // 받는 사람 = 표(regulation_alert_recipients)의 enabled 주소 + REGULATION_ALERT_TO. 겹치면 한 번.
    // dry-run이어도 표는 읽기만 한다. 샘플 실행(db 없음)은 환경 변수 주소만.
    const recipients = await getAlertRecipientEmails(db, getAlertRecipients());
    const to = recipients.emails;
    // 알림 꺼진 품목의 변경 내역은 메일과 화면에서 뺀다(기록은 그대로).
    // 111단계: 품목이 여럿인 줄(반덤핑·관보 반덤핑·매점매석)은 그중 하나라도 알림이 켜져 있으면 넣는다(change-items.ts, 모두 꺼졌을 때만 뺌)
    // 112단계: 지난 메일 뒤 DB 에 저장됐지만 메일에 안 들어간 변경 내역(300초에 잘린 날 등)도 넣는다(check-run-record.ts).
    //   기준 = 묶음 기록의 "메일 줄 ~N"(예전 기록은 regulation-customs 메일 실행이 끝난 시각), 72시간 상한. 이번 실행이 넣은 줄(번호 > 시작 때 번호)은 빼서 두 번 들어가지 않는다
    let missed: MissedRow[] = [];
    if (db) {
      try {
        const floorId = changeIdFloor ?? (await maxChangeId(db));
        const m = await loadMissedChanges(db, { now: startedAt, floorId, last: await loadLastMail(db, startedAt) });
        missed = m.rows;
        log(`지난 메일 뒤 메일에 안 들어간 변경 내역(${m.basis}): ${missed.length}건`);
      } catch (e) {
        log(`지난 메일 뒤 변경 내역을 읽지 못했습니다(이번 실행 것만 보냅니다): ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const mailCandidates = [...missed, ...allChanges];
    // 2026-12-13: 법령·예고도 관련 품목이 모두 꺼졌으면 뺀다(화면과 같은 규칙, alert-scope.ts). 관련 품목을 못 읽으면 빼지 않고 보낸다
    const offLawItems = db && alertsOff.size > 0 ? await loadLawItems(db).catch(() => undefined) : undefined;
    const alertChanges = mailCandidates.filter((c) => !changeAlertsOff(c, alertsOff, offLawItems));
    // 법령 줄 아래 "관련 품목" 한 줄(law-items.ts). 읽기에 실패해도 메일은 그 줄 없이 보낸다.
    // 83단계: 관보 예고도. 같은 예고(종류·법령·예고명)가 둘 다에 있으면 마감일을 아는 쪽 하나만(저장하는 실행은 관보 단계가 먼저 돌아 법제처 쪽이 "채움"이 된다)
    const noticeKey = (n: AlertLawNotice) => `${n.kind}|${n.lawName ?? ""}|${n.title.replace(/[「」｢｣\s]/g, "")}`;
    // 112단계: 지난 메일 뒤 예고 표에 처음 들어왔지만 메일에 안 들어간 예고(잘린 날 관보 등이 저장한 줄)도 넣는다.
    //   72시간 상한 대신 마감이 안 지난 예고만(마감일 없는 줄은 72시간), 이번 실행 새 예고(번호 > 시작 때 번호)와 겹치지 않게(check-run-record.ts)
    let missedNotices: AlertLawNotice[] = [];
    if (db && noticeIdFloor != null) {
      try {
        const m = await loadMissedNotices(db, { now: startedAt, floorId: noticeIdFloor, last: await loadLastMail(db, startedAt) });
        missedNotices = m.notices;
        log(`지난 메일 뒤 메일에 안 들어간 예고(${m.basis}, 마감 전·마감일 없으면 72시간): ${missedNotices.length}건`);
      } catch (e) {
        log(`지난 메일 뒤 예고를 읽지 못했습니다(이번 실행 것만 보냅니다): ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const lawNotices = [...noticeStep.newNotices, ...agency.newNotices, ...gazette.newNotices, ...missedNotices].filter(
      (n, i, all) => all.findIndex((x) => noticeKey(x) === noticeKey(n)) === i && !noticeAlertsOff(n, alertsOff, offLawItems),
    );
    const lawItems =
      offLawItems ?? (db && (alertChanges.some((c) => c.source === "law") || lawNotices.length > 0) ? await loadLawItems(db).catch(() => undefined) : undefined);
    // 타법개정 판(53단계): 바뀌게 한 법령을 찾는다(그런 줄마다 목록 1번). 실패하면 "다른 법 개정에 따라 바뀜"만
    const revisionCauses = new Map<string, RevisionCause | null>();
    for (const c of alertChanges) {
      // 112단계: 메일 단계가 늦으면(270초) 법령 API 추가 요청 없이 "다른 법 개정에 따라 바뀜"만
      if (limitMs != null && Date.now() - rec.t0 > DOMESTIC_MAIL_LIMIT_MS) {
        log("시간이 모자라 타법개정 원인 찾기를 건너뜁니다.");
        break;
      }
      const p = c.source === "law" ? parseLawVersionText(c.after_value) : null;
      if (!p || !/^타법/.test(p.revisionType ?? "") || !p.no || !p.promulgatedOn || getLawAdapter().source !== "real") continue;
      revisionCauses.set(lawCauseKey(c), await findRevisionCause(getLawAdapter(), c.name_ko ?? "", p.no, p.promulgatedOn));
    }
    // 새 해외 문서(53단계): 해외 확인(06:30)은 메일을 보내지 않고, 이 메일(07:30)에 넣는다(하루 한 통).
    // 54단계: 기간 = 지난 메일 실행 이후(최대 72시간, overseasMailSince). 알림 꺼진 품목만 걸린 문서는 뺀다
    let overseasDocs: AlertOverseasDoc[] = [];
    if (db) {
      try {
        const w = await overseasMailSince(db, startedAt);
        // 75단계: 메일은 칸마다 앞 10줄만 적고 나머지는 "외 N건"이라 전부 읽는다(많아야 수십 건)
        const r = await loadOverseasAlertDocs(db, w.since, items, 500, alertsOff);
        overseasDocs = r.docs;
        log(
          `새 해외 문서(${w.basis}, ${w.since} 이후): ${r.total}건${r.total > r.docs.length ? ` (메일에는 앞 ${r.docs.length}건)` : ""}` +
            (r.alertsOffSkipped ? `, 알림 꺼진 품목만 걸린 문서 ${r.alertsOffSkipped}건 뺌` : ""),
        );
      } catch (e) {
        log(`새 해외 문서를 읽지 못했습니다(메일은 그 묶음 없이): ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // 75단계: [자세히 보기]가 그 줄을 열게 줄 번호(이번 실행에서 넣은 줄)와 예고 번호를 읽는다(DB 읽기만). dry-run 은 저장하지 않아 번호 없음
    const siteUrl = alertSiteUrl(log);
    let changeRefs: Map<Change, ChangeRef> | undefined;
    let mailNotices = lawNotices;
    if (db && !dryRun && changeIdFloor != null) {
      try {
        changeRefs = await loadChangeRefs(db, changeIdFloor, alertChanges);
        mailNotices = await withNoticeRefs(db, lawNotices);
      } catch (e) {
        log(`메일 링크용 줄 번호를 읽지 못했습니다(링크는 그 구분 목록으로): ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // 112단계: 다시 넣은 지난 줄도 [자세히 보기]가 그 줄을 열게 줄 번호를 붙인다
    for (const r of missed) (changeRefs ??= new Map()).set(r, { id: r.dbId, day: seoulDate(new Date(r.detectedAt)) });
    const message = buildRegulationAlert({
      changes: alertChanges,
      failures: alertFailures,
      date: seoulDate(startedAt),
      to,
      notices,
      lawItems,
      lawNotices: mailNotices,
      overseasDocs,
      revisionCauses,
      siteUrl,
      changeRefs,
    });
    log("");
    log("== 알림 메일");
    if (recipients.tableError) log(`주의: ${recipients.tableError}`);
    log(`받는 사람 ${to.length}명 (표 ${recipients.fromTable}명, 환경 변수 ${recipients.fromEnv}명, 겹친 주소는 한 번)`);
    if (alertChanges.length < mailCandidates.length) {
      log(`알림 꺼진 품목의 변경 내역 ${mailCandidates.length - alertChanges.length}건은 메일에서 뺐습니다.`);
    }
    const plan = planNotify(Boolean(message), to.length);
    if (plan === "no-changes" || !message) {
      notification.reason = "변경 내역 없음";
      notifyNote = "알림 없음(변경 내역 없음)";
      if (db && !dryRun) {
        rec.mailedUpTo = await maxChangeId(db).catch(() => null);
        rec.mailedNoticesUpTo = await maxNoticeId(db).catch(() => null);
      }
      log("변경 내역이 없어 메일을 보내지 않습니다.");
    } else if (plan === "no-recipients") {
      // 111단계: 받는 사람이 0명이면 보내지 않는다(모의·실제 같은 규칙). note 가 "지난 메일 실행"이 아니라 다음 메일이 이 기간의 새 해외 문서를 다시 넣는다
      notification.reason = "받는 사람 없음";
      notifyNote = NO_RECIPIENT_NOTE;
      log("받는 사람이 없어 메일을 보내지 않습니다(보낸 것으로 치지 않음).");
    } else {
      // 72단계: dry-run 은 REAL_SEND_ENABLED·SMTP 값과 상관없이 늘 모의 발송(실제 메일이 나가지 않게)
      const sent = await getEmailAdapter(log, { forceMock: dryRun }).send(message);
      // 실제 발송인데 한 통도 못 보냈으면(보낸 0, 실패 1 이상) 보낸 것으로 치지 않는다. 수집 자체는 실패로 바꾸지 않는다(메일만 실패)
      // note에는 주소 대신 건수만 남긴다(alert-outcome.ts sentOutcome). "알림 실제 발송" 글자는 overseas-screen.ts 가 찾으니 바꾸지 않는다
      const outcome = sentOutcome(sent, alertChanges.length, to.length);
      notification.sent = outcome.sent;
      notification.mode = sent.mode;
      notification.recipients = to.length;
      if (sent.warning) notification.warning = sent.warning;
      if (!outcome.sent) log("메일을 한 통도 보내지 못했습니다.");
      notifyNote = outcome.note;
      // 112단계: 보낸 것으로 친 메일이면 지금까지의 변경 내역 줄 번호를 묶음 기록에 남긴다(다음 메일은 그 뒤 줄만 다시 본다)
      if (outcome.sent && db && !dryRun) {
        rec.toldFailures = tellStreaks.map(failureId);
        rec.mailedUpTo = await maxChangeId(db).catch(() => null);
        rec.mailedNoticesUpTo = await maxNoticeId(db).catch(() => null);
      }
    }
  }

  if (notify) rec.steps.push({ name: "메일", seconds: secSince(tMail) });
  rec.mailNote = notifyNote;

  // ---- 7. 수집 기록 ----
  // 112단계: 단계 기록은 단계가 끝나는 즉시 썼다(세관장확인·화학은 저장 직후, 나머지는 각 단계 뒤). 메일 결과·단계 시간은 묶음 기록(regulation-check)에.
  rec.extra = noteParts.join(" / ");
  // 매일 HS 점검(UNI-PASS)의 실행 기록 regulation-hs 는 2026-12-05(40단계)부터 남기지 않는다(UNI-PASS 를 부르지 않음).

  const count = (type: string) => changes.filter((c) => c.change_type === type).length;
  return {
    mode: isReal ? "real" : "sample",
    dryRun,
    simulate,
    lookups: {
      customs: { codes: customs.queriedCodeCount, rows: customsFacts.length, failures: customs.failures.length },
      A: chemCount(chemFacts, chem, "A"),
      B: chemCount(chemFacts, chem, "B"),
      C: chemCount(chemFacts, chem, "C"),
      D: chemCount(chemFacts, chem, "D"),
      E: chemCount(chemFacts, chem, "E"),
    },
    retries: retries.length,
    failedSources: [...failedSources],
    tables: plan.tables.map((t) => ({
      table: t.table,
      firstRun: t.firstRun,
      baselineSaved: t.firstRun ? t.insert.length : 0,
    })),
    changes: { total: changes.length, added: count("추가"), removed: count("삭제"), modified: count("값 변경") },
    dbWritten,
    notification,
    law: {
      mode: law.mode,
      watched: LAW_WATCH.length,
      found: law.found,
      failures: law.failures.length,
      baselineSaved: law.baselineSaved,
      changes: law.changes.length,
      error: law.error ? "법령 조회 실패" : undefined,
    },
  };
}

// ---- 법령 단계 ----

type LawStepResult = {
  mode: "real" | "sample";
  changes: Change[];
  found: number;
  failures: string[]; // 판단하지 못한 법령 이름
  baselineSaved: number;
  error: string | null; // 단계 전체 실패
  note: string;
  record: boolean; // collection_runs에 남길지(법령 표에 썼거나 쓰려다 실패)
  success: boolean;
  errorText?: string;
  /** 할당관세 규정 개정에서 우리 품목이 바뀌었을 때 메일 안내 한 줄(53단계). 그대로면 없음 */
  quotaNotice?: string;
  /** 할당관세 규정 별표를 읽지 못함(54단계): 실행 기록 오류 줄 "할당관세 규정 별표: …" + 그날 메일 "확인할 것" */
  quotaFailure?: string;
  quotaFailureNotice?: string; // 메일용: 오류 원문을 뺀 같은 문장
  /** 82단계: 이번에 읽은 전략물자 별표 결과(판이 바뀐 날·처음만). 쓰는 실행이면 실행 기록 regulation-strategic 에 남긴다 */
  strategicState?: StrategicState;
  strategicError?: string;
  /** 84단계: 매점매석·긴급수급조정 고시 감시 상태(쓰는 실행이면 실행 기록 regulation-supply 에 남긴다) */
  supplyState?: SupplyState;
  supplyError?: string;
};

/**
 * 감시 법령의 지금 판(가장 최근 공포된 판, 시행 예정 포함)을 조회해 regulation_law_versions와 비교한다.
 * - 법령 표에는 실제 API(REGULATION_LAW_OC 있음)이고 dry-run이 아니고 DB가 있을 때만 쓴다.
 * - simulate: 메모리 안에서 화학물질관리법의 "지난번 판" 공포일자·번호를 바꿔 개정이 잡히는지 본다.
 * - testToday(dry-run만): 이 단계의 "오늘"을 메모리 안에서만 바꾼다.
 * - 이 단계의 오류는 밖으로 던지지 않는다(다른 비교는 계속).
 */
async function runLawStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  simulate: boolean;
  testToday?: string;
  startedAt: Date;
  log: (line: string) => void;
  progress?: (text: string) => void;
  items: readonly ListItem[]; // 할당관세 별표 비교(53단계), 개정 이유 품목 표시(70단계), 전략물자 별표(82단계: 영문 이름 칸까지)
}): Promise<LawStepResult> {
  const { db, dryRun, simulate, startedAt, log } = ctx;
  const adapter = getLawAdapter();
  const today = ctx.testToday ?? seoulDate(startedAt);
  const result: LawStepResult = {
    mode: adapter.source,
    changes: [],
    found: 0,
    failures: [],
    baselineSaved: 0,
    error: null,
    note: "",
    record: false,
    success: true,
  };
  log("");
  log(`== 법령 (국가법령정보${adapter.source === "real" ? "" : ", 샘플 — REGULATION_LAW_OC 없음"})`);
  const canWrite = Boolean(db) && !dryRun && adapter.source === "real";
  if (ctx.testToday) log(`(시험: 법령 비교의 오늘을 메모리 안에서만 ${ctx.testToday}로 봅니다)`);

  try {
    ctx.progress?.("법령 조회 중");
    // 113단계: 표의 지금 판을 먼저 읽어, 판이 그대로인 법률은 시행일을 다시 묻지 않는다(월요일은 전부 다시 확인). 못 읽으면 예전처럼 전부 묻는다
    const fullCheck = isLawFullCheckDay(today);
    const known = new Map<string, DbLawRow>();
    if (db && adapter.source === "real" && !simulate) {
      const before = await loadLawRows(db).catch(() => null);
      for (const r of before ?? []) if (r.isActive) known.set(`${r.kind}|${r.lawKey}`, r);
    }
    const { result: fetched, retries } = await collectRetries(() => fetchLawVersions(adapter, today, LAW_WATCH, 300, { known, fullCheck }));
    result.found = fetched.found.length;
    result.failures = fetched.failures.map((f) => f.name);
    log(`감시 ${LAW_WATCH.length}건, 검색 ${fetched.queried}번, 찾음 ${fetched.found.length}건, 판단 못함 ${fetched.failures.length}건, 다시 시도 ${retries.length}회`);
    log(fullCheck ? "시행일: 월요일이라 전부 다시 확인했습니다." : `시행일: 판이 그대로인 법률 ${fetched.reused ?? 0}건은 표 값을 그대로 썼습니다(다시 묻지 않음, 월요일은 전부 다시 확인).`);
    for (const f of fetched.failures) log(`  판단 못함 ${f.name}: ${f.error}`);

    let existing: DbLawRow[] = [];
    if (db && adapter.source === "real") {
      const rows = await loadLawRows(db);
      if (rows === null) {
        const msg = `${LAW_TABLE} 표가 아직 없습니다 (npm run db:apply)`;
        if (!dryRun) throw new Error(msg);
        log(`주의: ${msg}. 빈 표로 보고 비교합니다.`);
      }
      existing = rows ?? [];
    }

    if (simulate) {
      // 표가 비어 있으면 지금 판을 "지난번 판"으로 삼는다. 그다음 화학물질관리법의 지난번 판만 메모리 안에서 바꾼다.
      if (existing.length === 0) {
        existing = fetched.found.map(({ version: v }, i) => ({
          id: -(i + 1),
          kind: v.kind,
          lawKey: v.lawKey,
          name: v.name,
          versionKey: v.versionKey,
          promulgatedOn: v.promulgatedOn,
          promulgationNo: v.promulgationNo,
          revisionType: v.revisionType,
          effectiveOn: v.effectiveOn,
          isActive: true,
        }));
      }
      const target = existing.find((r) => r.name === "화학물질관리법") ?? existing[0];
      if (target) {
        existing = existing.map((r) =>
          // firstSeenOn: null → 시험 줄은 기준 보정으로 빠지지 않게 한다.
          r === target ? { ...r, versionKey: `${r.versionKey}-시험`, promulgatedOn: "2025-01-01", promulgationNo: "시험", firstSeenOn: null } : r,
        );
        log(`(시험: 메모리 안에서 ${target.name}의 지난번 판을 "공포 2025-01-01 제시험호"로 바꿨습니다)`);
      }
    }

    const plan = planLaws(existing, fetched, today);
    // 할당관세 규정(53단계 담당자 결정): 개정돼도 앞 판·새 판 별표의 우리 품목 대상·세율이 같으면 변경 내역·메일에 남기지 않는다(판만 새로).
    // 54단계: 별표를 읽지 못하면(두 판 모두 우리 품목 0건이거나 본문 조회 실패) 변경 줄을 만들지 않고 "할당관세 규정 별표" 확인 실패로 남긴다.
    // 이때 판은 넘기지 않아(예전 판 그대로) 다음 실행이 다시 비교하고, 실패가 이어지면 실패 출처 목록·3일 연속 알림에 나온다(본문 2번 요청)
    const qi = plan.changes.findIndex((c) => c.name_ko === TARIFF_QUOTA_LAW);
    const qu = plan.update.find((u) => u.version.name === TARIFF_QUOTA_LAW && u.changed);
    const qOld = qu ? existing.find((r) => r.id === qu.id) : undefined;
    if (qi >= 0 && qu && qOld) {
      const label = `${qu.version.promulgatedOn ?? "-"} 공포, ${qu.version.effectiveOn ?? "-"} 시행`;
      const fail = (why: string, raw = "") => {
        plan.changes.splice(qi, 1);
        plan.update = plan.update.filter((u) => u !== qu);
        plan.touch.push(qu.id);
        const text = (w: string) => `${QUOTA_TABLE_LABEL}: ${label} 판 ${w}. 우리 품목 대상·세율을 확인하지 못해 다음 실행에서 다시 확인합니다.`;
        result.quotaFailure = text(raw ? `${why}(${raw})` : why);
        result.quotaFailureNotice = text(why);
        log(`할당관세 규정 개정(${label}): ${why}${raw ? `(${raw})` : ""} → 변경 내역 없음, 판은 그대로(확인 실패)`);
      };
      try {
        const before = await loadQuotaHits(adapter, qOld.versionKey, ctx.items);
        const after = await loadQuotaHits(adapter, qu.version.versionKey, ctx.items);
        const d = quotaRevisionDecision(before, after);
        if (d.action === "fail") fail("별표에서 우리 품목을 하나도 읽지 못함(앞 판·새 판 모두 0건)");
        else if (d.action === "drop") {
          plan.changes.splice(qi, 1);
          log(`할당관세 규정 개정(${label}): 우리 품목 대상·세율이 그대로라 변경 내역·메일에 남기지 않습니다(판만 새로).`);
        } else result.quotaNotice = quotaChangeNotice(d.diff, after, label);
      } catch (e) {
        fail("별표 본문을 받지 못함", (e instanceof Error ? e.message : String(e)).slice(0, 120));
      }
    }
    // 70단계: 개정이 나온 날 새 판의 제·개정 이유 1번 → 우리 품목 이름·CAS·HS 가 있으면 "품목 직접 관련: ○○", 없으면 "법령 전체 개정"
    // (변경 내역 after_value 둘째 줄, law-note.ts). 못 받으면 표시 없이 그대로(개정 기록은 남긴다)
    if (adapter.source === "real") {
      for (const c of plan.changes) {
        const u = plan.update.find((x) => x.changed && x.version.lawKey === c.key && x.version.name === c.name_ko);
        if (!u || (u.version.kind === "admrul" && !/^\d+$/.test(u.version.versionKey))) continue;
        try {
          const reason = (await adapter.getRevisionReason(u.version.kind, u.version.versionKey)).filter((l) => l.trim() !== "<법제처 제공>").join("\n");
          if (!reason.trim()) continue;
          c.after_value = withLawNote(String(c.after_value ?? ""), lawRevisionNote(koItemMentions(reason, ctx.items)));
        } catch (e) {
          log(`개정 이유를 받지 못해 품목 표시 없이 둡니다(${c.name_ko}): ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
        }
      }
    }
    // 80단계: 사료검사기준 개정 → 앞 판·새 판 [별표 5] 수입신고대상 사료의 품목에서 우리 품목 HS 가 새로 생기거나 빠졌는지(feed-inspection.ts,
    // 본문 조회 2번 + pdf 2번). "고시 개정" 줄은 그대로 두고 비교 줄을 더한다. 별표를 못 열면 "고시 개정" 줄 둘째 줄에 원문 확인 안내만
    const fi = plan.changes.find((c) => c.source === "law" && c.name_ko === FEED_RULE);
    const fu = plan.update.find((u) => u.version.name === FEED_RULE && u.changed);
    const fOld = fu ? existing.find((r) => r.id === fu.id) : undefined;
    if (fi && fu && fOld && adapter.source === "real") {
      try {
        const before = feedItemHits(await loadFeedTable(adapter, fOld.versionKey), ctx.items);
        const after = feedItemHits(await loadFeedTable(adapter, fu.version.versionKey), ctx.items);
        const extra = feedChanges(feedDiff(before, after), fu.version);
        plan.changes.push(...extra);
        log(`${FEED_TABLE_LABEL}: 앞 판 우리 품목 ${before.length}줄 → 새 판 ${after.length}줄, 변경 ${extra.length}줄`);
      } catch (e) {
        fi.after_value = withLawNote(String(fi.after_value ?? ""), FEED_OPEN_FAIL_NOTE);
        log(`${FEED_TABLE_LABEL}를 열지 못해 "고시 개정" 줄에 원문 확인 안내만 붙입니다: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)}`);
      }
    }
    // 82단계: 전략물자수출입고시 개정 → 새 판·앞 판 별표 1(색인)·2·2의2·3 을 읽어 우리 품목의 추가·해제·조건 변경(strategic-goods.ts, 판이 바뀐 날만).
    // 별표 2·2의2·3 중 못 읽은 것이 있으면 "고시 개정" 줄 둘째 줄에 원문 확인 안내만. 마지막으로 읽은 결과는 실행 기록(regulation-strategic)에 남겨 품목 상세가 쓴다.
    // 결과가 한 번도 없으면(배포 뒤 처음) 지금 판을 한 번 읽어 기준만 남긴다(변경 내역 없음). 판이 그대로면 요청 없음
    if (adapter.source === "real" && db) {
      const si = plan.changes.find((c) => c.source === "law" && c.name_ko === STRATEGIC_RULE);
      const su = plan.update.find((u) => u.version.name === STRATEGIC_RULE && u.changed);
      const sOld = su ? existing.find((r) => r.id === su.id) : undefined;
      try {
        if (si && su && sOld) {
          const after = await loadStrategicHits(adapter, su.version.versionKey, ctx.items);
          result.strategicState = toStrategicState(after, su.version);
          const before = await loadStrategicHits(adapter, sOld.versionKey, ctx.items);
          if (after.unreadable.length || before.unreadable.length) {
            si.after_value = withLawNote(String(si.after_value ?? ""), STRATEGIC_OPEN_FAIL_NOTE);
            log(`전략물자 별표를 못 읽어 "고시 개정" 줄에 원문 확인 안내만 붙입니다: ${[...before.unreadable, ...after.unreadable].join(" / ").slice(0, 300)}`);
          } else {
            const extra = strategicChanges(strategicDiff(before.hits, after.hits), su.version);
            plan.changes.push(...extra);
            log(`전략물자 별표: 앞 판 우리 품목 ${before.hits.length}줄 → 새 판 ${after.hits.length}줄, 변경 ${extra.length}줄${after.indexMissing ? " (색인 못 읽음: 별표 2 번호 확인 못 함)" : ""}`);
          }
        } else if (!(await loadStrategicState(db))) {
          const cur = fetched.found.find((f) => f.version.name === STRATEGIC_RULE)?.version;
          if (cur && /^\d+$/.test(cur.versionKey)) {
            const r = await loadStrategicHits(adapter, cur.versionKey, ctx.items);
            result.strategicState = toStrategicState(r, cur);
            log(`전략물자 별표 기준(처음): 제${cur.promulgationNo}호 우리 품목 ${r.hits.length}줄${r.unreadable.length ? `, 못 읽음 ${r.unreadable.join(" / ")}` : ""}`);
          }
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (si) si.after_value = withLawNote(String(si.after_value ?? ""), STRATEGIC_OPEN_FAIL_NOTE);
        result.strategicError = msg.slice(0, 1000);
        // 판이 바뀐 날 실패: 새 판 번호로 "못 읽음" 결과를 남겨 품목 상세가 앞 판 결과 대신 수동 값 + 원문 확인을 보이게(별표를 못 연 날과 같음).
        // 처음(기준) 실패는 결과를 남기지 않아 다음 실행이 다시 읽는다
        if (si && su) result.strategicState = { versionNo: su.version.promulgationNo, promulgatedOn: su.version.promulgatedOn, hits: [], unreadable: [`확인 실패: ${msg.slice(0, 200)}`], indexMissing: false };
        log(`전략물자 별표 확인 실패(고시 개정 줄에 원문 확인 안내): ${msg.slice(0, 200)}`);
      }
    }
    // 84단계: 매점매석·긴급수급조정 고시(supply-watch.ts). 키워드 현행 검색 2번(새 고시), 판이 바뀐 감시 고시만 부칙(적용시한)·별표(우리 품목 추가·해제)
    if (adapter.source === "real" && db) {
      const keys = SUPPLY_WATCHED.map((w) => w.lawKey);
      const watched = fetched.found.filter((f) => f.watch.lawKey && keys.includes(f.watch.lawKey)).map((f) => f.version);
      const changedUpd = plan.update.filter((u) => u.changed && keys.includes(u.version.lawKey));
      try {
        for (const u of changedUpd) {
          const old = existing.find((r) => r.id === u.id);
          const row = plan.changes.find((c) => c.source === "law" && c.name_ko === u.version.name);
          if (!old || !row) continue;
          try {
            const before = await loadSupplyAnnexHits(adapter, old.versionKey, ctx.items);
            const after = await loadSupplyAnnexHits(adapter, u.version.versionKey, ctx.items);
            const extra = supplyAnnexChanges(u.version.name, before.hits, after.hits, u.version);
            plan.changes.push(...extra);
            log(`${u.version.name} 별표: 앞 판 우리 품목 ${before.hits.length} → 새 판 ${after.hits.length}, 변경 ${extra.length}줄`);
          } catch (e) {
            row.after_value = withLawNote(String(row.after_value ?? ""), STRATEGIC_OPEN_FAIL_NOTE);
            log(`${u.version.name} 별표를 못 열어 "고시 개정" 줄에 원문 확인 안내만: ${(e instanceof Error ? e.message : String(e)).slice(0, 150)}`);
          }
        }
        const r = await runSupplyWatch(adapter, ctx.items, await loadSupplyState(db), watched, changedUpd.map((u) => u.version.lawKey), fetched.searched);
        plan.changes.push(...r.changes);
        result.supplyState = r.state;
        for (const l of r.log) log(l);
      } catch (e) {
        result.supplyError = (e instanceof Error ? e.message : String(e)).slice(0, 1000);
        log(`매점매석·긴급수급조정 고시 확인 실패(다른 확인은 계속): ${result.supplyError.slice(0, 200)}`);
      }
    }
    result.changes = plan.changes;
    if (plan.firstRun) {
      result.baselineSaved = plan.insert.length;
      log(`법령 표가 비어 있음 → 기준 저장${canWrite ? "" : " 예정"} ${plan.insert.length}건 (변경 내역은 남기지 않음)`);
      result.note = `기준 저장 ${plan.insert.length}건`;
    } else {
      const same = plan.touch.length + plan.update.filter((u) => !u.changed).length;
      log(`개정 ${plan.changes.length}건 / 그대로 ${same}건 / 기준 보정 ${plan.corrected.length}건 / 새로 감시 ${plan.insert.length}건 / 목록에서 빠짐 ${plan.deactivate.length}건`);
      for (const c of plan.corrected) log(`  기준 보정(감시 시작 전 공포, 변경 내역 없음) ${c.name} | ${c.before} → ${c.after}`);
      result.note = `개정 ${plan.changes.length}건 / 그대로 ${same}건${plan.corrected.length ? ` / 기준 보정 ${plan.corrected.length}건` : ""}`;
    }
    for (const c of plan.changes) {
      log(`[값 변경] 법령 | ${c.name_ko} | ${c.key} | ${c.field} | ${c.before_value} → ${c.after_value} | 해당: ${c.applies}`);
    }
    if (fetched.failures.length) result.note += ` / 판단 못함 ${fetched.failures.length}건`;
    result.note += ` / 다시 시도 ${retries.length}회`;

    if (canWrite) {
      result.record = true;
      await applyLawPlan(db!, plan, startedAt);
      log(`법령 표에 저장했습니다 (새로 ${plan.insert.length}건, 고침 ${plan.update.length}건, 개정 기록 ${plan.changes.length}건).`);
    } else if (db && adapter.source !== "real") {
      log("REGULATION_LAW_OC가 없어 샘플로 돌았고 법령 표에 쓰지 않았습니다.");
    }
    if (fetched.failures.length || result.quotaFailure) {
      result.success = false;
      // 오류 줄 "이름: …" 의 이름이 실패 출처 목록의 열쇠(failure-streak.ts). 할당관세 별표 확인 실패는 "할당관세 규정 별표"(54단계)
      result.errorText = [...fetched.failures.map((f) => `${f.name}: ${f.error}`), ...(result.quotaFailure ? [result.quotaFailure] : [])]
        .join("\n")
        .slice(0, 4000);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`법령 확인 실패(세관장확인·A·B·C는 계속): ${msg}`);
    result.error = msg;
    result.success = false;
    result.errorText = msg.slice(0, 4000);
    result.note = result.note || "법령 확인 실패";
    result.changes = [];
    // 쓰는 실행이었다면 실패도 기록한다.
    result.record = canWrite;
  }
  return result;
}

// ---- 기관 누리집 행정예고 단계 ----

type AgencyStepResult = { newNotices: AlertLawNotice[]; found: number; record: boolean; success: boolean; errorText?: string; note: string };

/** 식약처·관세청 첫 쪽, 농진청 "행정예고" 검색 첫 쪽(agency-notices.ts). 기관 하나가 막혀도 나머지는 계속, 실패는 기록. 오류는 밖으로 던지지 않는다 */
// ---- 전자관보 단계(2026-12-05, 37단계) ----

type GazetteStepResult = { mailChanges: Change[]; newNotices: AlertLawNotice[]; found: number; record: boolean; success: boolean; errorText?: string; note: string };

/**
 * 전자관보 "관보 목록 정보" 전날~오늘 발행분 1번(gazette.ts). 고른 공고 중 새 줄만 표·변경 내역에 넣고(dry-run 이 아니면),
 * 우리 품목 무역위원회·덤핑 공고(가)만 메일에 넣는다. 키가 없으면(샘플) 건너뛰고 기록하지 않는다. 오류는 밖으로 던지지 않는다.
 */
async function runGazetteStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  items: { no: number; nameKo: string }[];
  progress?: (text: string) => void;
}): Promise<GazetteStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const out: GazetteStepResult = { mailChanges: [], newNotices: [], found: 0, record: false, success: true, note: "" };
  const adapter = getGazetteAdapter();
  log("");
  log("== 전자관보 (관보 목록 정보)");
  if (!db || adapter.source !== "real") {
    out.record = Boolean(db) && !dryRun;
    out.success = false;
    out.errorText = out.note = "건너뜀: 관보 수집 인증 또는 DB 연결 없음";
    log(out.note);
    return out;
  }
  const canWrite = !dryRun;
  const t0 = Date.now();
  try {
    ctx.progress?.("전자관보 조회 중");
    // 83단계: 마지막으로 성공한 날 ~ 오늘(앞 날짜를 버리지 않고 쪽을 나눠 다 받음, 최대 60일). 같은 관보·예고는 관보 번호·공고번호로 걸러 두 번 넣지 않는다.
    // 60일을 넘게 쉬었으면 최근 60일만 받고 빠진 기간을 note 에 남긴다(화면 "관보를 ○월 ○일부터 받지 못했습니다")
    const today = seoulDate(startedAt);
    const range = await gazetteDailyRange(db, today);
    const from = range.from;
    const got = await fetchGazetteDaily(adapter, today, from);
    const plan = await planGazette(db, got, ctx.items);
    // 83단계: 같은 목록의 입법·행정예고(감시 법령·고시, 덤핑방지관세 품목). 법제처 API 가 막혀도 이쪽은 저장한다
    let notices = got;
    try {
      notices = await recoverGazetteNotices(adapter, today, from, got);
    } catch {
      // 소급 조회 장애로 오늘 받은 관보까지 버리지 않는다.
      out.success = false;
      out.errorText = "과거 관보 예고 조회 실패. 오늘 자료는 처리하고 다음 실행에서 재시도";
      log(out.errorText);
    }
    const np = await planGazetteNotices(db, notices, adNoticeMatcher(await loadAdItemIndex(db)));
    const nn = (a: string) => np.lines.filter((l) => l.action === a).length;
    out.found = plan.lines.length;
    out.note =
      `${from}~${today} 받은 관보 ${got.length} / 고른 공고 ${plan.lines.length} / 새로 ${plan.changes.length}(메일 ${plan.mailChanges.length})` +
      ` / 예고 걸림 ${np.lines.length}(새로 ${nn("새로")} · 있음 ${nn("있음")} · 정정 ${nn("정정")}) / 요청 ${adapter.calls()}번 / ${Math.round((Date.now() - t0) / 100) / 10}초` +
      (range.missed ? ` / 빠진 기간 ${range.missed.from}~${range.missed.to}` : "");
    log(out.note);
    for (const l of plan.lines.filter((x) => x.isNew)) log(`  새 공고: ${l.item.publishedOn} | ${l.item.title} | ${l.decision.terms.join(", ")}`);
    for (const l of np.lines.filter((x) => x.action !== "있음")) log(`  예고(${l.action}): ${l.item.publishedOn} | ${l.t.kind}예고 | ${l.law.name} | ${l.t.inner}${l.attachedTo ? ` → ${l.attachedTo}` : ""}`);
    out.mailChanges = plan.mailChanges;
    out.newNotices = gazetteNoticeAlerts(np);
    if (canWrite) {
      out.record = true;
      const r = await applyGazette(db, plan, startedAt);
      const n = await applyGazetteNotices(db, np, startedAt);
      log(`전자관보 공고를 저장했습니다(새로 ${r.inserted}, 확인만 ${r.touched}, 예고 새로 ${n}).`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`전자관보 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "전자관보 확인 실패";
    out.mailChanges = [];
    out.newNotices = [];
    out.record = canWrite;
  }
  return out;
}

type DesignationStepResult = { changes: Change[]; record: boolean; success: boolean; errorText?: string; note: string };

/**
 * 유해화학물질 지정 고시 3개(chem-designation.ts). 판이 바뀐 날만 새 판·앞 판 목록을 받아 지금 품목 목록 CAS 의 지정·해제를 변경 내역에 넣고
 * (dry-run 이 아니면) 메일에 넣는다. 지난 판은 실행 기록 note. 키가 없으면(샘플) 건너뛰고 기록하지 않는다. 오류는 밖으로 던지지 않는다.
 */
async function runDesignationStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  items: { no: number; nameKo: string; cas: string }[];
}): Promise<DesignationStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const out: DesignationStepResult = { changes: [], record: false, success: true, note: "" };
  const adapter = getLawAdapter();
  log("");
  log("== 유해화학물질 지정 고시 (국가법령정보)");
  if (!db || adapter.source !== "real") {
    out.record = Boolean(db) && !dryRun;
    out.success = false;
    out.errorText = out.note = "건너뜀: 지정 고시 인증 또는 DB 연결 없음";
    log(out.note);
    return out;
  }
  try {
    const state = await loadDesignationState(db);
    const r = await checkDesignations(adapter, ctx.items, state);
    for (const l of r.lines) log(`  ${l}`);
    for (const c of r.changes) log(`  [${c.change_type === "추가" ? "지정" : "해제"}] ${c.item_no}. | ${c.name_ko} | ${c.after_value ?? c.before_value} | 시행 ${c.effective_on ?? "-"}`);
    for (const e of r.errors) log(`  실패: ${e}`);
    out.changes = r.changes;
    out.success = r.errors.length === 0;
    out.errorText = r.errors.length ? r.errors.join("\n").slice(0, 4000) : undefined;
    out.note = designationNote(r.keys, [`요청 ${r.calls}번`, `지정·해제 ${r.changes.length}건`]);
    // 54단계: 이미 있는 같은 줄(고시·CAS·지정/해제·발령일)은 다시 넣지 않고 메일에도 넣지 않는다
    const fresh = await newDesignationChanges(db, r.changes);
    if (fresh.length < r.changes.length) log(`  이미 있는 같은 줄 ${r.changes.length - fresh.length}건은 넣지 않음`);
    out.changes = fresh;
    if (!dryRun) {
      out.record = true;
      if (fresh.length) {
        const { error } = await db.from("regulation_changes").insert(fresh.map((c) => ({ ...c, detected_at: startedAt.toISOString() })));
        if (error) throw new Error(`지정 고시 변경 내역 저장 실패: ${error.message}`);
        log(`지정 고시 변경 내역 ${fresh.length}줄을 저장했습니다.`);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`유해화학물질 지정 고시 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "지정 고시 확인 실패";
    out.changes = [];
    out.record = !dryRun;
  }
  return out;
}

async function runAgencyNoticesStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  progress?: (text: string) => void;
}): Promise<AgencyStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const out: AgencyStepResult = { newNotices: [], found: 0, record: false, success: true, note: "" };
  log("");
  log("== 기관 행정예고 (식약처·농진청·관세청 누리집)");
  if (!db) {
    log("DB 없이 실행해서 건너뜁니다.");
    out.note = "건너뜀(DB 없음)";
    return out;
  }
  const canWrite = !dryRun;
  const t0 = Date.now();
  const adapter = getAgencyNoticesAdapter();
  try {
    ctx.progress?.("기관 행정예고 조회 중");
    const f = await fetchAgencyDaily(adapter, startedAt);
    const plan = await planAgencyNotices(db, adapter, f.hits, agencyDailySince(startedAt));
    const errors = [...f.errors, ...plan.errors];
    out.found = plan.lines.length;
    const n = (a: string) => plan.lines.filter((l) => l.action === a).length;
    out.note = `받은 글 ${f.received} / 걸림 ${plan.lines.length} / 새로 ${n("새로")} · 고침 ${n("고침")} / 요청 ${adapter.calls()}번 / ${Math.round((Date.now() - t0) / 100) / 10}초`;
    log(out.note);
    for (const e of errors) log(`  실패: ${e}`);
    out.newNotices = plan.lines
      .filter((l) => (l.action === "새로" && l.status !== "취소") || l.correction)
      .map((l) => ({ kind: "행정" as const, title: `${l.notice.title} (${l.notice.agency})`, endsOn: l.notice.endsOn, url: l.notice.url, note: l.correction, lawName: l.law.name }));
    if (errors.length) {
      out.success = false;
      out.errorText = errors.join("\n").slice(0, 4000);
    }
    if (canWrite) {
      out.record = true;
      const r = await applyAgencyNotices(db, plan.lines, startedAt);
      log(`기관 행정예고를 예고 표에 저장했습니다(새로 ${r.inserted}, 고침 ${r.updated}).`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`기관 행정예고 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "기관 행정예고 확인 실패";
    out.newNotices = [];
    out.record = canWrite;
  }
  return out;
}

// ---- 식약처 공지·공고·국외법령 단계(2026-12-09, 77단계) ----

type MfdsStepResult = { changes: Change[]; found: number; record: boolean; success: boolean; errorText?: string; note: string };

/**
 * 식약처 RSS 3개(mfds-posts.ts). 최근 MFDS_DAILY_DAYS 일 글 중 우리 품목 이름·CAS·HS 가 제목·요약에 든 글만 변경 내역(공지·공고)·메일에 넣는다.
 * 국외법령은 고르기만(저장 안 함). 한 게시판이 실패해도 나머지는 계속, 실패는 기록. 오류는 밖으로 던지지 않는다.
 */
async function runMfdsStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  items: ListItem[];
  progress?: (text: string) => void;
}): Promise<MfdsStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const out: MfdsStepResult = { changes: [], found: 0, record: false, success: true, note: "" };
  log("");
  log("== 식약처 공지·공고·국외법령 (누리집 RSS)");
  if (!db) {
    log("DB 없이 실행해서 건너뜁니다.");
    out.note = "건너뜀(DB 없음)";
    return out;
  }
  const canWrite = !dryRun;
  const t0 = Date.now();
  const adapter = getMfdsBoardAdapter();
  try {
    ctx.progress?.("식약처 공지·공고 조회 중");
    const f = await fetchMfdsRss(adapter);
    const items = mfdsItems(ctx.items, await loadCustomItems(db));
    const plan = await planMfds(db, f.posts, items, mfdsDailySince(startedAt));
    out.found = plan.lines.filter((l) => l.hits.length).length;
    out.note =
      `받은 글 공지 ${plan.received.ntc0003} · 공고 ${plan.received.ntc0004} · 국외법령 ${plan.received.food0001} / 품목 걸림 ${out.found} / 겹침 ${plan.duplicates.length}` +
      ` / 새로 ${plan.changes.length} / 요청 ${adapter.calls()}번 / ${Math.round((Date.now() - t0) / 100) / 10}초`;
    log(out.note);
    for (const e of f.errors) log(`  실패: ${e}`);
    for (const l of plan.lines.filter((x) => x.hits.length)) log(`  ${l.post.postedOn} | ${l.post.title} | ${l.hits.map((h) => h.nameKo).join(", ")}${l.duplicateOf ? " (겹침)" : ""}`);
    out.changes = plan.changes;
    if (f.errors.length) {
      out.success = false;
      out.errorText = f.errors.join("\n").slice(0, 4000);
    }
    if (canWrite) {
      out.record = true;
      const n = await applyMfds(db, plan, startedAt);
      log(`식약처 글을 변경 내역에 저장했습니다(새로 ${n}줄).`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`식약처 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "식약처 확인 실패";
    out.changes = [];
    out.record = canWrite;
  }
  return out;
}

// ---- 수입식품정보마루 단계(2026-12-09, 78단계) ----

/**
 * 통관단계 검사지시 2쪽·수입금지제품 1쪽·수입식품 부적합(식품첨가물) 1쪽 + 새 글 상세(impfood.ts). 우리 품목이 제목·대상 줄(부적합은 제품명·품목명)에
 * 든 글만 변경 내역·메일에 넣는다. 실행 기록 note 에 마지막 글 번호를 남겨 다음 실행이 새 글만 상세를 연다. 오류는 밖으로 던지지 않는다.
 */
async function runImpfoodStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  items: ListItem[];
  progress?: (text: string) => void;
}): Promise<MfdsStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const out: MfdsStepResult = { changes: [], found: 0, record: false, success: true, note: "" };
  log("");
  log("== 수입식품정보마루 (통관단계 검사지시·수입금지제품·수입식품 부적합)");
  if (!db) {
    log("DB 없이 실행해서 건너뜁니다.");
    out.note = "건너뜀(DB 없음)";
    return out;
  }
  const canWrite = !dryRun;
  const t0 = Date.now();
  const adapter = getImpfoodAdapter();
  try {
    ctx.progress?.("수입식품정보마루 조회 중");
    const lastSeen = await loadLastSeen(db);
    const f = await fetchImpfoodDaily(adapter, lastSeen, startedAt);
    const items = mfdsItems(ctx.items, await loadCustomItems(db));
    const plan = await planImpfood(db, f.posts, items, impfoodDailySince(startedAt));
    out.found = plan.lines.filter((l) => l.hits.length).length;
    const opened = f.posts.filter((p) => p.detailRead).length;
    out.note =
      `받은 글 ${f.listed.length}(상세 ${opened}) / 품목 걸림 ${out.found} / 겹침 ${plan.duplicates.length} / 새로 ${plan.changes.length}` +
      ` / 요청 ${adapter.calls()}번 / ${Math.round((Date.now() - t0) / 100) / 10}초 / ${lastSeenNote(f.listed, lastSeen)}`;
    log(out.note);
    for (const e of f.errors) log(`  실패: ${e}`);
    for (const l of plan.lines.filter((x) => x.hits.length)) log(`  ${l.post.postedOn} | ${l.post.title} | ${l.hits.map((h) => h.nameKo).join(", ")}${l.duplicateOf ? " (겹침)" : ""}`);
    out.changes = plan.changes;
    if (f.errors.length) {
      out.success = false;
      out.errorText = f.errors.join("\n").slice(0, 4000);
    }
    if (canWrite) {
      out.record = true;
      const n = await applyImpfood(db, plan, startedAt);
      log(`수입식품정보마루 글을 변경 내역에 저장했습니다(새로 ${n}줄).`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`수입식품정보마루 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "수입식품정보마루 확인 실패";
    out.changes = [];
    out.record = canWrite;
  }
  return out;
}

// ---- 국회 법률안 단계 ----

type BillsStepResult = { mode: "real" | "sample"; changes: Change[]; found: number; record: boolean; success: boolean; errorText?: string; note: string };

/**
 * 감시 법률 11개 이름마다 TVBPMBILL11 1번 + 가결 안 중 공포일을 모르는 것 ALLBILL 많아야 3번(law-bills.ts).
 * 표가 비어 있으면 기준만(변경 내역 없음). 본회의 가결로 바뀐 안만 변경 내역. 오류는 밖으로 던지지 않는다.
 */
export async function runBillsStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  progress?: (text: string) => void;
}): Promise<BillsStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const adapter = getAssemblyAdapter();
  const out: BillsStepResult = { mode: adapter.source, changes: [], found: 0, record: false, success: true, note: "" };
  log("");
  log(`== 국회 법률안 (열린국회정보${adapter.source === "real" ? "" : ", 샘플 — REGULATION_ASSEMBLY_KEY 없음"})`);
  if (!db || adapter.source !== "real") {
    out.record = Boolean(db) && !dryRun;
    out.success = false;
    out.errorText = out.note = db ? "건너뜀: REGULATION_ASSEMBLY_KEY 미설정" : "건너뜀: DB 연결 없음";
    log(out.note);
    return out;
  }
  const canWrite = !dryRun;
  const t0 = Date.now();
  try {
    ctx.progress?.("국회 법률안 조회 중");
    const { found, received } = await fetchBills(adapter);
    const plan = await planBills(db, found, { afterLimit: DAILY_AFTER_LIMIT });
    out.found = found.length;
    const n = (a: string) => plan.lines.filter((l) => l.action === a).length;
    out.note = `받은 의안 ${received} / 걸림 ${found.length} / 새로 ${n("새로")} · 단계 바뀜 ${n("단계 바뀜")} / 본회의 가결 ${plan.changes.length} / 이송·공포 확인 ${plan.afterTargets.length}`;
    log(`${plan.firstRun ? "표가 비어 있음 → 기준만 저장. " : ""}${out.note}`);
    for (const l of plan.lines.filter((x) => x.action !== "그대로")) log(`  [${l.action}] ${l.bill.billName} | ${l.bill.proposer} | ${l.bill.stage} ${l.bill.stageOn ?? ""}`);
    out.changes = plan.changes;
    if (canWrite) {
      out.record = true;
      const r = await applyBills(db, adapter, plan, startedAt, { history: false });
      log(`법률안 표에 저장했습니다(새로 ${r.inserted}, 고침 ${r.updated}, 이송·공포일 ${r.after}건).`);
    }
    out.note += ` / 요청 ${adapter.calls()}번 / ${Math.round((Date.now() - t0) / 100) / 10}초`;
    log(`요청 ${adapter.calls()}번, ${Math.round((Date.now() - t0) / 100) / 10}초`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`국회 법률안 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = e instanceof AssemblyStopError ? `멈춤: ${msg}` : "국회 법률안 확인 실패";
    out.changes = [];
    out.record = canWrite;
  }
  return out;
}

// ---- 덤핑방지관세 단계 ----

type AdStepResult = {
  mode: "real" | "sample";
  changes: Change[]; // 우리 품목에 걸린 규칙의 신설·개정·종료(처음 저장은 없음)
  found: number;
  record: boolean;
  success: boolean;
  errorText?: string;
  note: string;
};

/**
 * 덤핑방지관세 규칙(부령)·잠정 고시 목록 2번 + 새로 보이거나 판이 바뀐 규칙만 본문(antidumping.ts).
 * 표에는 실제 키이고 dry-run 이 아니고 DB 가 있을 때만 쓴다. 오류는 밖으로 던지지 않는다.
 */
async function runAntidumpingStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  progress?: (text: string) => void;
}): Promise<AdStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const adapter = getLawAdapter();
  const out: AdStepResult = { mode: adapter.source, changes: [], found: 0, record: false, success: true, note: "" };
  log("");
  log(`== 덤핑방지관세 (국가법령정보${adapter.source === "real" ? "" : ", 샘플 — REGULATION_LAW_OC 없음"})`);
  if (!db || adapter.source !== "real") {
    log("실제 키가 없어 건너뜁니다(표에 쓰지 않음).");
    out.note = "건너뜀(키 없음)";
    return out;
  }
  const canWrite = !dryRun;
  try {
    ctx.progress?.("덤핑방지관세 조회 중");
    const existing = await loadAdRows(db);
    if (existing === null) throw new Error("regulation_antidumping_rules 표가 아직 없습니다");
    const found = await fetchAdList(adapter);
    const plan = await planAntidumping({
      existing,
      found,
      index: await loadAdItemIndex(db),
      today: seoulDate(startedAt),
      readBody: (f) => adapter.getBodyText(f.kind === "부령" ? "law" : "admrul", f.version.versionKey),
      // 판이 바뀐(본문을 다시 읽는) 잠정 고시만 첨부 HWPX 에서 관세율을 1번 읽는다(31단계)
      readRates: async (f) => (await readAdRates(adapter, f.version.versionKey)).rows,
      progress: ctx.progress,
    });
    out.found = found.length;
    const n = (a: string) => plan.lines.filter((l) => l.action === a).length;
    const hits = plan.lines.filter((l) => l.matched.length > 0).length;
    out.note = `${found.length}건(걸림 ${hits}) / 새로 ${n("새로")} · 개정 ${n("개정")} · 빠짐 ${plan.gone.length} / 본문 ${plan.bodyReads}번 / 변경 내역 ${plan.changes.length}건`;
    log(`${plan.firstRun ? "표가 비어 있음 → 기준만 저장. " : ""}${out.note}`);
    for (const c of plan.changes) log(`  [${c.field}] ${c.name_ko} | 품목 ${c.item_no}번`);
    out.changes = plan.changes;
    if (plan.bodyFailures.length) {
      out.success = false;
      out.errorText = plan.bodyFailures.join("\n").slice(0, 4000);
    }
    if (canWrite) {
      out.record = true;
      await applyAntidumping(db, plan, startedAt);
      log("덤핑방지관세 표에 저장했습니다.");
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log(`덤핑방지관세 확인 실패(다른 확인은 계속): ${msg}`);
    out.success = false;
    out.errorText = msg.slice(0, 4000);
    out.note = "덤핑방지관세 확인 실패";
    out.changes = [];
    out.record = canWrite;
  }
  return out;
}

// ---- 입법예고·행정예고 단계 ----

type NoticeStepResult = {
  mode: "real" | "sample";
  newNotices: AlertLawNotice[]; // 메일에 넣을 새 예고(예고 취소 뺌)
  found: number; // 감시 법령에 걸린 예고 수
  record: boolean; // collection_runs 에 남길지(쓰는 실행)
  success: boolean;
  errorText?: string;
  note: string;
};

/**
 * 하루 목록 4번 + 바뀐 것만 상세(law-notices.ts). 쓰는 실행(dry-run 아님, DB 있음, 실제 키)만 표에 쓴다.
 * 401·403(승인 전, 신청한 IP 가 아닌 곳)이면 이 단계만 건너뛰고 기록에 쉬운 말로 남긴다. 오류는 밖으로 던지지 않는다.
 */
export async function runNoticeStep(ctx: {
  db: ReturnType<typeof createSupabaseAdminClient> | null;
  dryRun: boolean;
  startedAt: Date;
  log: (line: string) => void;
  progress?: (text: string) => void;
}): Promise<NoticeStepResult> {
  const { db, dryRun, startedAt, log } = ctx;
  const adapter = getLawmakingAdapter();
  const out: NoticeStepResult = { mode: adapter.source, newNotices: [], found: 0, record: false, success: true, note: "" };
  log("");
  log(`== 입법예고·행정예고 (국민참여입법센터${adapter.source === "real" ? "" : ", 샘플 — REGULATION_LAWMAKING_OC 없음"})`);
  if (!db || adapter.source !== "real") {
    out.record = Boolean(db) && !dryRun;
    out.success = false;
    out.errorText = out.note = db ? "건너뜀: REGULATION_LAWMAKING_OC 미설정" : "건너뜀: DB 연결 없음";
    log(out.note);
    return out;
  }
  const canWrite = !dryRun;
  try {
    ctx.progress?.("입법·행정예고 조회 중");
    // 덤핑방지관세 예고는 감시 법령 이름이 아니라 품목 이름으로 맞춘다(28단계, 요청은 늘지 않음)
    const adMatch = adNoticeMatcher(await loadAdItemIndex(db));
    const plan = await planNotices(db, await fetchDailyNotices(adapter, seoulDate(startedAt)), adMatch);
    out.found = plan.lines.length;
    const n = (a: string) => plan.lines.filter((l) => l.action === a).length;
    log(`목록 요청 ${adapter.calls()}번, 받은 예고 ${plan.received}건 → 감시 법령에 걸림 ${plan.lines.length}건 (새로 ${n("새로")} · 고침 ${n("고침")} · 그대로 ${n("그대로")})`);
    for (const l of plan.lines.filter((x) => x.action !== "그대로")) {
      log(`  [${l.action}${l.changed.length ? `: ${l.changed.join(", ")}` : ""}] ${l.notice.kind}예고 | ${l.law.name} | ${l.notice.title} | 의견 마감 ${l.notice.endsOn ?? "-"}${l.notice.status ? ` | ${l.notice.status}` : ""}`);
    }
    out.newNotices = plan.lines
      .filter((l) => (l.action === "새로" && l.notice.status !== "취소") || l.correction)
      // 2026-12-12: 이미 알린 예고의 취소·마감일 정정도 메일에(law-notices.ts noticeCorrection)
      .map((l) => ({ kind: l.notice.kind, title: l.notice.title, endsOn: l.notice.endsOn, url: noticePageUrl(l.notice.kind, l.notice.seq), lawName: l.law.name, ...(l.correction ? { note: l.correction } : {}) }));
    const filled = plan.lines.filter(l => l.fillGazette && l.notice.endsOn).length;
    const missing = plan.lines.filter(l => l.notice.open && !l.notice.endsOn && l.notice.status !== "취소").length;
    out.note = `걸림 ${plan.lines.length}건 / 새로 ${n("새로")}건 / 고침 ${n("고침")}건 / 관보 기한 보완 ${filled}건 / 진행 중 기한 미확인 ${missing}건`;
    if (canWrite) {
      out.record = true;
      const before = adapter.calls();
      const r = await saveNotices(db, adapter, plan, startedAt);
      out.note += ` / 상세 ${r.details}건 / 요청 ${adapter.calls()}번`;
      log(`예고 표에 저장했습니다 (새로 ${r.inserted}, 고침 ${r.updated}, 확인만 ${r.touched}, 상세 요청 ${adapter.calls() - before}번).`);
      if (r.detailFailures.length) {
        out.success = false;
        out.errorText = r.detailFailures.join("\n").slice(0, 4000);
        log(`  상세 실패 ${r.detailFailures.length}건(다음 실행에서 다시 받음)`);
      }
    }
  } catch (e) {
    out.success = false;
    out.newNotices = [];
    out.record = canWrite;
    if (e instanceof LawmakingAccessError) {
      // 운영 서버(Vercel)는 IP 가 고정되지 않아 여기로 온다. 화면 마지막 확인 줄은 "입법·행정예고: 준비 중".
      out.errorText = e.message;
      out.note = `건너뜀: ${e.message}`;
      log(`건너뜀: ${e.message}`);
    } else {
      const msg = e instanceof Error ? e.message : String(e);
      out.errorText = msg.slice(0, 4000);
      out.note = "입법·행정예고 확인 실패";
      log(`입법·행정예고 확인 실패(다른 확인은 계속): ${msg}`);
    }
  }
  return out;
}

function chemCount(facts: Fact[], chem: ChemBaseline, s: ChemSource) {
  return {
    rows: facts.filter((f) => f.source === s).length,
    failures: chem.failures.filter((f) => f.source === s).length,
  };
}

/**
 * collection_runs note 글자. 메일 주소는 넣지 않는다(건수만).
 * extraNote(HS 코드 확인 필요, 새 HS부호 파일 등)는 세관장확인 쪽 note에 붙인다.
 */
function runNotes(r: { plan: CheckPlan | null; retries: RetryEvent[]; notifyNote: string; extraNote?: string }) {
  const summarize = (table: TableName, sources: ChangeSource[]) => {
    const t = r.plan?.tables.find((x) => x.table === table);
    if (!t) return "비교 전 실패";
    if (t.firstRun) return `기준 저장 ${t.insert.length}줄`;
    const n = (type: string) =>
      r.plan!.changes.filter((c) => sources.includes(c.source) && c.change_type === type).length;
    const firsts = t.baselineOnlySources.map((s) => `${s} 처음 기준 저장 ${t.insert.filter((f) => f.source === s).length}줄`);
    return [`추가 ${n("추가")} / 삭제 ${n("삭제")} / 값 변경 ${n("값 변경")}`, ...firsts].join(" / ");
  };
  const retriesOf = (isCustoms: boolean) =>
    r.retries.filter((e) => (e.apiName === "세관장확인 API") === isCustoms).length;
  return {
    customs: [summarize("regulation_customs_requirements", ["customs"]), `다시 시도 ${retriesOf(true)}회`, r.notifyNote, r.extraNote]
      .filter(Boolean)
      .join(" / "),
    chem: [summarize("regulation_chem_facts", [...CHEM_SOURCE_LIST, "F"]), `다시 시도 ${retriesOf(false)}회`, r.notifyNote]
      .filter(Boolean)
      .join(" / "),
  };
}

/** 품목 설정을 읽지 못해 조회 전에 멈출 때의 기록. */
async function recordEarlyFailure(startedAt: Date, message: string): Promise<void> {
  for (const source of [COLLECTION_SOURCE.customs, COLLECTION_SOURCE.chem]) {
    await recordCollectionRun({ source, startedAt, success: false, error: message.slice(0, 4000), note: "조회 전 실패" });
  }
}

async function recordRuns(r: {
  startedAt: Date;
  customs: CustomsBaseline;
  chem: ChemBaseline;
  customsFacts: Fact[];
  chemFacts: Fact[];
  plan: CheckPlan | null;
  retries: RetryEvent[];
  notifyNote: string;
  extraNote?: string;
  dbError?: string;
}): Promise<void> {
  const notes = runNotes(r);
  const errorText = (list: string[]) =>
    [...list, ...(r.dbError ? [r.dbError] : [])].join("\n").slice(0, 4000) || undefined;

  const customsErrors = r.customs.failures.map((f) => `${f.hsCode}: ${f.error}`);
  const chemErrors = r.chem.failures.map((f) => `${f.source} ${f.cas}: ${f.error}`);
  const dbOk = !r.dbError;

  await recordCollectionRun({
    source: COLLECTION_SOURCE.customs,
    startedAt: r.startedAt,
    success: dbOk && customsErrors.length === 0,
    error: errorText(customsErrors),
    itemCount: r.customsFacts.length,
    note: notes.customs,
  });
  await recordCollectionRun({
    source: COLLECTION_SOURCE.chem,
    startedAt: r.startedAt,
    success: dbOk && chemErrors.length === 0,
    error: errorText(chemErrors),
    itemCount: r.chemFacts.length,
    note: notes.chem,
  });
}

// ---- 75단계: 메일 [자세히 보기] 링크용 줄 번호(DB 읽기만) ----

/** 지금 변경 내역 표의 가장 큰 줄 번호(없으면 0) */
/** 112단계: 예고 표의 가장 큰 줄 번호(없으면 0) */
async function maxNoticeId(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.from(NOTICES_TABLE).select("id").order("id", { ascending: false }).limit(1);
  if (error) throw new Error(`예고 번호 읽기 실패: ${error.message}`);
  return Number(data?.[0]?.id ?? 0);
}

async function maxChangeId(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.from("regulation_changes").select("id").order("id", { ascending: false }).limit(1);
  if (error) throw new Error(`변경 내역 번호 읽기 실패: ${error.message}`);
  return Number(data?.[0]?.id ?? 0);
}

/**
 * 이번 실행에서 넣은 줄(번호가 floor 보다 큰 줄)을 메일 줄에 맞춘다: 출처·열쇠·field·종류·품목이 같은 줄, 먼저 넣은 것부터 하나씩.
 * day = 감지한 날(서울). 규제 화면은 그날 하루·그 구분으로 좁혀 그 줄을 고른다.
 */
async function loadChangeRefs(db: SupabaseClient, floor: number, changes: Change[]): Promise<Map<Change, ChangeRef>> {
  const out = new Map<Change, ChangeRef>();
  if (changes.length === 0) return out;
  const { data, error } = await db
    .from("regulation_changes")
    .select("id, source, key, field, change_type, item_no, detected_at")
    .gt("id", floor)
    .order("id")
    .limit(5000);
  if (error) throw new Error(`이번 실행 변경 내역 읽기 실패: ${error.message}`);
  const left = [...(data ?? [])];
  for (const c of changes) {
    const i = left.findIndex(
      (r) => r.source === c.source && r.key === c.key && r.field === c.field && r.change_type === c.change_type && (r.item_no ?? null) === (c.item_no ?? null),
    );
    if (i < 0) continue;
    const r = left.splice(i, 1)[0];
    out.set(c, { id: Number(r.id), day: seoulDate(new Date(String(r.detected_at))) });
  }
  return out;
}

/** 새 예고에 규제 화면 예고 줄 번호와 처음 본 날을 붙인다(원문 주소로 찾음). 못 찾으면 그대로 */
async function withNoticeRefs(db: SupabaseClient, notices: AlertLawNotice[]): Promise<AlertLawNotice[]> {
  if (notices.length === 0) return notices;
  const { data, error } = await db.from(NOTICES_TABLE).select("id, url, first_seen_at").in("url", [...new Set(notices.map((n) => n.url))]);
  if (error) throw new Error(`예고 번호 읽기 실패: ${error.message}`);
  const byUrl = new Map((data ?? []).map((r) => [String(r.url), r]));
  return notices.map((n) => {
    const r = byUrl.get(n.url);
    return r ? { ...n, id: Number(r.id), day: seoulDate(new Date(String(r.first_seen_at))) } : n;
  });
}
