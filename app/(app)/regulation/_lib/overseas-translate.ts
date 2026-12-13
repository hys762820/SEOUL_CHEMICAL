// 해외 문서 제목 한국어 번역(문서마다 한 번만). 결과는 regulation_overseas_docs.title_ko 에 저장하고 화면은 저장한 값만 읽는다.
// - 대상: title_ko 가 빈 줄(새로 찾은 문서, 지난번에 실패한 문서). 오래된 줄부터(id 순).
// - 하루 상한: REGULATION_TRANSLATE_DAILY_LIMIT(선택, 기본 200건). 오늘(서울 날짜) 이미 번역한 줄 수(title_ko_at)를 빼고 남은 만큼만.
// - 묶음 20개씩 한 번에 보낸다(요청 1번 = 묶음 1개). 개수·순서가 안 맞거나 오류면 그 묶음은 저장하지 않고 다음 실행에서 다시 한다.
// - 키(ANTHROPIC_API_KEY)가 없으면 번역하지 않는다(지어낸 번역을 저장하지 않음).
// - dry-run 은 API 를 부르지 않고 대상 수와 예상 요청 수만 보여 준다.
// - 실행 기록: collection_runs source "regulation-translate-overseas"(dry-run·키 없음은 남기지 않음), note 에 번역·실패 건수와 실패 종류.
//   해외 확인 실행(regulation-overseas-*)과 이름을 나눠, 연속 실패 팝업·해외 "마지막 확인" 시각에 섞이지 않게 했다.
// 매일 해외 확인(run-overseas-check, overseas-check.ts runOverseasCheck)이 끝날 때와 run-overseas-check.mjs --translate-titles 가 쓴다.

import { BROAD_TERMS_CS } from "./chem-broad";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import { KOTRA_SOURCES } from "../_adapters/overseas/kotra/types";
import { TranslateError, getTitleTranslator, hasTranslateKey, translateModel, type TranslateErrorKind } from "../_adapters/translator";

const TABLE = "regulation_overseas_docs";
export const TRANSLATE_RUN_SOURCE = "regulation-translate-overseas";
export const TRANSLATE_BATCH_SIZE = 20;
export const DEFAULT_DAILY_LIMIT = 200;

export function dailyLimit(): number {
  const n = Number(process.env.REGULATION_TRANSLATE_DAILY_LIMIT);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_DAILY_LIMIT;
}

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

export type TranslateRunResult = {
  dryRun: boolean;
  hasKey: boolean;
  model: string;
  limit: number;
  translatedToday: number; // 오늘 이미 번역한 줄 수(실행 전)
  pending: number; // 번역이 빈 줄 전체
  targets: number; // 이번에 할 줄(상한 안)
  requests: number; // 보낸(dry-run 은 보낼) 요청 수 = 묶음 수
  translated: number;
  failed: number;
  failedByKind: Partial<Record<TranslateErrorKind, number>>;
  perSite: Record<string, { targets: number; translated: number; failed: number }>;
  samples: { source: string; title: string; titleKo: string }[];
  seconds: number;
};

