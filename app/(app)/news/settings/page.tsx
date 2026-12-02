// 이 파일은 "품목·키워드" 화면(/news/settings) 역할을 한다.
// 뉴스를 어떤 품목·검색어·제외어로 모으는지 보여 주고, 직원이 코드를 고치지 않고 바꿀 수 있게 한다.
//   - 품목: 켜고 끄기, 해외·국내 검색어와 국내 제외어 더하기
//   - 공통 제외어: 국내 / 해외 모든 기사에 적용
//   - 숨긴 기사: 뉴스 화면에서 숨긴 기사 되돌리기
//   - 국내·해외 무역 이슈와 KOTRA 규칙은 보기 전용 (바꾸려면 개발 담당자가 keywords.ts 를 고친다)
//   - 뉴스에게 묻기 이번 달 비용 (질문 기록 표의 AI 사용량 합계)
// 바꾼 내용은 DB 설정 표에 저장되고 다음 수집부터 적용된다.

import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ExcludeWordsEditor, HiddenArticlesList, ProductsEditor } from "../_components/settings-editor";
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
import { listHiddenArticles, loadExtraExcludes, loadOverrides, loadRules, type HiddenArticle } from "../_lib/settings-store";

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
  const [overrides, extras, hidden, rules, chatCost] = await Promise.all([
    safe<ProductOverride[]>(loadOverrides, []),
    safe<ExtraExcludeWord[]>(loadExtraExcludes, []),
    safe<HiddenArticle[]>(listHiddenArticles, []),
    loadRules(),
    NEWS_CHAT_ENABLED ? safe(() => monthChatCost(), null) : { value: null, failed: false },
  ]);
  const settingsBroken = overrides.failed || extras.failed || hidden.failed;

  return (
    <>
      {settingsBroken && (
        <p className="mb-4 rounded-md border border-[#f0b4b4] bg-[#fdeeee] px-3 py-2 text-[14px] text-[#8a1f1f]">
          설정 표를 읽지 못했습니다. 기본 규칙으로 수집하고, 화면에서 바꾼 내용은 저장되지 않을 수 있습니다. 병합 담당자에게 DB 반영을 확인해 주세요.
        </p>
      )}

      <Panel>
        <SectionTitle
          title="품목"
          note={`전체 ${rules.products.length}종 · 사용 ${rules.activeProducts.length}종 · 꺼 둔 품목은 수집하지 않고 뉴스 화면에도 보이지 않음`}
        />
        <p className="mb-3 text-[13.5px] text-muted">
          회색 꼬리표는 기본값이라 지울 수 없고, 파란 꼬리표는 화면에서 더한 것이라 ×로 뺄 수 있습니다. ‘편집’을 눌러 검색어·제외어를 더하세요.
        </p>
        <ProductsEditor overrides={overrides.value} />
      </Panel>

      <Panel>
        <SectionTitle title="공통 제외어" note="모든 기사에 적용" />
        <ExcludeWordsEditor extras={extras.value} />
      </Panel>

      <div id="hidden" className="scroll-mt-20">
        <Panel>
          <SectionTitle title="숨긴 기사" note={`${hidden.value.length}건 · 뉴스 화면에 보이지 않음`} />
          <HiddenArticlesList hidden={hidden.value} />
        </Panel>
      </div>

      <Panel>
        <SectionTitle
          title={`국내 무역 이슈 (${NAVER_ENABLED ? "네이버" : "NewsData 한국어 기사 · finlight 경제지"} · 정부 보도자료)`}
          note={`최근 ${DOMESTIC_DAYS}일 · 보기 전용`}
        />
        <div className="mb-3 rounded-lg border border-line-soft px-3 py-2.5">
          <p className="mb-1 font-bold text-ink">{GOV_CATEGORY}</p>
          <Row label="출처" value={`${GOV_FEEDS.map((f) => f.ministry).join(", ")} 보도자료 (공공누리 제1유형)`} />
          <Row label="제목에 있어야 할 말" value={`${GOV_TRADE_WORDS.join(", ")} 또는 사용 중인 품목 이름`} />
          <Row label="제외어" value={`${GOV_EXCLUDE_WORDS.join(", ")} ("관세청"·"관세행정"의 "관세"는 무역 말로 치지 않음)`} />
        </div>
        {!NAVER_ENABLED && (
          <p className="mb-2 text-[13px] text-muted">
            아래 4분류는 NewsData 한국어 기사(제목 검색)와 finlight 경제지 기사(최근 기사 전체를 받아 거름)에 똑같이 적용됩니다.
          </p>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {DOMESTIC_CATEGORIES.map((c) => (
            <div key={c.key} className="rounded-lg border border-line-soft px-3 py-2.5">
              <p className="mb-1 font-bold text-ink">{c.label}</p>
              <Row label="검색어" value={c.queries.join(", ")} />
              <Row label="제목에 있어야 할 말" value={c.mustInclude.join(", ")} />
              {c.alsoInclude && <Row label="함께 있어야 할 말" value={c.alsoInclude.join(", ")} />}
              {c.exclude.length > 0 && <Row label="제외어" value={c.exclude.join(", ")} />}
            </div>
          ))}
        </div>
      </Panel>

      <Panel>
        <SectionTitle title="해외 무역 이슈" note="보기 전용" />
        {FOREIGN_GOV_FEEDS.map((f) => (
          <Row key={f.publisher} label={`${FOREIGN_GOV_TOPIC} · ${f.publisher}`} value={`무역·화학 관련 제목만 (영어 제목은 한국어로 번역)`} />
        ))}
        {!KOTRA_ENABLED && (
          <Row label="KOTRA" value="지금은 수집하지 않음 (해외시장뉴스 이용허락범위 확인 전까지 꺼 둠, 아래 규칙은 다시 켤 때 쓰임)" />
        )}
        <Row label="KOTRA 나라" value={`${KOTRA_COUNTRIES.join(", ")} (최근 ${KOTRA_DAYS}일)`} />
        <Row
          label="KOTRA 그 밖의 나라"
          value={`제목에 사용 중인 품목 이름이나 ${KOTRA_EXTRA_TITLE_WORDS.join("·")}이 든 기사만 (KOTRA 소식 탭의 "그 밖의 나라")`}
        />
        <Row label="KOTRA 무역 이슈 정보 분류" value={KOTRA_TRADE_INFO_TYPES.join(", ")} />
        {OVERSEAS_TRADE_TOPICS.map((t) => (
          <Row
            key={t.label}
            label={`해외 뉴스 · ${t.label}`}
            value={`검색어 ${t.query}${t.inTitle ? " (제목에서 찾음)" : ""} · ${
              t.needChemical
                ? "화학·비료 관련 기사만"
                : t.label === "해상 물류"
                  ? "세계 운임·주요 항로 소식이나 화학·비료 화물 기사만"
                  : "제목에 생산·가격·수출입 같은 업계 말이 함께 있는 기사만"
            }`}
          />
        ))}
        <Row label="해외 뉴스가 아닌 것" value="학술지 논문, 주식 매매 자동 기사, 쇼핑 할인 글, 보도자료(광고) 사이트 글은 빼고 수집" />
        <Row label="국내 뉴스가 아닌 것" value="칼럼·기자수첩·사설, 주식 기사(특징주·e종목 등)는 빼고 수집" />
      </Panel>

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

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-2">
      <h2 className="text-[17px] font-bold text-ink">{title}</h2>
      {note && <span className="text-[13.5px] text-faint">{note}</span>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-[13.5px] leading-[1.6]">
      <span className="font-semibold text-muted">{label}: </span>
      <span className="text-ink">{value}</span>
    </p>
  );
}
