// 이 파일은 "품목·키워드" 화면(/news/settings) 역할을 한다.
// 뉴스를 어떤 품목·검색어·제외어로 모으는지 보여 주고, 직원이 코드를 고치지 않고 바꿀 수 있게 한다.
//   - 품목: 켜고 끄기, 해외·국내 검색어와 국내 제외어 더하기
//   - 공통 제외어: 국내 / 해외 모든 기사에 적용
//   - 숨긴 기사: 뉴스 화면에서 숨긴 기사 되돌리기
//   - 국내·해외 무역 이슈와 KOTRA 규칙은 보기 전용 (바꾸려면 개발 담당자가 keywords.ts 를 고친다)
//   - AI 기사 판단 이번 달 사용량·비용 (수집 기록의 note 합계)과 지금 표시 방식 (2026-12-04)
//   - 뉴스에게 묻기 이번 달 비용 (질문 기록 표의 AI 사용량 합계)
// 바꾼 내용은 DB 설정 표에 저장되고 다음 수집부터 적용된다.

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { AiExcludedList, ExcludeWordsEditor, HiddenArticlesList, ProductsEditor } from "../_components/settings-editor";
import {
  DOMESTIC_CATEGORIES,
  DOMESTIC_DAYS,
  FOREIGN_GOV_TOPIC,
  GOV_CATEGORY,
  GOV_EXCLUDE_WORDS,
  GOV_TRADE_WORDS,
  KOTRA_COUNTRIES,
  KOTRA_DAYS,
  KOTRA_ENABLED,
  KOTRA_EXTRA_TITLE_WORDS,
  NAVER_ENABLED,
  KOTRA_TRADE_INFO_TYPES,
  OVERSEAS_TRADE_TOPICS,
} from "../_lib/keywords";
import type { ExtraExcludeWord, ProductOverride } from "../_lib/rules";
import { FOREIGN_GOV_FEEDS } from "../_adapters/foreign-gov/real";
import { GOV_FEEDS } from "../_adapters/gov-press/real";
import { CHAT_DAILY_LIMIT, NEWS_CHAT_ENABLED } from "../_lib/chat";
import { monthChatCost } from "../_lib/chat-store";
import { monthAiUsage } from "../_lib/ai-usage";
import { AI_FILTER_MODE } from "../_lib/keywords";
import { listHiddenArticles, loadExtraExcludes, loadOverrides, loadRules, type HiddenArticle } from "../_lib/settings-store";
import { listAiExcluded, type AiExcludedArticle } from "../_lib/store";

/** 비용을 원으로 어림할 때 쓰는 환율 (어림값이라 대략만 맞으면 된다) */
const KRW_PER_USD = 1400;

export default function NewsSettingsPage() {
  return (
    <>
      <PageHead title="품목·키워드" note="바꾼 내용은 다음 수집부터 적용됩니다" />
      <Suspense
        fallback={
          <Panel>
            <p className="py-10 text-center text-muted">설정을 불러오는 중입니다…</p>
          </Panel>
        }
      >
        <Screen />
      </Suspense>
    </>
  );
}

/** 설정 표를 못 읽어도(아직 반영 전 등) 화면은 열리게 한다. */
async function safe<T>(load: () => Promise<T>, fallback: T): Promise<{ value: T; failed: boolean }> {
  try {
    return { value: await load(), failed: false };
  } catch (e) {
    console.warn("[news] 설정 읽기 실패:", e instanceof Error ? e.message : e);
    return { value: fallback, failed: true };
  }
}