export async function translateOverseasTitles(opts: {
  db: SupabaseClient;
  dryRun: boolean;
  /** 이번 실행에서 번역할 최대 건수(--translate-titles --limit=N). 하루 상한보다 크면 하루 상한이 이긴다 */
  maxCount?: number;
  log: (line: string) => void;
}): Promise<TranslateRunResult> {
  const { db, dryRun, log } = opts;
  const startedAt = new Date();
  const t0 = Date.now();
  const limit = dailyLimit();
  const model = translateModel();
  const hasKey = hasTranslateKey();

  const todayStart = new Date(`${SEOUL_DAY.format(startedAt)}T00:00:00+09:00`).toISOString();
  const { count: doneToday, error: e1 } = await db.from(TABLE).select("id", { count: "exact", head: true }).gte("title_ko_at", todayStart);
  if (e1) throw new Error(`표 읽기 실패: ${e1.message}`);
  // 한국어 출처(KOTRA 동향 중국·일본, 2026-12-04)와 EU 수입 조치 변경 줄(44단계)·미국 무역위원회 조사 바뀜 줄(46단계)은 제목을 한국어로 만들어 번역하지 않는다
  const { data: pendingRows, error: e2 } = await db
    .from(TABLE)
    .select("id, source, title")
    .is("title_ko", null)
    .eq("is_active", true)
    .not("source", "in", `(${[...KOTRA_SOURCES, "eu-a2m", "us-itc"].join(",")})`)
    .not("matched_terms", "cs", BROAD_TERMS_CS) // 58단계: 화학 전반 줄은 화면에 없으므로 번역하지 않는다(품목을 더해 재매칭되면 그때 번역)
    .order("id");
  if (e2) throw new Error(`표 읽기 실패: ${e2.message}`);
  const pending = pendingRows ?? [];
  const room = Math.min(Math.max(0, limit - (doneToday ?? 0)), opts.maxCount ?? Number.POSITIVE_INFINITY);
  const targets = pending.slice(0, room);

  const result: TranslateRunResult = {
    dryRun,
    hasKey,
    model,
    limit,
    translatedToday: doneToday ?? 0,
    pending: pending.length,
    targets: targets.length,
    requests: Math.ceil(targets.length / TRANSLATE_BATCH_SIZE),
    translated: 0,
    failed: 0,
    failedByKind: {},
    perSite: {},
    samples: [],
    seconds: 0,
  };
  for (const r of targets) {
    const s = (result.perSite[String(r.source)] ??= { targets: 0, translated: 0, failed: 0 });
    s.targets += 1;
  }
  const siteName = (s: string) => SITE_BY_SOURCE[s as OverseasSource]?.siteKo ?? s;
  log(
    `== 제목 번역 (${dryRun ? "dry-run: API 를 부르지 않음" : "번역해서 저장"}) 키 ${hasKey ? "있음" : "없음"}, 모델 ${model}, 하루 상한 ${limit}건(오늘 이미 ${result.translatedToday}건)`,
  );
  log(`번역이 빈 줄 ${result.pending}건 → 이번 대상 ${result.targets}건${opts.maxCount !== undefined ? `(--limit ${opts.maxCount})` : ""}, 요청 ${result.requests}번(${TRANSLATE_BATCH_SIZE}건씩)`);
  for (const [s, v] of Object.entries(result.perSite)) log(`  ${siteName(s)} [${s}] ${v.targets}건`);

  if (dryRun || targets.length === 0) {
    result.requests = dryRun ? result.requests : 0;
    result.seconds = Math.round((Date.now() - t0) / 100) / 10;
    return result;
  }
  if (!hasKey) {
    log("키(ANTHROPIC_API_KEY)가 없어 번역하지 않았습니다. 화면에는 원문 제목만 보입니다.");
    result.requests = 0;
    result.seconds = Math.round((Date.now() - t0) / 100) / 10;
    return result;
  }

  const translator = getTitleTranslator();
  let sent = 0;
  let retried = false;
  for (let i = 0; i < targets.length; i += TRANSLATE_BATCH_SIZE) {
    const batch = targets.slice(i, i + TRANSLATE_BATCH_SIZE);
    sent += 1;
    try {
      const titles = batch.map(r => String(r.title));
      const ko = await translator.translateBatch(titles);
      // 실행당 추가 요청은 한 번만 허용한다. 첫 응답에서 통과한 제목은 다시 보내지 않는다.
      if (!retried && ko.includes(null)) {
        retried = true;
        sent++;
        try {
          await retryMissingTitles(titles, ko, subset => translator.translateBatch(subset, true));
        } catch {
          log("품질 재시도 실패. 먼저 통과한 번역은 저장합니다.");
        }
      }
      const at = new Date().toISOString();
      let skipped = 0;
      for (let k = 0; k < batch.length; k++) {
        const row = batch[k];
        const text = ko[k];
        if (!text) {
          // 그 항목 번역을 쓸 수 없음(원문 되풀이·한글 없음): 저장하지 않고 다음 실행에서 다시
          skipped += 1;
          result.failed += 1;
          result.failedByKind.quality = (result.failedByKind.quality ?? 0) + 1;
          result.perSite[String(row.source)].failed += 1;
          continue;
        }
        const { error } = await db.from(TABLE).update({ title_ko: text, title_ko_model: translator.model, title_ko_at: at }).eq("id", row.id);
        if (error) {
          result.failed++;
          result.failedByKind.api = (result.failedByKind.api ?? 0) + 1;
          result.perSite[String(row.source)].failed++;
          skipped++;
          continue;
        }
        result.translated += 1;
        result.perSite[String(row.source)].translated += 1;
        if (result.samples.length < 5) result.samples.push({ source: String(row.source), title: String(row.title), titleKo: text });
      }
      log(`  묶음 ${sent}: ${batch.length - skipped}건 번역${skipped ? `, ${skipped}건은 품질 또는 저장 오류로 미반영` : ""}`);
    } catch (e) {
      const kind: TranslateErrorKind = e instanceof TranslateError ? e.kind : "api";
      result.failed += batch.length;
      result.failedByKind[kind] = (result.failedByKind[kind] ?? 0) + batch.length;
      for (const row of batch) result.perSite[String(row.source)].failed += 1;
      log(`  묶음 ${sent}: ${batch.length}건 실패(${kind}: ${e instanceof Error ? e.message.slice(0, 120) : ""}) — 저장하지 않고 다음 실행에서 다시 함`);
      if (kind === "auth") {
        // 키가 틀리면 남은 묶음도 모두 실패하므로 멈춘다
        const rest = targets.slice(i + TRANSLATE_BATCH_SIZE);
        result.failed += rest.length;
        result.failedByKind.auth = (result.failedByKind.auth ?? 0) + rest.length;
        for (const row of rest) result.perSite[String(row.source)].failed += 1;
        break;
      }
    }
  }
  result.requests = sent;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const kinds = Object.entries(result.failedByKind).map(([k, n]) => `${k} ${n}`).join(", ");
  const note = `모델 ${model}, 대상 ${result.targets}건(빈 줄 ${result.pending}, 하루 상한 ${limit}), 요청 ${sent}번, 번역 ${result.translated}건, 실패 ${result.failed}건${kinds ? `(${kinds})` : ""}, ${result.seconds}초`;
  await recordCollectionRun({
    source: TRANSLATE_RUN_SOURCE,
    startedAt,
    success: result.failed === 0,
    error: result.failed ? `번역 실패 ${result.failed}건${kinds ? `: ${kinds}` : ""}` : undefined,
    itemCount: result.translated,
    note,
  });
  log(`== 번역 ${result.translated}건, 실패 ${result.failed}건${kinds ? `(${kinds})` : ""}, 요청 ${sent}번, ${result.seconds}초. collection_runs 에 ${TRANSLATE_RUN_SOURCE} 1줄 기록.`);
  return result;
}

export async function retryMissingTitles(titles: string[], ko: (string | null)[],
  retry: (titles: string[]) => Promise<(string | null)[]>) {
  const missing = ko.flatMap((v, i) => v === null ? [i] : []);
  if (!missing.length) return;
  const next = await retry(missing.map(i => titles[i]));
  if (next.length !== missing.length) return;
  missing.forEach((i, k) => { ko[i] = next[k]; });
}
