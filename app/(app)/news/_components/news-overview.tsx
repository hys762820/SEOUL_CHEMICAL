"use client";

// 이 파일은 뉴스 화면 맨 위의 "수집 상태"와 "주요 소식" 역할을 한다.
//   - 수집 상태: 국내·해외·KOTRA 마다 마지막 수집이 성공했는지, 실패했으면 왜인지 보여 준다.
//     개발자가 없어도 직원이 "수집이 멈췄다"는 것을 알아챌 수 있게 하기 위해서다.
//   - 주요 소식: 국내, 해외 2칸. 칸마다 긴급 먼저, 남는 자리는 관련 최신 기사.
//     AI 가 "관련 적음"으로 본 기사는 주요 소식에 올리지 않는다.
//     칸 높이는 기사 3건 크기로 고정하고, 나머지는 칸 안에서 스크롤해서 본다 (2026-12-05 사용자 결정: "더 보기/접기" 버튼 대신 스크롤).
//     제목 옆 "전체 / 정부" 버튼: "정부"를 누르면 국내 정부 보도자료·해외 정부 발표만 따로 최신순으로 본다.
//     NEW 표시는 두지 않는다 (2026-12-03 팀 의견: 날짜가 이미 보인다). 안내 문구도 두지 않는다.
//     "긴급"·"주의" 표시(제목 옆 "긴급 N건", 기사 앞 "긴급")는 화면에 보이지 않는다 (2026-12-04 사용자 결정). 고르는 기준·순서에는 그대로 쓴다.
//     긴급·주의 기사가 없는 칸은 비워 두지 않고 회사 품목·화학 관련 최신 기사를 3건까지 대신 보여 준다.
//     꼭 볼 기사 고르는 법:
//       1) 긴급·주의 기사 중에서 (일반 기사는 넣지 않음)
//       2) 제목에 회사 품목 이름이나 화학·원료·비료 같은 관련 말이 있는 것만 (회사 업무와 먼 기사 빼기)
//       3) 기고·칼럼 같은 의견 글은 빼고
//       4) 긴급 먼저, 같은 중요도는 최신순, 비슷한 기사는 하나만, 칸마다 4건까지
//     기사 옆에 어떤 말 때문에 골랐는지(예: 반덤핑) 작게 보여 준다.
//     출처마다 칸을 나눠 네이버 기사를 다른 출처와 섞지 않는다. 네이버 기사는 제목·언론사·날짜·링크만 보인다.

import { pressText } from "../_lib/paywall";
import type { ArticleListResult, DomesticResult, NewsArticle, Outcome } from "../_lib/collect";
import { useState } from "react";
import { BRIEF_DAYS, BRIEF_MORE_LIMIT, BRIEF_SHOWN, HOME_DUMPING_DAYS, pickHeadlines } from "../_lib/briefing";
import type { CollectionStatus } from "../_lib/screen-data";
import { BreakingBadge } from "./breaking-badge";
import { NAVER_ENABLED } from "../_lib/keywords";
import { dedupeSimilar } from "../_lib/text";
import { formatCollectedAt, formatDate, formatDateTime } from "../../../../lib/shared/date-format"; // vitest 는 @ 주소를 못 읽어 상대 경로

// ───────── 수집 상태 ─────────

const STATE_STYLE: Record<CollectionStatus["state"], { dot: string; text: string; label: string }> = {
  ok: { dot: "bg-[#1f9d55]", text: "text-[#1f7a43]", label: "정상" },
  partial: { dot: "bg-[#e0a100]", text: "text-[#7a5200]", label: "일부만 수집" },
  failed: { dot: "bg-[#c62828]", text: "text-[#a11d1d]", label: "실패" },
  never: { dot: "bg-faint", text: "text-muted", label: "아직 수집 전" },
  sample: { dot: "bg-faint", text: "text-muted", label: "키 없음 · 샘플" },
};

