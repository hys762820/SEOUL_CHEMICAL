// 이 파일은 뉴스 수집 한 번 돌리기 역할을 한다. (매일 아침 예약 실행이 부른다)
// 출처(NewsData, 정부 보도자료, 꺼 두지 않았다면 네이버·KOTRA)를 받아 news_articles 표에 저장하고, 결과를 collection_runs 표에 출처마다 한 줄씩 남긴다.
//   - 오래된 기사를 먼저 지운다: 네이버는 저장 후 21일(네이버 약관: 서버 보관 최대 21일), 해외·KOTRA는 90일(무료 용량 지키기).
//   - API 키가 없어 샘플(가짜 기사)로 동작하는 출처는 저장하지 않는다. 가짜 기사가 DB에 섞이지 않게 하기 위해서다.
//   - 저장한 뒤 Claude API 가 기사 제목마다 "업무 관련 여부"를 판단하고, 영어·중국어 제목은 같은 요청에서 한국어로 옮긴다 (AI 판단).
//     NewsData·정부 보도자료·finlight 기사만 넣는다. 판단·번역이 실패해도 기사 저장은 그대로 두고, 다음 실행 때 다시 한다.
//   - 모든 출처를 받은 뒤 Claude API 가 최근 14일 기사 가운데 같은 사건을 다룬 기사를 찾아 적는다 (기록 이름 "news-ai").
//   - 한 출처가 실패해도 나머지 출처는 계속 진행하고, 실패도 기록한다.
//   - 세 출처는 동시에 받는다. 한 출처가 4분 안에 끝나지 않으면 "시간 초과"로 기록하고 기다리지 않는다.
//     (Vercel 은 5분이 지나면 실행을 끊으므로, 끊기기 전에 기록을 남기기 위해서다)
//   - 마지막에 Claude API 가 홈 "알아둘 소식" 후보(규칙 순서 맨 앞 15건)를 회사에 영향이 큰 순서로 매겨 news_home_picks 에 적는다 (기록 이름 "news-ai", 2026-12-07).
//   - 시작할 때 collection_runs 에 "news-start" 한 줄을 남긴다. "지금 수집" 버튼은 이 기록을 보고
//     수집이 돌고 있는 동안(그리고 10분 안에) 다시 수집하지 않는다.
//   - "지금 수집" 버튼은 해외(NewsData)를 최근 6시간 안에 받았으면 건너뛴다(하루 무료 200회 아끼기). 아침 예약 실행은 언제나 다 받는다.
// 네이버 기사는 번역·요약·판단 등 AI 처리를 절대 하지 않는다. (AI 는 newsdata·gov·finlight 기사만 읽어 온다. store.ts AI_SOURCES)

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import { getFinlightAdapter } from "../_adapters/finlight";
import { getForeignGovAdapter } from "../_adapters/foreign-gov";
import { getGovPressAdapter } from "../_adapters/gov-press";
import { getKotraNewsAdapter } from "../_adapters/kotra";
import { getKotraMarketAdapter } from "../_adapters/kotra-market";
import { getNaverNewsAdapter } from "../_adapters/naver-news";
import { getNewsDataAdapter } from "../_adapters/newsdata";
import type { NewsDataAdapter } from "../_adapters/newsdata/types";
import { getArticleAi, type JudgeInput } from "../_adapters/article-ai";
import { HOME_AI_CANDIDATES, pickHeadlines } from "./briefing";
import { loadNewsForHome } from "./screen-data";
import { shortSeoulDate } from "./text";
import { fetchChineseNews, fetchDomestic, fetchDomesticFromFinlight, fetchDomesticFromNewsData, fetchForeignGovPress, fetchGovPress, FINLIGHT_LOOKBACK_HOURS, fetchKotra, fetchOverseas, fetchOverseasTrade, type NewsArticle } from "./collect";
import { KO_TOPIC, KOTRA_ENABLED, NAVER_ENABLED, productKoName, ZH_TOPIC } from "./keywords";
import type { NewsRules } from "./rules";
import { deleteExpiredHiddenArticles, loadRules } from "./settings-store";
import {
  deleteOldNaverArticles,
  listStoryGroup,
  listUnjudged,
  NAVER_RETENTION_DAYS,
  OTHER_RETENTION_DAYS,
  deleteOldArticles,
  latestPublishedAt,
  saveArticles,
  saveHomePicks,
  saveJudgments,
  saveSameStory,
  type AiSource,
  type StoryGroup,
  type UnjudgedRow,
} from "./store";