async function Screen() {
  await requireAllowedUser();
  const [overrides, extras, hidden, rules, chatCost, aiUsage, aiExcluded] = await Promise.all([
    safe<ProductOverride[]>(loadOverrides, []),
    safe<ExtraExcludeWord[]>(loadExtraExcludes, []),
    safe<HiddenArticle[]>(listHiddenArticles, []),
    loadRules(),
    NEWS_CHAT_ENABLED ? safe(() => monthChatCost(), null) : { value: null, failed: false },
    safe(() => monthAiUsage(), null),
    safe<AiExcludedArticle[]>(() => listAiExcluded(), []),
  ]);
  const settingsBroken = overrides.failed || extras.failed || hidden.failed;

  return (
    <>
      {settingsBroken && (
        <p className="mb-4 rounded-md border border-[#f0b4b4] bg-[#fdeeee] px-3 py-2 text-[14px] text-[#8a1f1f]">
          설정을 불러오지 못했습니다. 지금은 기본 규칙으로 수집하며, 화면에서 바꾼 내용이 저장되지 않을 수 있습니다. 잠시 뒤 다시 열어 보고, 계속되면 사이트 관리자에게 알려 주세요.
        </p>
      )}

      <Panel>
        <SectionTitle
          title="품목"
          note={`전체 ${rules.products.length}종 · 사용 ${rules.activeProducts.length}종`}
        />
        <ProductsEditor overrides={overrides.value} />
      </Panel>

      <Panel>
        <SectionTitle title="공통 제외어" />
        <ExcludeWordsEditor extras={extras.value} />
      </Panel>

      {/* 2026-12-06: 화면이 너무 길어(약 3,700px) 짧은 칸끼리 나란히 둔다.
          2026-12-07: 되돌리기가 있는 두 목록(숨긴 기사·AI가 뺀 기사)을 나란히, AI 사용량은 그 아래 */}
      <div className="grid items-start gap-x-4 lg:grid-cols-2">
      <div id="hidden" className="scroll-mt-20">
        <Panel>
          <SectionTitle title="숨긴 기사" note={`${hidden.value.length}건`} />
          <HiddenArticlesList hidden={hidden.value} />
        </Panel>
      </div>
      {/* AI 가 뺀 기사는 뉴스 화면에 안 보여서, 필요한 기사가 잘못 빠졌는지 여기서 확인하고 되돌린다 */}
      <div id="ai-excluded" className="scroll-mt-20">
        <Panel>
          <SectionTitle title="AI가 뺀 기사" note={aiExcluded.failed ? "읽지 못함" : `최근 30일 · ${aiExcluded.value.length}건`} />
          <p className="mb-3 text-[13px] leading-[1.65] text-muted">
            AI가 업무와 관련이 적다고 봐서 뉴스 화면에서 뺀 기사입니다. 필요한 기사가 잘못 빠졌으면 “되돌리기”를 누르세요.
            모든 직원의 뉴스 화면에 다시 보이고, 다음 수집 때 AI가 다시 빼지 않습니다.
          </p>
          {aiExcluded.failed ? (
            <p className="text-[13.5px] text-muted">기사 표를 읽지 못해 목록을 보여 줄 수 없습니다.</p>
          ) : (
            <AiExcludedList items={aiExcluded.value} />
          )}
        </Panel>
      </div>
      </div>

      <AiUsagePanel aiUsage={aiUsage} />

      <div className="grid items-start gap-x-4 lg:grid-cols-2">
      <Panel>
        <SectionTitle
          // 직원이 보는 제목이라 서비스 이름(NewsData·finlight) 대신 쉬운 말로 (2026-12-04 직원 입장 점검). 출처 이름은 화면 맨 아래 "출처와 이용 조건"에 있다
          title={`국내 무역 이슈 (${NAVER_ENABLED ? "네이버" : "국내 언론"} · 정부 보도자료)`}
          note={`최근 ${DOMESTIC_DAYS}일 · 보기 전용 · 눌러서 펼치기`}
        />
        {/* 규칙이 길어 주제마다 접어 둔다. 제목과 한 줄 설명만 보이고, 누르면 펼쳐진다 */}
        <div className="grid gap-1.5">
          <RuleToggle title={GOV_CATEGORY} summary={`${GOV_FEEDS.map((f) => f.ministry).join("·")} 보도자료 중 무역 관련만 (공공누리 제1유형)`}>
            <Words label="출처" words={GOV_FEEDS.map((f) => `${f.ministry} 보도자료`)} />
            <Words label="제목에 있어야 할 말 (또는 사용 중인 품목 이름)" words={GOV_TRADE_WORDS} />
            <Words label="제외어" words={GOV_EXCLUDE_WORDS} />
            <Note>{`"관세청"·"관세행정"의 "관세"는 무역 말로 치지 않습니다.`}</Note>
          </RuleToggle>
          {DOMESTIC_CATEGORIES.map((c) => (
            <RuleToggle key={c.key} title={c.label} summary={c.summary ?? `제목에 ${c.mustInclude.slice(0, 3).join("·")} 등${
                !c.alsoInclude ? "" : c.alsoInclude.includes("화학") && c.alsoInclude.includes("원료") ? " + 화학·원료 관련 말" : " + 법·규제 같은 제도 관련 말"
              }`}>
              {/* queries 는 네이버용 검색어다. 네이버를 끈 지금은 "제목에 있어야 할 말"로 NewsData 를 검색한다 (2026-12-07 표시 바로잡음) */}
              {NAVER_ENABLED && <Words label="네이버 검색어" words={c.queries} />}
              <Words label={NAVER_ENABLED ? "제목에 있어야 할 말" : "제목에 있어야 할 말 (이 말로 검색함)"} words={c.mustInclude} />
              {c.alsoInclude && <Words label="함께 있어야 할 말" words={c.alsoInclude} />}
              {c.exclude.length > 0 && <Words label="제외어" words={c.exclude} />}
            </RuleToggle>
          ))}
          <RuleToggle title="국내 기사에서 빼는 것" summary="칼럼·사설, 주식 기사 등">
            <Words label="빼는 글" words={["칼럼", "기자수첩", "사설", "기고", "주식 기사(특징주·e종목 등)"]} />
          </RuleToggle>
        </div>
        {!NAVER_ENABLED && (
          <Note>
            {DOMESTIC_CATEGORIES.map((c) => c.label).join(" / ")} 규칙은 NewsData 한국어 기사(제목 검색)와 finlight 경제지 기사(최근 기사 전체를 받아 거름)에 똑같이 적용됩니다.
          </Note>
        )}
      </Panel>

      <Panel>
        <SectionTitle title="해외 무역 이슈" note="보기 전용 · 눌러서 펼치기" />
        <div className="grid gap-1.5">
          <RuleToggle title={FOREIGN_GOV_TOPIC} summary="미국 관보·USTR·EU 집행위원회 발표 중 무역·화학 관련만 (영어 제목은 한국어로 번역)">
            <Words label="출처" words={FOREIGN_GOV_FEEDS.map((f) => f.publisher)} />
            <Note>미국 관보는 화학·비료 원료 반덤핑·상계관세 공고만(철강·알루미늄 등 제외), USTR 은 보도자료만, EU 는 반덤핑·관세·탄소국경세(CBAM)·비료·화학 관련만 남깁니다.</Note>
          </RuleToggle>
          <RuleToggle
            title="KOTRA 소식"
            summary={KOTRA_ENABLED ? `${KOTRA_COUNTRIES.join("·")} 시장 소식 + 다른 나라의 회사 품목 기사 (최근 ${KOTRA_DAYS}일)` : "지금은 수집하지 않음"}
          >
            <Words label="나라 (모든 기사)" words={KOTRA_COUNTRIES} />
            <Words label="그 밖의 나라 (제목에 사용 중인 품목 이름이나 이 말이 든 기사만)" words={KOTRA_EXTRA_TITLE_WORDS} />
            <Words label="해외 무역 이슈 탭에 모으는 정보 분류" words={KOTRA_TRADE_INFO_TYPES} />
          </RuleToggle>
          {OVERSEAS_TRADE_TOPICS.map((t) => (
            <RuleToggle
              key={t.label}
              title={`해외 뉴스 · ${t.label}`}
              summary={
                t.summary ??
                (t.needChemical
                  ? "화학·비료 관련 기사만"
                  : t.label === "해상 물류"
                    ? "세계 운임·주요 항로 소식이나 화학·비료 화물 기사만"
                    : "제목에 생산·가격·수출입 같은 업계 말이 함께 있는 기사만")
              }
            >
              <p className="text-[12.5px] font-semibold text-muted">NewsData 검색어{t.inTitle ? " (제목에서 찾음)" : ""}</p>
              <p className="mt-0.5 rounded bg-canvas px-2 py-1 font-mono text-[12.5px] break-words text-ink">{t.query}</p>
              {/* 2026-12-07: 검색어만 보여서 실제로 어떤 기사를 남기고 빼는지 알 수 없었다 */}
              <Words label="제목에 있어야 할 말" words={t.titleWords} />
              {t.titleAlso && <Words label="함께 있어야 할 말" words={t.titleAlso} />}
              {t.titleExclude && t.titleExclude.length > 0 && <Words label="제외어" words={t.titleExclude} />}
            </RuleToggle>
          ))}
          <RuleToggle title="해외 기사에서 빼는 것" summary="학술지 논문, 주식 자동 기사, 쇼핑 글, 보도자료(광고) 사이트">
            <Words label="빼는 글" words={["학술지 논문", "주식 매매 자동 기사", "쇼핑 할인 글", "보도자료(광고) 사이트 글"]} />
          </RuleToggle>
        </div>
      </Panel>
      </div>

      {NEWS_CHAT_ENABLED && (
      <Panel>
        <SectionTitle title="뉴스에게 묻기 비용" note={`이번 달 · 직원 1명당 하루 ${CHAT_DAILY_LIMIT}번까지`} />
        {chatCost.failed || chatCost.value === null ? (
          <p className="text-[13.5px] text-muted">비용 기록을 아직 읽을 수 없습니다. (질문 기록 표에 사용량 칸이 반영되기 전이면 이렇게 보입니다)</p>
        ) : (
          <>
            <p className="text-[15px] text-ink">
              질문 <b>{chatCost.value.questions}번</b> · 약 <b>{chatCost.value.costUsd.toFixed(2)}달러</b>{" "}
              <span className="text-muted">(약 {Math.round(chatCost.value.costUsd * KRW_PER_USD).toLocaleString("ko-KR")}원)</span>
            </p>
            <p className="mt-1 text-[13px] text-faint">
              Claude API 정가로 계산한 값입니다. 실제 청구액은 Anthropic 콘솔에서 확인하세요. 원화는 1달러 = {KRW_PER_USD.toLocaleString("ko-KR")}원으로 어림했습니다.
              사용량을 기록하기 전에 한 질문은 0원으로 셉니다.
            </p>
          </>
        )}
      </Panel>
      )}
    </>
  );
}