/** 출처 여러 곳의 상태를 하나로 묶은 것: 하나라도 문제가 있으면 그 상태로 보인다 */
export function overallState(status: CollectionStatus[]): CollectionStatus["state"] {
  // 다음 수집 때 알아서 다시 받는 한 번의 실패(recovers)는 정상으로 친다 (2026-12-11 사용자 결정: 할 일이 없는데 노란 점이 뜨면
  // 직원이 점을 무시하게 된다. 점 색은 '할 일이 있는지'만 뜻하게). 자세한 내용은 마우스를 올리면 지금처럼 보인다
  const real = status.filter((s) => s.state !== "sample" && s.state !== "never").map((s) => (s.recovers ? { ...s, state: "ok" as const } : s));
  if (real.length === 0) return status.some((s) => s.state === "sample") ? "sample" : "never";
  if (real.every((s) => s.state === "ok")) return "ok";
  if (real.every((s) => s.state === "failed")) return "failed";
  return "partial";
}

const OVERALL_LABEL: Record<CollectionStatus["state"], string> = {
  ok: "수집 정상",
  partial: "일부 기사만 받음", // 2026-12-11: "실패"라는 말이 불안하게 보였다. 받은 기사는 정상이고 나머지는 다음 수집 때 받는다
  failed: "수집 실패",
  never: "아직 수집 전",
  sample: "샘플 기사",
};

/**
 * 수집 상태 작은 한 줄: "● 마지막 수집 2026-12-05 11:17" (2026-12-05: 출처 이름 NewsData·finlight 는 직원에게 낯설어 한 줄로 묶음.
 * UI 통일 3단계: 정상이면 수집 시각만, 아니면 상태 말 뒤에 "· 마지막 수집 …")
 * 점 색으로 정상(초록)·일부 실패(노랑)·실패(빨강)를 보이고, 출처별 상태는 마우스를 올리면 보인다.
 */
export function CollectionStatusInline({ status }: { status: CollectionStatus[] }) {
  const times = status.map((s) => s.at).filter((t): t is string => !!t).sort();
  const latest = times.at(-1);
  const state = overallState(status);
  const style = STATE_STYLE[state];
  const needsLook = status.filter((s) => (s.state === "partial" || s.state === "failed") && !s.recovers).map((s) => s.label);
  const detail = status
    .map(
      (s) =>
        `${s.label}: ${STATE_STYLE[s.state].label}${s.message ? ` — ${s.message}` : ""}` +
        `${s.lastSuccessAt && s.state !== "ok" ? ` (마지막 정상 수집 ${formatDateTime(s.lastSuccessAt)})` : ""}`,
    )
    .join("\n");
  return (
    <span
      className={`inline-flex cursor-help items-center gap-1.5 text-body ${state === "ok" ? "text-faint" : `font-semibold ${style.text}`}`}
      title={`출처별 수집 상태\n${detail}`}
    >
      <span className={`inline-block size-2 rounded-full ${style.dot}`} aria-hidden="true" />
      {state === "ok" && latest ? (
        formatCollectedAt(latest)
      ) : (
        <>
          {OVERALL_LABEL[state]}
          {latest && <span className="text-faint">· {formatCollectedAt(latest)}</span>}
        </>
      )}
      {/* 할 일을 마우스를 올리지 않아도 보이게 (휴대폰에서는 마우스 설명이 안 보인다, 2026-12-11) */}
      {/* 노란·빨간 점은 연달아 실패했거나(20시간 넘게) 충전 부족처럼 사람이 봐야 할 때만 뜬다. 어느 출처인지 바로 보이게 */}
      {(state === "partial" || state === "failed") && (
        <span className="font-normal text-faint">· {needsLook.join("·")} 확인 필요 (마우스를 올리면 이유)</span>
      )}
      <span className="sr-only">. {detail}</span>
    </span>
  );
}

/** 마지막 수집에서 이만큼 지나면 "수집이 멈췄을 수 있다"고 알린다 (매일 아침 자동 수집 + 여유 6시간) */
const STALE_HOURS = 30;

/**
 * 마지막 수집이 30시간 넘게 지났을 때만 화면 위에 한 줄로 알린다 (자동 수집이 멈춰 옛 기사만 보이는데 모르고 쓰는 일을 막기 위해).
 * 출처별 정상·실패는 위에 크게 띄우지 않고(2026-12-01 회사 의견), 품목 버튼 옆 작은 수집 상태 줄의 점 색과
 * 마우스를 올리면 보이는 설명으로만 알린다. now 는 서버가 화면을 만든 시각이다.
 */