/** 출처 하나의 수집 결과 */
export type SourceRunResult = {
  source: string; // collection_runs 의 source 값. 예: "news-naver"
  mode: "sample" | "real";
  fetched: number; // 받아서 거른 뒤 남은 기사 수
  saved: number; // 새로 저장한 기사 수 (이미 있던 주소는 빠짐)
  deleted?: number; // 오래되어 지운 기사 수 (네이버 21일, 해외·KOTRA 90일)
  translated?: number; // 번역 제목을 채운 기사 수 (해외만)
  judged?: number; // AI 가 업무 관련 여부를 판단한 기사 수
  irrelevant?: number; // 그중 "관련 적음"으로 본 기사 수
  aiUsd?: number; // AI 비용 (달러)
  translateError?: string; // AI 판단·번역 실패 내용 (기사 저장 성공 여부와 따로 본다)
  error?: string;
  skipped?: boolean; // 최근에 이미 받아서 이번에는 건너뜀 (해외 NewsData, "지금 수집" 버튼만)
};

/**
 * "지금 수집" 버튼에서 해외(NewsData)를 건너뛰는 시간. 마지막으로 해외를 정상 수집한 지 이 시간이 안 지났으면 건너뛴다.
 * NewsData 무료는 하루 200회이고 수집 1번에 최대 27회(NEWSDATA_RUN_BUDGET)를 쓰는데, 최근 48시간 기사만 주므로
 * 몇 시간 만에 다시 받아도 새 기사가 거의 없다. 국내(네이버)·KOTRA 는 사용량이 넉넉해 매번 받는다.
 */
export const OVERSEAS_SKIP_HOURS = 6;

/**
 * 수집 1번에 NewsData 를 부르는 최대 횟수 (2026-12-10).
 * NewsData 무료 요금제는 하루 200회와 함께 "15분에 30회" 제한이 있다. 예전에는 수집 1번에 최대 약 60회
 * (무역 이슈 13 + 국내 29 + 중국 원문 9 + 해외 품목 9)를 연달아 불러 30회쯤에서 막혔고,
 * 12-09 13시·12-10 7시 수집이 "일부만 수집"으로 끝났다. 여유를 두고 27회에서 멈춘다(오류로 치지 않는다).
 */
export const NEWSDATA_RUN_BUDGET = 27;

/**
 * NewsData 를 연달아 부를 때 사이에 두는 쉬는 시간 (2026-12-11).
 * 12-11 13시 수집은 27회 한도 안이었는데도 "짧은 시간에 요청이 너무 많다"(응답 429)로 국내 기사 일부를 못 받았다.
 * 그 15분 안에 다른 수집은 없었으므로(collection_runs 확인), 몇 초 안에 몰아서 부른 것이 원인으로 보인다.
 * 2초씩 쉬면 27회에 약 1분이 더 걸리고, 한 단계 제한 시간(4분) 안에 들어간다.
 */
export const NEWSDATA_CALL_GAP_MS = 2000;

/**
 * NewsData 를 부른 횟수를 세고, 한도에 닿으면 더 부르지 않고 빈 결과를 준다(다음 쪽 없음 → 그 검색이 자연스럽게 끝남).
 * 한도에 닿은 것은 오류가 아니라 "나머지는 다음 수집 때"라서 수집 상태를 실패로 만들지 않는다.
 */
export function withRequestBudget(adapter: NewsDataAdapter, budget: number, gapMs = NEWSDATA_CALL_GAP_MS) {
  let used = 0;
  let reached = false;
  const wrapped: NewsDataAdapter = {
    mode: adapter.mode,
    async search(query, page, options) {
      if (used >= budget) {
        reached = true;
        return { items: [] };
      }
      if (used > 0 && gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
      used += 1;
      return adapter.search(query, page, options);
    },
  };
  return { adapter: wrapped, used: () => used, reached: () => reached };
}

/** NewsData 에서 받는 묶음 4가지 */
export type NewsDataGroup = "trade" | "domestic" | "chinese" | "products";

/**
 * 수집 시각(서울)에 따른 NewsData 묶음 순서 (2026-12-10).
 * 한 번에 27회까지만 부르므로, 오전(7시)과 오후(13시)가 서로 반대쪽 끝부터 받는다.
 * 오전: 무역 이슈 → 해외 품목 → 중국 원문 → 국내 / 오후: 국내 → 중국 원문 → 해외 품목 → 무역 이슈.
 * NewsData 는 최근 48시간 기사를 주므로 하루에 한 번씩만 받아도 빠지는 기사가 거의 없다.
 */
export function newsDataOrder(now: Date): NewsDataGroup[] {
  const seoulHour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(now)) % 24;
  return seoulHour < 12 ? ["trade", "products", "chinese", "domestic"] : ["domestic", "chinese", "products", "trade"];
}

