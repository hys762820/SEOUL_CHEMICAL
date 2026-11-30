// 규제 변경 확인 실행: 새로 조회 → DB와 비교·저장 → (선택) 알림 메일 → collection_runs 기록.
// 실행 파일(run-regulation-check.mjs)과 매일 예약 실행 경로(PR에 요청할 /api/cron/regulation-check)가
// 이 함수 하나를 같이 쓴다.
//
// - dryRun: 비교만 하고 DB에 아무것도 쓰지 않는다(collection_runs도 쓰지 않는다).
// - simulate: dryRun과 같이만 쓴다. 메모리 안에서 줄 하나를 빼고, 하나의 값을 바꾸고, 가짜 줄 하나를 더한다.
// - notify: 바뀐 내역이 있으면 알림 메일을 보낸다(지금은 모의 발송만 있다).
// - 키가 없어 샘플 구현으로 돌면 DB를 읽거나 쓰지 않는다.
// 로그와 결과에는 키, DB 주소 같은 비밀 값을 넣지 않는다(요청 주소는 키를 가린 것만 쓴다).

import { getCustomsRequirementsAdapter } from "../_adapters/customs-requirements";
import { collectRetries } from "../_adapters/data-go-kr/common";
import type { RetryEvent } from "../_adapters/data-go-kr/common";
import { getEmailAdapter } from "../_adapters/email";
import { getKecoChemicalsAdapter } from "../_adapters/keco-chemicals";
import { getKoshaMsdsAdapter } from "../_adapters/kosha-msds";
import { getNfaHazmatAdapter } from "../_adapters/nfa-hazmat";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { buildRegulationAlert, getAlertRecipients, seoulDate } from "./alert";
import { getAlertRecipientEmails } from "./recipients";
import type { AlertFailure } from "./alert";
import { buildChemBaseline } from "./chem-baseline";
import type { ChemBaseline } from "./chem-baseline";
import { buildCustomsBaseline } from "./customs-baseline";
import type { CustomsBaseline } from "./customs-baseline";
import { REGULATION_ITEMS } from "./items";
import * as check from "./regulation-check";
import type { ChangeSource, CheckPlan, Fact, TableName } from "./regulation-check";

export type RunOptions = {
  dryRun?: boolean;
  simulate?: boolean;
  notify?: boolean;
  log?: (line: string) => void;
  progress?: (text: string) => void; // 조회 진행 표시 (선택)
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
};

const COLLECTION_SOURCE = { customs: "regulation-customs", chem: "regulation-chem" } as const;
const TABLE_LABEL: Record<TableName, string> = {
  regulation_customs_requirements: "세관장확인",
  regulation_chem_facts: "A·B·C",
};
const CHEM_SOURCES = ["A", "B", "C"] as const;