/** AI 기사 판단: 이번 달 판단 건수·비용 (숨긴 기사 옆에 나란히 둔다) */
function AiUsagePanel({ aiUsage }: { aiUsage: { value: Awaited<ReturnType<typeof monthAiUsage>> | null; failed: boolean } }) {
  return (
    <Panel>
      <SectionTitle title="AI 기사 판단" note="이번 달" />
      {aiUsage.failed || aiUsage.value === null ? (
        <p className="text-[13.5px] text-muted">수집 기록을 읽지 못해 이번 달 사용량을 보여 줄 수 없습니다.</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-canvas px-3 py-2.5">
              <dt className="text-[12.5px] text-muted">판단한 기사</dt>
              <dd className="text-[20px] font-bold text-ink">{aiUsage.value.judged.toLocaleString("ko-KR")}건</dd>
            </div>
            <div className="rounded-lg bg-canvas px-3 py-2.5">
              <dt className="text-[12.5px] text-muted">관련 적음</dt>
              <dd className="text-[20px] font-bold text-ink">
                {aiUsage.value.irrelevant.toLocaleString("ko-KR")}건
                {aiUsage.value.judged > 0 && (
                  <span className="ml-1 text-[13px] font-semibold text-muted">
                    {Math.round((aiUsage.value.irrelevant / aiUsage.value.judged) * 100)}%
                  </span>
                )}
              </dd>
            </div>
            <div className="rounded-lg bg-canvas px-3 py-2.5">
              <dt className="text-[12.5px] text-muted">비용 (어림)</dt>
              <dd className="text-[20px] font-bold text-ink">약 {aiUsage.value.costKrw.toLocaleString("ko-KR")}원</dd>
            </div>
          </dl>
          <p className="mt-2.5 text-[13px] leading-[1.65] text-muted">
            수집할 때 Claude 가 기사 제목을 보고 업무 관련 여부를 판단하고, 영어·중국어 제목을 번역합니다.{" "}
            {AI_FILTER_MODE === "hide" ? "관련 적은 기사는 화면에서 뺍니다." : "관련 적은 기사도 목록 맨 뒤에 두고 회색 “관련 적음(AI)” 표시를 붙입니다."}{" "}
            같은 사건을 다룬 기사는 하나만 보입니다. 홈 “알아둘 소식”과 뉴스 화면 “주요 소식”은 AI 가 회사 수입·판매에 미치는 영향을 1~5등급으로 매기고, 등급이 높은 기사부터 보입니다.
          </p>
          <p className="mt-1 text-[12.5px] leading-[1.6] text-faint">
            비용은 Claude API 정가로 어림한 값이며 실제 청구액은 Anthropic 콘솔에서 확인하세요. Claude 충전 금액이 떨어지면 판단·번역·순위만 멈추고(주요 소식은 규칙 순서로 보임) 기사는 계속 모입니다.
          </p>
        </>
      )}
    </Panel>
  );
}

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-2">
      <h2 className="text-[17px] font-bold text-ink">{title}</h2>
      {note && <span className="text-[13.5px] text-faint">{note}</span>}
    </div>
  );
}

