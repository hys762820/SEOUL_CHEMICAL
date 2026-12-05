"use client";

// 이 파일은 뉴스 화면 맨 위의 "수집 상태"와 "주요 소식" 역할을 한다.
//   - 수집 상태: 국내·해외·KOTRA 마다 마지막 수집이 성공했는지, 실패했으면 왜인지 보여 준다.
//     개발자가 없어도 직원이 "수집이 멈췄다"는 것을 알아챌 수 있게 하기 위해서다.
//   - 주요 소식: "국내·해외 공통 품목"(같은 품목의 국내·해외 중요 기사 짝), 국내, 해외 3칸. 칸마다 긴급 먼저, 남는 자리는 관련 최신 기사.
//     AI 가 "관련 적음"으로 본 기사는 주요 소식에 올리지 않는다.
//     칸마다 3건만 보이고 나머지는 "+N건 더 보기"로 펼친다 (2026-12-04 회사 의견: 스크롤 없이 한 화면에 뉴스가 다 보이게).
//     제목 옆 "전체 / 정부" 버튼: "정부"를 누르면 국내 정부 보도자료·해외 정부 발표만 따로 최신순으로 본다 (공통 칸은 숨김).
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

import type { ArticleListResult, DomesticResult, NewsArticle, Outcome } from "../_lib/collect";
import { useState } from "react";
import { BRIEF_DAYS, BRIEF_MORE_LIMIT, BRIEF_SHOWN, pickBrief, pickCommon } from "../_lib/briefing";
import type { CollectionStatus } from "../_lib/screen-data";
import { BreakingBadge } from "./breaking-badge";
import { NAVER_ENABLED } from "../_lib/keywords";
import { dedupeSimilar, shortSeoulDate, shortSeoulDateTime } from "../_lib/text";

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
  const real = status.filter((s) => s.state !== "sample" && s.state !== "never");
  if (real.length === 0) return status.some((s) => s.state === "sample") ? "sample" : "never";
  if (real.every((s) => s.state === "ok")) return "ok";
  if (real.every((s) => s.state === "failed")) return "failed";
  return "partial";
}

const OVERALL_LABEL: Record<CollectionStatus["state"], string> = {
  ok: "수집 정상",
  partial: "일부 출처 수집 실패",
  failed: "수집 실패",
  never: "아직 수집 전",
  sample: "샘플 기사",
};

/**
 * 수집 상태 작은 한 줄: "● 수집 정상 · 12.05 11:17" (2026-12-05: 출처 이름 NewsData·finlight 는 직원에게 낯설어 한 줄로 묶음)
 * 점 색으로 정상(초록)·일부 실패(노랑)·실패(빨강)를 보이고, 출처별 상태는 마우스를 올리면 보인다.
 */
export function CollectionStatusInline({ status }: { status: CollectionStatus[] }) {
  const times = status.map((s) => s.at).filter((t): t is string => !!t).sort();
  const latest = times.at(-1);
  const state = overallState(status);
  const style = STATE_STYLE[state];
  const detail = status
    .map(
      (s) =>
        `${s.label}: ${STATE_STYLE[s.state].label}${s.message ? ` — ${s.message}` : ""}` +
        `${s.lastSuccessAt && s.state !== "ok" ? ` (마지막 정상 수집 ${shortSeoulDateTime(s.lastSuccessAt)})` : ""}`,
    )
    .join("\n");
  return (
    <span
      className={`inline-flex cursor-help items-center gap-1.5 text-[12.5px] ${state === "ok" ? "text-faint" : `font-semibold ${style.text}`}`}
      title={`출처별 수집 상태\n${detail}`}
    >
      <span className={`inline-block size-2 rounded-full ${style.dot}`} aria-hidden="true" />
      {OVERALL_LABEL[state]}
      {latest && <span className="text-faint">· {shortSeoulDateTime(latest)}</span>}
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
    <p role="status" className="mb-3 rounded-lg border border-[#f2d28a] bg-[#fffbeb] px-3 py-2 text-[13.5px] font-bold text-[#7a5200]">
      마지막 수집이 {hoursSince >= 48 ? `${Math.floor(hoursSince / 24)}일` : `${Math.floor(hoursSince)}시간`} 전입니다. 자동 수집이 멈췄을 수
      있어 최근 기사가 빠져 있을 수 있습니다. 기사 목록 위의 &quot;지금 수집&quot;을 눌러 주세요.
    </p>
  );
}

// ───────── 주요 소식 ─────────