export async function runRegulationCheck(opts: RunOptions = {}): Promise<RunResult> {
  const dryRun = opts.dryRun ?? false;
  const simulate = opts.simulate ?? false;
  const notify = opts.notify ?? false;
  const log = opts.log ?? console.log;
  if (simulate && !dryRun) throw new Error("simulate는 dryRun과 같이만 쓸 수 있습니다.");

  const startedAt = new Date();
  const customsAdapter = getCustomsRequirementsAdapter();
  const chemAdapters = { A: getKecoChemicalsAdapter(), B: getKoshaMsdsAdapter(), C: getNfaHazmatAdapter() };
  const isReal = customsAdapter.source === "real";
  log(isReal ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음 — DB를 읽거나 쓰지 않습니다");
  if (dryRun) log(simulate ? "(시험: dry-run + simulate, DB에 쓰지 않음)" : "(dry-run, DB에 쓰지 않음)");

  // ---- 1. 새로 조회 (4·5단계 로직). 일시 오류는 공통 도구가 다시 시도하고, 그 기록을 모은다 ----
  const { result: fetched, retries } = await collectRetries(async () => {
    const customs = await buildCustomsBaseline({
      adapter: customsAdapter,
      items: REGULATION_ITEMS,
      onCode: (code, i, total) => opts.progress?.(`세관장확인 조회 중 ${i + 1}/${total} ${code}`),
    });
    const chem = await buildChemBaseline({
      adapters: chemAdapters,
      items: REGULATION_ITEMS,
      onLookup: (item, source, i, total) =>
        opts.progress?.(`A·B·C 조회 중 ${i + 1}/${total} ${item.no}. ${item.nameKo} ${source}`),
    });
    return { customs, chem };
  });
  const { customs, chem } = fetched;

  let customsFacts = check.factsFromCustoms(customs);
  let chemFacts = check.factsFromChem(chem);
  const failedSources = new Set<ChangeSource>([
    ...(customs.failures.length > 0 ? (["customs"] as const) : []),
    ...chem.failures.map((f) => f.source),
  ]);

  log("");
  log("== 조회 건수");
  log(`세관장확인: 코드 ${customs.queriedCodeCount}개 조회, 요건 ${customsFacts.length}줄, 실패 ${customs.failures.length}개`);
  for (const s of CHEM_SOURCES) {
    const n = chemFacts.filter((f) => f.source === s).length;
    const fail = chem.failures.filter((f) => f.source === s).length;
    log(`${s}: 품목 ${REGULATION_ITEMS.length}개 조회, ${n}줄, 실패 ${fail}개`);
  }
  log(`다시 시도: ${retries.length}회`);
  for (const r of retries) log(`  다시 시도 ${r.attempt}번째: ${r.reason}`);
  for (const f of customs.failures) log(`  실패 세관장확인 ${f.hsCode}: ${f.error}`);
  for (const f of chem.failures) log(`  실패 ${f.source} ${f.no}. ${f.nameKo}: ${f.error}`);

  // ---- 2. DB의 현재 상태 읽기 ----
  const db = isReal ? createSupabaseAdminClient() : null;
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
    throw e instanceof Error ? e : new Error(msg);
  };

  if (db) {
    const missing: string[] = [];
    try {
      const c = await check.loadTable(db, "regulation_customs_requirements");
      const h = await check.loadTable(db, "regulation_chem_facts");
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
    const fake = check.customsFact({
      hs_code: "2841610000",
      law_code: "99",
      law_name: "시험용 가짜 법령",
      agency_code: "999",
      agency_name: "시험 기관",
      document_name: "시험 서류",
      start_date: "20261130",
    });
    customsFacts = [...customsFacts, fake];
    log("");
    log("== 시험용으로 바꾼 것 (메모리 안에서만)");
    if (removed) log(`뺀 줄: 세관장확인 ${removed.keyValue} ${removed.label}`);
    if (changedIdx >= 0) {
      const f = chemFacts[changedIdx];
      log(`값 바꾼 줄: ${f.source} ${f.keyValue} ${f.label}`);
    }
    log(`더한 줄: 세관장확인 ${fake.keyValue} ${fake.label}`);
  }

  // ---- 4. 비교 ----
  const c1 = check.planTable("regulation_customs_requirements", existingCustoms, customsFacts, failedSources);
  const c2 = check.planTable("regulation_chem_facts", existingChem, chemFacts, failedSources);
  plan = { tables: [c1.plan, c2.plan], changes: [...c1.changes, ...c2.changes] };
  const changes = plan.changes;

  log("");
  log("== 비교 결과");
  for (const t of plan.tables) {
    const name = TABLE_LABEL[t.table];
    if (t.firstRun) {
      log(`${name}: 표가 비어 있음 → 기준 저장 ${t.insert.length}줄 (바뀐 내역은 남기지 않음)`);
      continue;
    }
    const isCustoms = t.table === "regulation_customs_requirements";
    const n = (type: string) =>
      changes.filter((c) => isCustoms === (c.source === "customs") && c.change_type === type).length;
    log(
      `${name}: 추가 ${n("추가")} / 삭제 ${n("삭제")} / 값 변경 ${n("값 변경")} / 그대로 ${t.touch.length}줄` +
        (t.skippedDeleteSources.length ? ` (조회 실패로 삭제 판단 건너뜀: ${t.skippedDeleteSources.join(", ")})` : ""),
    );
  }

  log("");
  log("== 바뀐 내역");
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
    log(`[${c.change_type}] ${src} | ${who} | ${c.key} | ${c.field} | ${what} | 해당: ${c.applies}`);
  }

  // ---- 5. 저장 ----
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

  // ---- 6. 알림 메일 ----
  const notification: RunResult["notification"] = { sent: false, mode: null, recipients: 0 };
  let notifyNote = "알림 안 함";
  if (notify) {
    const alertFailures: AlertFailure[] = [
      ...customs.failures.map((f) => ({
        source: "customs" as const,
        itemLabel: `${f.hsCode} (${f.items.map((it) => `${it.no}. ${it.nameKo}`).join(", ")})`,
      })),
      ...chem.failures.map((f) => ({ source: f.source, itemLabel: `${f.no}. ${f.nameKo}` })),
    ];
    // 받는 사람 = 표(regulation_alert_recipients)의 enabled 주소 + REGULATION_ALERT_TO. 겹치면 한 번.
    // dry-run이어도 표는 읽기만 한다. 샘플 실행(db 없음)은 환경 변수 주소만.
    const recipients = await getAlertRecipientEmails(db, getAlertRecipients());
    const to = recipients.emails;
    const message = buildRegulationAlert({ changes, failures: alertFailures, date: seoulDate(startedAt), to });
    log("");
    log("== 알림 메일");
    if (recipients.tableError) log(`주의: ${recipients.tableError}`);
    log(`받는 사람 ${to.length}명 (표 ${recipients.fromTable}명, 환경 변수 ${recipients.fromEnv}명, 겹친 주소는 한 번)`);
    if (!message) {
      notification.reason = "바뀐 내역 없음";
      notifyNote = "알림 없음(바뀐 내역 없음)";
      log("바뀐 내역이 없어 메일을 보내지 않습니다.");
    } else {
      const sent = await getEmailAdapter(log).send(message);
      notification.sent = true;
      notification.mode = sent.mode;
      notification.recipients = to.length;
      if (sent.warning) notification.warning = sent.warning;
      // note에는 주소 대신 건수만 남긴다.
      notifyNote = `알림 ${sent.mode === "mock" ? "모의 발송" : "실제 발송"} ${changes.length}건(받는 사람 ${to.length}명)`;
    }
  }

  // ---- 7. 수집 기록 ----
  if (dbWritten) {
    await recordRuns({ startedAt, customs, chem, customsFacts, chemFacts, plan, retries, notifyNote });
    log("");
    log("DB에 저장했습니다. collection_runs에 2줄 기록했습니다.");
  }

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
  };
}