export function CollectionStatusBar({ status, now }: { status: CollectionStatus[]; now: number }) {
  const times = status.map((s) => (s.at ? new Date(s.at).getTime() : NaN)).filter(Number.isFinite);
  const hoursSince = times.length > 0 ? (now - Math.max(...times)) / 3_600_000 : null;
  if (hoursSince === null || hoursSince <= STALE_HOURS) return null;
  return (
    <p role="status" className="mb-3 rounded-lg border border-[#f2d28a] bg-[#fffbeb] px-3 py-2 text-body font-bold text-[#7a5200]">
      마지막 수집이 {hoursSince >= 48 ? `${Math.floor(hoursSince / 24)}일` : `${Math.floor(hoursSince)}시간`} 전입니다. 자동 수집이 멈췄을 수
      있어 최근 기사가 빠져 있을 수 있습니다. 기사 목록 위의 &quot;지금 수집&quot;을 눌러 주세요.
    </p>
  );
}

// ───────── 주요 소식 ─────────

/** 주요 소식 날짜 "2026-12-02" (UI 통일 3단계: 모든 메뉴 YYYY-MM-DD) */
function briefDate(iso: string): string {
  return formatDate(iso);
}

export function Briefing({
  domestic,
  overseas,
  productWords,
  ranking,
  since,
}: {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  productWords: string[];
  /** AI 순위 (기사 주소, 1위부터). 홈 "알아둘 소식"과 같은 순서로 보이게 한다 */
  ranking: string[];
  /** 이 시각 이후 기사만 고른다 (최근 BRIEF_DAYS(7)일. 화면에는 90일치까지 와 있다) */
  since: number;
}) {
  // "전체": 지금까지의 주요 소식, "정부": 국내 정부 보도자료·해외 정부 발표만
  const [view, setView] = useState<"all" | "gov">("all");
  const recent = (a: NewsArticle) => !a.publishedAt || new Date(a.publishedAt).getTime() >= since;
  // AI 가 "업무 관련 적음"으로 본 기사는 주요 소식에 올리지 않는다 (2026-12-04: 목록에는 표시만 해 두는 기간이어도 맨 위 요약은 깔끔하게)
  const keep = (a: NewsArticle) => recent(a) && !a.aiNote;
  const domesticAll = domestic.ok ? [...domestic.data.products, ...domestic.data.issues].flatMap((g) => g.articles).filter(keep) : [];
  const overseasAll = overseas.ok ? overseas.data.articles.filter(keep) : [];

  // 국내·해외 칸: 홈 화면 "알아둘 소식"과 같은 순서 (pickHeadlines, 2026-12-07 사용자 결정)
  //   위험 신호 먼저: 화학·품목 제재(덤핑은 14일) → 품목 공급 차질 → 한국 관련 제재 → 그 밖의 제재 → 화학 원료 전반 → 회사 품목(7일)
  //   수집할 때 AI 가 매긴 순위(회사에 영향이 큰 순서)가 있으면 그 순서로 (2026-12-07)
  // 그래서 날짜·AI 거르기 전 기사를 넘긴다 (덤핑 기사는 14일까지 보므로). 칸마다 3건 높이, 더 있으면 칸 안 스크롤로 10건까지
  const domesticRaw = domestic.ok ? [...domestic.data.products, ...domestic.data.issues].flatMap((g) => g.articles) : [];
  const overseasRaw = overseas.ok ? overseas.data.articles : [];
  const headlines = pickHeadlines(domesticRaw, overseasRaw, productWords, { keepOrder: NAVER_ENABLED, now: since + BRIEF_DAYS * 24 * 60 * 60 * 1000, ranking });
  const domesticUrls = new Set(domesticRaw.map((a) => a.url));
  const picks = {
    domestic: headlines.filter((a) => domesticUrls.has(a.url)).slice(0, BRIEF_MORE_LIMIT),
    overseas: headlines.filter((a) => !domesticUrls.has(a.url)).slice(0, BRIEF_MORE_LIMIT),
  };
  // 정부 발표만: 이미 무역 발표만 골라 저장·표시하므로 관련 말로 다시 거르지 않고 최신순으로 보인다
  const govOnly = (list: NewsArticle[]) =>
    dedupeSimilar(list.filter((a) => a.source === "gov").sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, BRIEF_MORE_LIMIT);
  const isGov = view === "gov";
  const domesticList = isGov ? govOnly(domesticAll) : picks.domestic;
  const overseasList = isGov ? govOnly(overseasAll) : picks.overseas;

  const domesticItem = (a: NewsArticle, fixedRow = true) =>
    NAVER_ENABLED ? (
      // 네이버 기사는 약관에 맞춰 제목·언론사·날짜·링크만 보인다
      <BriefItem key={a.url} fixedRow={fixedRow} href={a.url} title={a.title} meta={`${pressText(a)} · ${briefDate(a.publishedAt)}`} />
    ) : (
      <BriefItem
        key={a.url}
        fixedRow={fixedRow}
        href={a.url}
        title={a.title}
        gov={!isGov && a.source === "gov"}
        meta={`${pressText(a)} · ${briefDate(a.publishedAt)}`}
      />
    );
  const overseasItem = (a: NewsArticle, fixedRow = true) => (
    <BriefItem
      key={a.url}
      fixedRow={fixedRow}
      href={a.url}
      title={a.titleKo ?? a.title}
      gov={!isGov && a.source === "gov"}
      meta={`${pressText(a)} · ${briefDate(a.publishedAt)}`}
    />
  );

  return (
    // 화면에서 가장 먼저 눈에 들어오도록: 빨간 윗줄과 빨간 제목
    // 2026-12-05 디자인 정리(팀 의견 "너무 촌스럽다"): 분홍 바탕·두꺼운 빨간 테두리·칸마다 상자를 없애고, 흰 바탕 한 상자 안에서 칸은 세로줄로만 나눈다
    // "긴급 N건" 표시와 기사 앞 "긴급" 표시는 두지 않는다 (2026-12-04 사용자 결정). 긴급 기사는 칸 맨 앞에 오는 것으로만 드러난다.
    // 2026-12-04: 한 화면에 다 보이게 위아래 여백과 제목 크기를 줄였다
    <section className="mb-3 rounded-card shadow-card border border-line border-t-4 border-t-[#c62828] bg-white px-4 pt-[11px] pb-3 sm:px-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-card font-bold text-[#b71c1c]">주요 소식</h2>
        <span className="text-sub font-semibold text-muted">최근 {BRIEF_DAYS}일 · 덤핑 소식은 {HOME_DUMPING_DAYS}일</span>
        <div role="group" aria-label="주요 소식 보기" className="ml-auto inline-flex rounded-md border border-line bg-white p-0.5">
          {(
            [
              ["all", "전체"],
              ["gov", "정부"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={`cursor-pointer rounded px-3 py-0.5 text-body font-bold focus-visible:outline-2 focus-visible:outline-brand-sky ${
                view === key ? "bg-brand-navy text-white" : "text-muted hover:text-brand-navy"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 국내·해외 2칸. '국내·해외 공통 품목' 칸은 2026-12-11 사용자 결정으로 뺌(같은 사건이 아니라 같은 품목끼리 짝지어 오해를 줌. 한 품목 소식은 검색칸 옆 '품목'으로) */}
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-line-soft">
        <BriefColumn
          key={`domestic-${view}`}
          title={isGov ? "국내 정부 발표" : NAVER_ENABLED ? "국내 뉴스 (네이버)" : "국내 뉴스"}
          empty={isGov ? `최근 ${BRIEF_DAYS}일 동안 국내 정부 발표가 없습니다.` : `최근 ${BRIEF_DAYS}일 동안 회사 품목·화학 관련 국내 기사가 없습니다.`}
        >
          {domesticList.map((a) => domesticItem(a))}
        </BriefColumn>
        <BriefColumn
          key={`overseas-${view}`}
          title={isGov ? "해외 정부 발표 (미국·EU)" : "해외 뉴스"}
          empty={isGov ? `최근 ${BRIEF_DAYS}일 동안 해외 정부 발표가 없습니다.` : `최근 ${BRIEF_DAYS}일 동안 회사 품목·화학 관련 해외 기사가 없습니다.`}
        >
          {overseasList.map((a) => overseasItem(a))}
        </BriefColumn>
      </div>
    </section>
  );
}

/** 주요 소식 기사 한 줄의 높이(px). 제목 두 줄 + 언론사·날짜 한 줄이 들어간다 (2026-12-05: 96 → 80, 넓은 화면에서 기사 사이가 비어 보여서) */
const BRIEF_ROW_PX = 80;

/**
 * 주요 소식 한 칸. 기사 사이에 옅은 구분선을 둔다 (2026-12-03 팀 의견)
 * 칸 높이는 기사 3건(BRIEF_SHOWN) 크기로 늘 같고, 더 있으면 칸 안에서 스크롤해서 본다 (2026-12-05 사용자 결정)
 */
function BriefColumn({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  const more = children.length - BRIEF_SHOWN;
  // 맨 아래까지 내렸으면 아래쪽 흐림을 걷는다 (흐림은 "아래에 기사가 더 있다"는 표시)
  const [atEnd, setAtEnd] = useState(false);
  return (
    <div className="flex min-w-0 flex-col lg:px-5 lg:first:pl-0 lg:last:pr-0">
      <p className="mb-0.5 flex items-baseline gap-2 border-b border-line-soft pb-2 text-card font-bold text-ink">
        {title}
        {/* 스크롤로 더 볼 기사가 있다는 것을 알 수 있게 건수와 안내를 작게 둔다 */}
        {more > 0 && <span className="ml-auto text-sub font-semibold text-faint">{children.length}건 · 아래로 스크롤</span>}
      </p>
      {children.length === 0 ? (
        <p className="flex items-center text-body text-muted" style={{ height: BRIEF_SHOWN * BRIEF_ROW_PX }}>{empty}</p>
      ) : (
        <div className="relative">
          {/* 스크롤바: 화살표 없는 얇은 회색 막대 (2026-12-05 사용자 결정, 윈도우 기본 스크롤바가 투박해서) */}
          <ul
            tabIndex={more > 0 ? 0 : undefined}
            aria-label={more > 0 ? `${title} ${children.length}건 (스크롤해서 더 보기)` : undefined}
            onScroll={(e) => {
              const el = e.currentTarget;
              setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 4);
            }}
            className="divide-y divide-line-soft overflow-y-auto overscroll-contain pr-2 focus-visible:outline-2 focus-visible:outline-brand-sky [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#d5d9e0] hover:[&::-webkit-scrollbar-thumb]:bg-[#b5bcc7] [&::-webkit-scrollbar-track]:bg-transparent"
            style={{ height: BRIEF_SHOWN * BRIEF_ROW_PX }}
          >
            {children}
          </ul>
          {more > 0 && !atEnd && (
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-b from-white/0 to-white" />
          )}
        </div>
      )}
    </div>
  );
}

function BriefItem({
  href,
  title,
  meta,
  breaking = false,
  gov = false,
  fixedRow = true,
}: {
  href: string;
  title: string;
  meta: string;
  gov?: boolean; // 정부 발표(국내 부처·미국·EU)면 남색 "정부" 표시
  breaking?: boolean; // KOTRA 단신속보면 빨간 "속보" 표시와 빨간 왼쪽 띠
  fixedRow?: boolean; // 주요 소식 칸의 한 줄이면 true (높이를 고정해 칸에 3건이 고르게 들어가게). 공통 품목 칸 안에서는 false
}) {
  return (
    // 2026-12-05: 제목(두 줄까지) 아래에 언론사·날짜를 두고, 한 줄 높이를 고정해 칸에 3건이 고르게 들어가게 한다 (전체 제목은 마우스를 올리면 보임)
    <li
      className={`flex min-w-0 flex-col justify-center gap-0.5 ${fixedRow ? "" : "py-0.5"} ${breaking ? "rounded border-l-4 border-[#c62828] bg-[#fff6f6] pl-2" : ""}`}
      style={fixedRow ? { height: BRIEF_ROW_PX } : undefined}
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={title}
        className="line-clamp-2 min-w-0 text-card leading-[1.4] font-bold text-ink hover:text-brand-sky hover:underline"
      >
        {breaking && <BreakingBadge small />}
        {gov && (
          <span className="mr-1 rounded bg-brand-navy px-1 py-px align-[1px] text-body font-bold text-white">정부</span>
        )}
        {title}
      </a>
      <span className="truncate text-body text-faint">{meta}</span>
    </li>
  );
}