/** 주요 소식 날짜: 최근 7일만 보이므로 연도를 빼고 "12.02"처럼 짧게 (좁은 창에서 제목 자리를 넓히려고, 2026-12-05) */
function briefDate(iso: string): string {
  return shortSeoulDate(iso);
}

export function Briefing({
  domestic,
  overseas,
  productWords,
  productNames,
  since,
}: {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  productWords: string[];
  productNames: string[];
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

  // 국내·해외 공통: 같은 품목을 국내·해외가 함께 다룬 소식 (2026-12-03 팀 의견으로 KOTRA 칸 대신 맨 앞에 둠. KOTRA 는 KOTRA 소식 탭)
  const common = pickCommon(domesticAll, overseasAll, productNames);
  const picks = {
    // 네이버 기사는 약관상 네이버가 준 순서를 지킨다. NewsData 국내 기사는 다른 칸처럼 긴급 먼저·최신순
    // 칸마다 4건까지 보이고, 더 있으면 "더 보기"로 10건까지 (BriefColumn)
    domestic: pickBrief(domesticAll, productWords, { keepOrder: NAVER_ENABLED, limit: BRIEF_MORE_LIMIT }),
    overseas: pickBrief(overseasAll, productWords, { limit: BRIEF_MORE_LIMIT }),
  };
  // 정부 발표만: 이미 무역 발표만 골라 저장·표시하므로 관련 말로 다시 거르지 않고 최신순으로 보인다
  const govOnly = (list: NewsArticle[]) =>
    dedupeSimilar(list.filter((a) => a.source === "gov").sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, BRIEF_MORE_LIMIT);
  const isGov = view === "gov";
  const domesticList = isGov ? govOnly(domesticAll) : picks.domestic.items;
  const overseasList = isGov ? govOnly(overseasAll) : picks.overseas.items;
  const showCommon = !isGov && common.length > 0;

  const domesticItem = (a: NewsArticle) =>
    NAVER_ENABLED ? (
      // 네이버 기사는 약관에 맞춰 제목·언론사·날짜·링크만 보인다
      <BriefItem key={a.url} href={a.url} title={a.title} meta={`${a.press || "언론사 정보 없음"} · ${briefDate(a.publishedAt)}`} />
    ) : (
      <BriefItem
        key={a.url}
        href={a.url}
        title={a.title}
        gov={!isGov && a.source === "gov"}
        meta={`${a.press} · ${briefDate(a.publishedAt)}`}
      />
    );
  const overseasItem = (a: NewsArticle) => (
    <BriefItem
      key={a.url}
      href={a.url}
      title={a.titleKo ?? a.title}
      gov={!isGov && a.source === "gov"}
      meta={`${a.press} · ${briefDate(a.publishedAt)}`}
    />
  );

  return (
    // 화면에서 가장 먼저 눈에 들어오도록: 굵은 빨간 윗줄, 옅은 빨간 바탕, 큰 제목
    // "긴급 N건" 표시와 기사 앞 "긴급" 표시는 두지 않는다 (2026-12-04 사용자 결정). 긴급 기사는 칸 맨 앞에 오는 것으로만 드러난다.
    // 2026-12-04: 한 화면에 다 보이게 위아래 여백과 제목 크기를 줄였다
    <section className="mb-3 rounded-xl border-2 border-[#e9a8a8] border-t-[5px] border-t-[#c62828] bg-[#fff8f8] px-3 py-2.5 shadow-sm sm:px-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-[19px] font-extrabold text-[#b71c1c]">주요 소식</h2>
        <span className="text-[12.5px] font-semibold text-muted">최근 {BRIEF_DAYS}일</span>
        <div role="group" aria-label="주요 소식 보기" className="ml-auto inline-flex rounded-md border border-[#f0d0d0] bg-white p-0.5">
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
              className={`cursor-pointer rounded px-3 py-0.5 text-[13px] font-bold focus-visible:outline-2 focus-visible:outline-brand-sky ${
                view === key ? "bg-[#c62828] text-white" : "text-muted hover:text-[#b71c1c]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 공통 칸은 짝이 있을 때만 보인다 (2026-12-03: 빈 칸으로 두지 않기). 없거나 "정부"를 골랐으면 국내·해외 2칸 */}
      <div className={`grid gap-2.5 ${showCommon ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {showCommon && (
        <BriefColumn title="국내·해외 공통 품목" empty="국내·해외에 함께 나온 중요한 품목 소식이 아직 없습니다.">
          {common.map((c) => (
            <li key={c.product} className="min-w-0 py-1.5 first:pt-0 last:pb-0">
              <p className="mb-1 text-[12.5px] font-bold text-brand-navy">{c.product}</p>
              {/* 어느 쪽이 국내·해외 기사인지 작은 표시를 붙인다 */}
              <ul className="grid gap-1.5">
                <li className="flex min-w-0 gap-1.5">
                  <span className="mt-[3px] h-fit shrink-0 rounded bg-brand-sky-pale px-1 py-px text-[11.5px] font-bold text-brand-sky">국내</span>
                  <ul className="min-w-0 flex-1">{domesticItem(c.domestic)}</ul>
                </li>
                <li className="flex min-w-0 gap-1.5">
                  <span className="mt-[3px] h-fit shrink-0 rounded bg-[#fff1e6] px-1 py-px text-[11.5px] font-bold text-[#b4530f]">해외</span>
                  <ul className="min-w-0 flex-1">{overseasItem(c.overseas)}</ul>
                </li>
              </ul>
            </li>
          ))}
        </BriefColumn>
        )}
        <BriefColumn
          key={`domestic-${view}`}
          title={isGov ? "국내 정부 발표" : NAVER_ENABLED ? "국내 뉴스 (네이버)" : "국내 뉴스"}
          empty={isGov ? `최근 ${BRIEF_DAYS}일 동안 국내 정부 발표가 없습니다.` : `최근 ${BRIEF_DAYS}일 동안 회사 품목·화학 관련 국내 기사가 없습니다.`}
        >
          {domesticList.map(domesticItem)}
        </BriefColumn>
        <BriefColumn
          key={`overseas-${view}`}
          title={isGov ? "해외 정부 발표 (미국·EU)" : "해외 뉴스"}
          empty={isGov ? `최근 ${BRIEF_DAYS}일 동안 해외 정부 발표가 없습니다.` : `최근 ${BRIEF_DAYS}일 동안 회사 품목·화학 관련 해외 기사가 없습니다.`}
        >
          {overseasList.map(overseasItem)}
        </BriefColumn>
      </div>
    </section>
  );
}

/**
 * 주요 소식 한 칸. 기사 사이에 옅은 구분선을 둔다 (2026-12-03 팀 의견)
 * 3건까지 보이고, 더 있으면 "+N건 더 보기"로 그 자리에서 펼친다 (상자 크기는 평소 그대로, 중요한 기사가 몰려도 빠지지 않게)
 */
function BriefColumn({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  const [open, setOpen] = useState(false);
  const hidden = children.length - BRIEF_SHOWN;
  const shown = open ? children : children.slice(0, BRIEF_SHOWN);
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-[#f0d0d0] bg-white px-3 py-2 shadow-sm">
      <p className="mb-1.5 border-b border-line-soft pb-1 text-[14.5px] font-extrabold text-ink">{title}</p>
      {children.length === 0 ? (
        <p className="py-3 text-[13.5px] text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line-soft">{shown}</ul>
      )}
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-1.5 cursor-pointer self-start rounded border border-line bg-white px-2 py-0.5 text-[13px] font-semibold text-muted hover:border-brand-sky hover:text-brand-sky"
        >
          {open ? "접기" : `+${hidden}건 더 보기`}
        </button>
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
}: {
  href: string;
  title: string;
  meta: string;
  gov?: boolean; // 정부 발표(국내 부처·미국·EU)면 남색 "정부" 표시
  breaking?: boolean; // KOTRA 단신속보면 빨간 "속보" 표시와 빨간 왼쪽 띠
}) {
  return (
    // 2026-12-04: 1366×768 노트북에서도 한 화면에 들어가게 제목은 한 줄, 언론사·날짜는 같은 줄 오른쪽에 둔다 (전체 제목은 마우스를 올리면 보임)
    <li className={`flex min-w-0 items-baseline gap-2 py-1.5 first:pt-0 last:pb-0 ${breaking ? "rounded border-l-4 border-[#c62828] bg-[#fff6f6] pl-2" : ""}`}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={title}
        // 넓은 화면(1280px 이상)은 한 줄, 좁은 창은 두 줄까지 (1024 창에서 제목이 너무 잘렸다, 2026-12-05)
        className="line-clamp-2 min-w-0 flex-1 text-[15px] leading-[1.4] font-bold text-ink hover:text-brand-sky hover:underline xl:line-clamp-none xl:truncate"
      >
        {breaking && <BreakingBadge small />}
        {gov && (
          <span className="mr-1 rounded bg-brand-navy px-1 py-px align-[1px] text-[11.5px] font-bold text-white">정부</span>
        )}
        {title}
      </a>
      <span className="shrink-0 text-[12.5px] whitespace-nowrap text-faint">{meta}</span>
    </li>
  );
}