function chemCount(facts: Fact[], chem: ChemBaseline, s: "A" | "B" | "C") {
  return {
    rows: facts.filter((f) => f.source === s).length,
    failures: chem.failures.filter((f) => f.source === s).length,
  };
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
  dbError?: string;
}): Promise<void> {
  const summarize = (table: TableName, sources: ChangeSource[]) => {
    const t = r.plan?.tables.find((x) => x.table === table);
    if (!t) return "비교 전 실패";
    if (t.firstRun) return `기준 저장 ${t.insert.length}줄`;
    const n = (type: string) =>
      r.plan!.changes.filter((c) => sources.includes(c.source) && c.change_type === type).length;
    return `추가 ${n("추가")} / 삭제 ${n("삭제")} / 값 변경 ${n("값 변경")}`;
  };
  const retriesOf = (isCustoms: boolean) =>
    r.retries.filter((e) => (e.apiName === "세관장확인 API") === isCustoms).length;
  const note = (table: TableName, sources: ChangeSource[], isCustoms: boolean) =>
    [summarize(table, sources), `다시 시도 ${retriesOf(isCustoms)}회`, r.notifyNote].filter(Boolean).join(" / ");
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
    note: note("regulation_customs_requirements", ["customs"], true),
  });
  await recordCollectionRun({
    source: COLLECTION_SOURCE.chem,
    startedAt: r.startedAt,
    success: dbOk && chemErrors.length === 0,
    error: errorText(chemErrors),
    itemCount: r.chemFacts.length,
    note: note("regulation_chem_facts", ["A", "B", "C"], false),
  });
}