/** 해외(NewsData)를 마지막으로 정상 수집한 지 OVERSEAS_SKIP_HOURS 시간이 안 지났는지. 기록을 못 읽으면 false (받는다). */
async function overseasCollectedRecently(): Promise<boolean> {
  const since = new Date(Date.now() - OVERSEAS_SKIP_HOURS * 60 * 60 * 1000).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from("collection_runs")
    .select("started_at")
    .eq("source", "news-newsdata")
    .eq("success", true)
    .gte("started_at", since)
    .limit(1);
  return !error && (data?.length ?? 0) > 0;
}

type Step = {
  source: string;
  mode: "sample" | "real";
  /** 기사를 받아 온다. 일부만 실패하면 warn 으로 알리고 받은 만큼 돌려준다. */
  fetch: (warn: (message: string) => void) => Promise<NewsArticle[]>;
  /** 저장 전에 할 일. 네이버의 21일 지난 기사 지우기. 지운 건수를 돌려준다. */
  before?: () => Promise<number>;
  /** 지운 기사를 기록에 적을 때 쓰는 말. 예: "21일 지난 네이버 기사" */
  deletedLabel?: string;
  /** 저장 뒤에 할 일. AI 판단(업무 관련 여부, 영어·중국어 제목 번역) */
  after?: () => Promise<AiJudgeResult>;
};

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** 한 출처가 이 시간 안에 끝나지 않으면 "시간 초과"로 기록한다. (Vercel 최대 5분보다 짧게) */
const STEP_DEADLINE_MS = 4 * 60 * 1000;

/** 오류 문구가 너무 길어지지 않게 같은 것은 합치고 5개까지만 적는다. */
function joinErrors(errors: string[]): string {
  const unique = [...new Set(errors)];
  return unique.length <= 5 ? unique.join(" / ") : `${unique.slice(0, 5).join(" / ")} 외 ${unique.length - 5}건`;
}

/** 출처 하나를 받아 저장하고 collection_runs 에 기록한다. 예외를 밖으로 던지지 않는다. */
async function runStep(step: Step, fetchedAt: string, ctx: { timedOut: boolean }, startedAt: Date): Promise<SourceRunResult> {
  const result: SourceRunResult = { source: step.source, mode: step.mode, fetched: 0, saved: 0 };
  const errors: string[] = [];

  if (step.before) {
    try {
      result.deleted = await step.before();
    } catch (e) {
      errors.push(message(e));
    }
  }

  // 키가 없어 샘플로 동작하면 받아 오지도, 저장하지도 않는다.
  if (step.mode === "real") {
    try {
      const articles = await step.fetch((m) => errors.push(m));
      result.fetched = articles.length;
      result.saved = await saveArticles(articles, fetchedAt);
    } catch (e) {
      errors.push(message(e));
    }
  }
  if (errors.length > 0) result.error = joinErrors(errors);

  if (step.mode === "real" && step.after) {
    try {
      Object.assign(result, await step.after());
    } catch (e) {
      result.translateError = message(e);
    }
  }

  const notes = [
    step.mode === "sample" ? "API 키 없음: 샘플 구현이라 저장하지 않음" : `가져온 ${result.fetched}건, 새로 저장 ${result.saved}건`,
  ];
  if (result.deleted !== undefined) notes.push(`${step.deletedLabel ?? "오래된 기사"} ${result.deleted}건 삭제`);
  notes.push(...aiNotes(result));

  // 이미 "시간 초과"로 기록했으면 두 번 적지 않는다.
  if (ctx.timedOut) return result;
  await recordCollectionRun({
    source: step.source,
    startedAt,
    success: !result.error,
    error: result.error,
    itemCount: result.saved,
    note: notes.join(", "),
  });

  return result;
}