/** 접고 펼 수 있는 규칙 한 묶음. 닫혀 있을 때는 제목과 한 줄 설명만 보인다 */
function RuleToggle({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  return (
    // min-w-0: 줄 설명(truncate)이 길면 칸이 화면보다 넓어져 화면 전체가 옆으로 밀렸다(2026-12-09 반응형 점검, 1280px에서도). 칸 안에서 말줄임 되게 한다
    <details className="group min-w-0 rounded-lg border border-line-soft bg-white open:bg-canvas/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 select-none hover:bg-canvas [&::-webkit-details-marker]:hidden">
        <span className="text-[11px] text-faint transition-transform group-open:rotate-90" aria-hidden="true">▶</span>
        <span className="font-bold text-ink">{title}</span>
        <span className="min-w-0 truncate text-[13px] text-muted">{summary}</span>
      </summary>
      <div className="grid gap-2 border-t border-line-soft px-3 py-2.5">{children}</div>
    </details>
  );
}

/** 단어 목록을 작은 꼬리표로 보여 준다 (쉼표로 길게 늘어놓지 않게) */
function Words({ label, words }: { label: string; words: readonly string[] }) {
  return (
    <div>
      <p className="mb-1 text-[12.5px] font-semibold text-muted">{label}</p>
      <div className="flex flex-wrap gap-1">
        {words.map((w) => (
          <span key={w} className="rounded border border-line-soft bg-white px-1.5 py-px text-[12.5px] text-ink">
            {w}
          </span>
        ))}
      </div>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-[12.5px] leading-[1.6] text-faint">{children}</p>;
}