/** 출처 하나를 돌리되, 4분 안에 끝나지 않으면 "시간 초과"로 기록하고 먼저 돌아온다. */
async function runStepWithDeadline(step: Step, fetchedAt: string): Promise<SourceRunResult> {
  const startedAt = new Date();
  const ctx = { timedOut: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SourceRunResult>((resolve) => {
    timer = setTimeout(async () => {
      ctx.timedOut = true;
      const error = `시간 초과: ${STEP_DEADLINE_MS / 60000}분 안에 끝나지 않아 멈췄습니다 (외부 서비스가 느림). 받은 기사가 있으면 일부만 저장됐을 수 있습니다`;
      await recordCollectionRun({ source: step.source, startedAt, success: false, error, note: "시간 초과" });
      resolve({ source: step.source, mode: step.mode, fetched: 0, saved: 0, error });
    }, STEP_DEADLINE_MS);
  });
  try {
    return await Promise.race([runStep(step, fetchedAt, ctx, startedAt), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** AI 판단 한 번의 결과 */
type AiJudgeResult = { translated: number; judged: number; irrelevant: number; aiUsd: number };

/** 1달러를 원으로 (기록에 "약 몇 원"으로 적을 때만 쓰는 대략값) */
const KRW_PER_USD = 1450;

/** 기록에 남길 AI 판단 문구. "번역 실패:" 는 수집 상태 표시(screen-data.ts)가 찾는 말이라 바꾸지 않는다 */
function aiNotes(r: SourceRunResult): string[] {
  const notes: string[] = [];
  if (r.translated) notes.push(`제목 번역 ${r.translated}건`);
  if (r.judged) notes.push(`AI 판단 ${r.judged}건(관련 적음 ${r.irrelevant ?? 0}건)`);
  if (r.aiUsd) notes.push(`AI 비용 약 ${Math.round(r.aiUsd * KRW_PER_USD)}원`);
  if (r.translateError) notes.push(`번역 실패: ${r.translateError}`);
  return notes;
}

/** AI 에게 알려 줄 "어느 칸의 기사인지" */
export function aiKind(source: AiSource, r: Pick<UnjudgedRow, "section" | "category" | "topic">): string {
  if (source === "gov") return r.section === "해외" ? "해외 정부 발표" : "국내 정부 보도자료";
  if (source === "finlight") return `국내 경제 뉴스 · ${r.category || "분류 없음"}`;
  if (r.section === "국내" || r.topic === KO_TOPIC) return `국내 뉴스 · ${r.category || "분류 없음"}`;
  if (r.topic === ZH_TOPIC) return `중국 원문 뉴스 · ${productKoName(r.category) || "품목 없음"}`;
  if (r.topic) return `해외 무역 이슈 · ${r.topic}`;
  return `해외 품목 뉴스 · ${productKoName(r.category) || "품목 없음"}`;
}

/**
 * 아직 AI 판단이 없는 기사를 판단해 저장한다 (영어·중국어 제목은 같은 요청에서 번역도 한다).
 * ANTHROPIC_API_KEY 가 없으면(샘플) 아무것도 하지 않는다. 네이버·KOTRA 기사는 넣지 않는다.
 */
async function judgeArticles(source: AiSource, rules: NewsRules): Promise<AiJudgeResult> {
  const empty = { translated: 0, judged: 0, irrelevant: 0, aiUsd: 0 };
  const ai = getArticleAi();
  if (ai.mode === "sample") return empty;

  const { rows, idsByLink } = await listUnjudged(source, 80);
  if (rows.length === 0) return empty;

  const inputs: JudgeInput[] = rows.map((r) => ({
    title: r.title,
    kind: aiKind(source, r),
    // 해외 칸의 영어·중국어 제목 가운데 아직 번역이 없는 것만 번역한다 (국내 기사는 한국어)
    translate: (source === "newsdata" || source === "gov") && r.section === "해외" && r.topic !== KO_TOPIC && !r.translated_title,
  }));
  const { results, usd } = await ai.judge(inputs, rules.activeProducts.map((p) => p.ko));
  const done = rows.flatMap((r, i) => {
    const j = results[i];
    return j ? [{ ids: idsByLink.get(r.link) ?? [r.id], relevant: j.relevant, reason: j.reason, titleKo: j.titleKo }] : [];
  });
  await saveJudgments(done);
  return {
    translated: done.filter((d) => d.titleKo).length,
    judged: done.length,
    irrelevant: done.filter((d) => !d.relevant).length,
    aiUsd: usd,
  };
}

/** 같은 기사 찾기 기록 이름 */
export const AI_SOURCE = "news-ai";
/** 홈 순위 결과 이름 ("지금 수집" 안내용. collection_runs 에는 AI_SOURCE 로 적는다) */
export const HOME_RANK_SOURCE = "news-ai-home";

/**
 * 최근 14일 기사 가운데 같은 사건을 다룬 기사를 AI 로 찾아 적는다 (해외·중국·국내 칸을 따로 본다).
 * 찾기를 마치지 않은 기사(ai_dup_checked = false)만 "새 기사"로 넣고, 이미 마친 대표 기사들과 비교한다.
 * 결과를 collection_runs 에 "news-ai" 로 남긴다. 예외를 밖으로 던지지 않는다.
 */
async function findSameStories(): Promise<SourceRunResult> {
  const ai = getArticleAi();
  const result: SourceRunResult = { source: AI_SOURCE, mode: ai.mode, fetched: 0, saved: 0 };
  if (ai.mode === "sample") return result;
  const startedAt = new Date();
  let usd = 0;
  let found = 0;
  const errors: string[] = [];

  for (const group of ["해외", "중국", "국내"] as StoryGroup[]) {
    try {
      const rows = await listStoryGroup(group, ZH_TOPIC);
      // 같은 주소가 두 줄(분류가 둘)이면 하나만 본다
      const byLink = new Map<string, (typeof rows)[number]>();
      for (const r of rows) if (!byLink.has(r.link)) byLink.set(r.link, r);
      const unique = [...byLink.values()];
      const fresh = unique.filter((r) => !r.ai_dup_checked).slice(0, 120);
      if (fresh.length === 0) continue;
      // 비교 대상: 찾기를 마친 기사 가운데 대표(다른 기사와 같다고 표시되지 않은 것), 최근 것 250개까지
      const known = unique.filter((r) => r.ai_dup_checked && !r.ai_same_as).slice(-250);
      const label = (r: (typeof rows)[number]) => (r.translated_title ? `${r.translated_title} (${r.title})` : r.title);
      const res = await ai.findSameStory(
        fresh.map((r) => ({ id: r.id, title: label(r) })),
        known.map((r) => ({ id: r.id, title: label(r) })),
      );
      usd += res.usd;
      const linkOf = new Map(unique.map((r) => [r.id, r.link]));
      const same = res.pairs.flatMap((p) => {
        const sameAsLink = linkOf.get(p.sameAs);
        return sameAsLink ? [{ id: p.id, sameAsLink }] : [];
      });
      // 같은 주소의 다른 줄도 함께 표시한다
      const checkedIds = rows.filter((r) => fresh.some((f) => f.link === r.link)).map((r) => r.id);
      const sameAll = same.flatMap((s) => {
        const link = linkOf.get(s.id);
        return rows.filter((r) => r.link === link).map((r) => ({ id: r.id, sameAsLink: s.sameAsLink }));
      });
      await saveSameStory(checkedIds, sameAll);
      found += same.length;
      result.fetched += fresh.length;
    } catch (e) {
      errors.push(`${group}: ${message(e)}`);
    }
  }

  result.saved = found;
  result.aiUsd = usd;
  if (errors.length) result.translateError = joinErrors(errors);
  if (result.fetched === 0 && !result.translateError) return result; // 새로 볼 기사가 없으면 기록하지 않는다
  const notes = [`새 기사 ${result.fetched}건 확인, 같은 기사 ${found}건 찾음`];
  if (usd) notes.push(`AI 비용 약 ${Math.round(usd * KRW_PER_USD)}원`);
  await recordCollectionRun({
    source: AI_SOURCE,
    startedAt,
    success: errors.length === 0,
    error: errors.length ? joinErrors(errors) : undefined,
    itemCount: found,
    note: notes.join(", "),
  });
  return result;
}

/**
 * 홈 "알아둘 소식" 순위를 AI 로 매겨 news_home_picks 에 적는다 (2026-12-07 사용자 결정).
 * 후보는 화면과 같은 규칙(pickHeadlines: 위험 신호 먼저, 숨긴 기사 제외)의 맨 앞 15건.
 * 네이버 기사는 넣지 않는다(약관). AI 키가 없거나 실패하면 순위를 비워 두어 화면은 규칙 순서로 보인다.
 * 결과를 collection_runs 에 "news-ai" 로 남긴다. 예외를 밖으로 던지지 않는다.
 */
export async function rankHomeNews(rules: NewsRules): Promise<SourceRunResult> {
  const ai = getArticleAi();
  // 결과 이름은 "지금 수집" 안내에서 같은 기사 찾기와 구분하려고 따로 둔다 (기록은 "news-ai" 로 남긴다)
  const result: SourceRunResult = { source: HOME_RANK_SOURCE, mode: ai.mode, fetched: 0, saved: 0 };
  if (ai.mode === "sample") return result;
  const startedAt = new Date();
  try {
    const data = await loadNewsForHome();
    const domestic = data.domestic.ok && data.domestic.data.mode === "db" ? [...data.domestic.data.products, ...data.domestic.data.issues].flatMap((g) => g.articles) : [];
    const overseas = data.overseas.ok && data.overseas.data.mode === "db" ? data.overseas.data.articles : [];
    const domesticUrls = new Set(domestic.map((a) => a.url));
    const candidates = pickHeadlines(domestic, overseas, data.productWords, { keepOrder: NAVER_ENABLED, now: data.now })
      .filter((a) => a.source !== "naver") // 네이버 기사는 AI 에 넣지 않는다 (약관)
      .slice(0, HOME_AI_CANDIDATES);
    result.fetched = candidates.length;
    const items = candidates.map((a, i) => ({
      id: i + 1,
      title: a.titleKo && a.titleKo !== a.title ? `${a.titleKo} (${a.title})` : a.title,
      meta: [
        domesticUrls.has(a.url) ? (a.source === "gov" ? "국내 정부 발표" : "국내") : a.source === "gov" ? "해외 정부 발표" : "해외",
        a.press,
        a.publishedAt ? shortSeoulDate(a.publishedAt) : "",
      ].filter(Boolean).join(" · "),
    }));
    const { ranking, usd } = await ai.rankHome(items, rules.activeProducts.map((p) => p.ko));
    result.aiUsd = usd;
    const rows = ranking.map((r, i) => ({ link: candidates[r.id - 1].url, rank: i + 1, reason: r.reason }));
    await saveHomePicks(rows);
    result.saved = rows.length;
  } catch (e) {
    result.translateError = message(e);
  }
  const notes = [`홈 소식 후보 ${result.fetched}건 순위 매김 ${result.saved}건`];
  if (result.aiUsd) notes.push(`AI 비용 약 ${Math.round(result.aiUsd * KRW_PER_USD)}원`);
  await recordCollectionRun({
    source: AI_SOURCE,
    startedAt,
    success: !result.translateError,
    error: result.translateError ? `홈 순위: ${result.translateError}` : undefined,
    itemCount: result.saved,
    note: notes.join(", "),
  }).catch(() => undefined);
  return result;
}

/** 수집 시작 기록의 source 이름. "지금 수집" 버튼이 이 기록으로 수집 중인지 안다. */
export const START_SOURCE = "news-start";

/**
 * 세 출처를 동시에 수집한다. 출처마다 결과를 돌려준다.
 * trigger 는 기록에 남길 시작 이유 (예: "예약 실행", "지금 수집 버튼 · 직원 이메일")
 */
/**
 * options.skipRecentOverseas: "지금 수집" 버튼일 때 true. 해외를 최근 6시간 안에 받았으면 해외는 건너뛴다(사용량 절약).
 * 매일 아침 예약 실행은 언제나 세 출처를 모두 받는다.
 */
export async function runNewsCollection(
  trigger = "예약 실행",
  options: { skipRecentOverseas?: boolean } = {},
): Promise<SourceRunResult[]> {
  // 한 번의 실행에서 저장한 기사는 같은 저장 시각을 갖는다. 화면은 이 값으로 최근 묶음을 먼저 보여 준다.
  const fetchedAt = new Date().toISOString();
  // 시작 기록: 수집이 도는 동안 "지금 수집"을 또 누르면 이 기록 때문에 막힌다.
  await recordCollectionRun({ source: START_SOURCE, startedAt: new Date(fetchedAt), success: true, note: `수집 시작 (${trigger})` });
  // 기본 규칙에 직원이 "품목·키워드" 화면에서 바꾼 것(켜고 끈 품목, 더한 검색어·제외어)을 더한다.
  const rules = await loadRules();

  const naver = getNaverNewsAdapter();
  const newsdata = getNewsDataAdapter();
  const kotra = getKotraNewsAdapter();
  const kotraMarket = getKotraMarketAdapter();
  const gov = getGovPressAdapter();
  const foreignGov = getForeignGovAdapter();
  const finlight = getFinlightAdapter();

  const steps: Step[] = [
    {
      source: "news-naver",
      mode: naver.mode,
      // 무역 이슈 → 품목 순서로, 각 묶음 안에서는 네이버가 준 순서대로 이어 붙여 저장한다.
      fetch: async (warn) => {
        const { issues, products } = await fetchDomestic(naver, rules, warn);
        return [...issues, ...products].flatMap((g) => g.articles);
      },
      // 21일 지난 네이버 기사를 지우고, 이미 지워진 기사의 오래된 숨김 기록(제목·주소)도 지운다 (네이버 약관)
      before: async () => {
        const deleted = await deleteOldNaverArticles();
        await deleteExpiredHiddenArticles().catch((e) =>
          console.warn("[news] 오래된 숨김 기록 지우기 실패:", e instanceof Error ? e.message : e),
        );
        return deleted;
      },
      deletedLabel: `${NAVER_RETENTION_DAYS}일 지난 네이버 기사`,
    },
    {
      source: "news-newsdata",
      mode: newsdata.mode,
      // 묶음: 무역 이슈 주제(7개, 최대 13회), 국내 기사(네이버를 끈 경우, 최대 29회: 이슈 제목 8 + 품목 제목 7 + 품목 본문 14),
      // 중국 원문 뉴스(최대 9회), 해외 품목(9묶음, 9회). 수집 1번에 NEWSDATA_RUN_BUDGET(27회)까지만 부르고,
      // 오전·오후가 서로 반대 순서로 받는다(newsDataOrder). 15분에 30회 제한에 걸리지 않게 하기 위해서다 (2026-12-10).
      fetch: async (warn) => {
        let stopped = false;
        const stop = (m: string) => {
          stopped = true;
          warn(m);
        };
        const budget = withRequestBudget(newsdata, NEWSDATA_RUN_BUDGET);
        const nd = budget.adapter;
        const got: NewsArticle[] = [];
        for (const group of newsDataOrder(new Date())) {
          if (stopped) break;
          if (group === "trade") got.push(...(await fetchOverseasTrade(nd, stop, rules)));
          if (group === "domestic" && !NAVER_ENABLED) {
            const { issues, products } = await fetchDomesticFromNewsData(nd, stop, rules);
            got.push(...[...issues, ...products].flatMap((g) => g.articles));
          }
          if (group === "chinese") got.push(...(await fetchChineseNews(nd, stop, rules)));
          if (group === "products") got.push(...(await fetchOverseas(nd, warn, rules)));
        }
        if (budget.reached()) console.log(`[news] NewsData ${budget.used()}회 사용, 이번 수집 한도(${NEWSDATA_RUN_BUDGET}회)에 닿아 나머지는 다음 수집 때 받습니다`);
        return got;
      },
      after: () => judgeArticles("newsdata", rules),
      before: () => deleteOldArticles("newsdata"),
      deletedLabel: `${OTHER_RETENTION_DAYS}일 지난 해외 기사`,
    },
    {
      source: "news-kotra",
      mode: kotraMarket.mode,
      fetch: (warn) => fetchKotra(kotraMarket, kotra, rules, warn),
      before: () => deleteOldArticles("kotra"),
      deletedLabel: `${OTHER_RETENTION_DAYS}일 지난 KOTRA 기사`,
    },
    {
      // 정부 보도자료 (국내: 산업통상부·재정경제부·관세청 RSS, 해외: 미국 관보·USTR·EU 집행위원회).
      // 키·사용량 제한이 없어 "지금 수집" 버튼에서도 매번 받는다. 해외 정부 발표의 영어 제목은 저장 뒤 한국어로 번역한다.
      source: "news-gov",
      mode: gov.mode,
      fetch: async (warn) => [...(await fetchGovPress(gov, warn, rules)), ...(await fetchForeignGovPress(foreignGov, warn, rules))],
      after: () => judgeArticles("gov", rules),
      before: () => deleteOldArticles("gov"),
      deletedLabel: `${OTHER_RETENTION_DAYS}일 지난 정부 보도자료`,
    },
    {
      // 한국어 경제 뉴스 (finlight 무료: 한 달 5,000회, 12시간 늦게 들어옴). 지난번에 받은 가장 최근 기사 2시간 전부터 받는다
      // (처음이거나 오래 쉬었으면 최근 36시간). 한 번에 보통 수 회~10여 회를 쓴다.
      source: "news-finlight",
      mode: finlight.mode,
      fetch: async (warn) => {
        const floor = Date.now() - FINLIGHT_LOOKBACK_HOURS * 60 * 60 * 1000;
        const last = await latestPublishedAt("finlight").catch(() => undefined);
        const since = new Date(Math.max(floor, last ? new Date(last).getTime() - 2 * 60 * 60 * 1000 : floor)).toISOString();
        const { issues, products } = await fetchDomesticFromFinlight(finlight, warn, rules, since);
        return [...issues, ...products].flatMap((g) => g.articles);
      },
      after: () => judgeArticles("finlight", rules),
      before: () => deleteOldArticles("finlight"),
      deletedLabel: `${OTHER_RETENTION_DAYS}일 지난 finlight 기사`,
    },
  ];

  // 세 출처는 서로 상관없으므로 동시에 받는다. (차례로 받으면 5분을 넘길 수 있다)
  // 꺼 둔 출처는 받지 않는다 (네이버·KOTRA: 이용 약관 확인 전까지 꺼 둠, keywords.ts 의 NAVER_ENABLED·KOTRA_ENABLED)
  const enabled = steps.filter(
    (s) => (s.source !== "news-naver" || NAVER_ENABLED) && (s.source !== "news-kotra" || KOTRA_ENABLED),
  );
  // 네이버를 꺼도 오래된 숨김 기록(제목·주소)과 예전에 저장된 네이버 기사는 계속 정리한다
  if (!NAVER_ENABLED) {
    await deleteOldNaverArticles().catch(() => 0);
    await deleteExpiredHiddenArticles().catch(() => 0);
  }
  // "지금 수집" 버튼: 해외를 최근에 받았으면 건너뛴다 (기록도 남기지 않아 수집 상태는 마지막 정상 수집 그대로)
  const skipOverseas = options.skipRecentOverseas && newsdata.mode === "real" && (await overseasCollectedRecently());
  const run = skipOverseas ? enabled.filter((s) => s.source !== "news-newsdata") : enabled;
  const results = await Promise.all(run.map((step) => runStepWithDeadline(step, fetchedAt)));
  // 같은 기사 찾기를 마친 뒤 홈 순위를 매긴다 (같은 기사로 빠진 기사가 후보에 들지 않게)
  if (!skipOverseas) return [...results, await findSameStories(), await rankHomeNews(rules)];
  // NewsData 를 건너뛰어도 밀린 해외 기사 제목 번역은 한다 (번역은 NewsData 사용량을 쓰지 않는다.
  // 예: Claude 충전 금액이 떨어졌다가 충전한 뒤 "지금 수집"을 누르면 바로 번역되게)
  const skipped: SourceRunResult = { source: "news-newsdata", mode: newsdata.mode, fetched: 0, saved: 0, skipped: true };
  const judgeStartedAt = new Date();
  try {
    Object.assign(skipped, await judgeArticles("newsdata", rules));
  } catch (e) {
    skipped.translateError = message(e);
  }
  // 밀린 판단·번역을 했으면 기록을 남긴다 (AI 비용 합계에 들어가게). "news-newsdata" 로 적으면 6시간 건너뛰기 기준이
  // 바뀌므로 같은 기사 찾기와 같은 "news-ai" 로 적는다 (2026-12-04: 이 기록이 없어 품목·키워드 화면 AI 비용이 적게 보였다)
  if (skipped.judged || skipped.translateError) {
    await recordCollectionRun({
      source: AI_SOURCE,
      startedAt: judgeStartedAt,
      success: !skipped.translateError,
      error: skipped.translateError,
      itemCount: skipped.judged ?? 0,
      note: ["NewsData 받기는 건너뛰고 밀린 기사만 처리", ...aiNotes(skipped)].join(", "),
    });
  }
  return [...results, skipped, await findSameStories(), await rankHomeNews(rules)];
}
