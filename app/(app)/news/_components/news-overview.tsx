"use client";

// 이 파일은 뉴스 화면 맨 위의 "수집 상태"와 "주요 소식" 역할을 한다.
//   - 수집 상태: 국내·해외·KOTRA 마다 마지막 수집이 성공했는지, 실패했으면 왜인지 보여 준다.
//     개발자가 없어도 직원이 "수집이 멈췄다"는 것을 알아챌 수 있게 하기 위해서다.
//   - 주요 소식: "국내·해외 공통 품목"(같은 품목의 국내·해외 중요 기사 짝), 국내, 해외 3칸. 칸마다 긴급 먼저, 남는 자리는 관련 최신 기사.
//     지난 방문 뒤 새로 들어온 기사에는 NEW 표시. 안내 문구는 두지 않는다 (2026-12-03 팀 의견).
//     제목 옆 빨간 표시는 긴급 기사 수다. 긴급 기사가 없으면 표시하지 않는다. "주의" 문구는 화면에 보이지 않는다 (고르는 기준에는 그대로 씀).
//     긴급·주의 기사가 없는 칸은 비워 두지 않고 회사 품목·화학 관련 최신 기사를 3건까지 대신 보여 준다.
//     꼭 볼 기사 고르는 법:
//       1) 긴급·주의 기사 중에서 (일반 기사는 넣지 않음)
//       2) 제목에 회사 품목 이름이나 화학·원료·비료 같은 관련 말이 있는 것만 (회사 업무와 먼 기사 빼기)
//       3) 기고·칼럼 같은 의견 글은 빼고
//       4) 긴급 먼저, 같은 중요도는 최신순, 비슷한 기사는 하나만, 칸마다 4건까지
//     기사 옆에 어떤 말 때문에 골랐는지(예: 반덤핑) 작게 보여 준다.
//     출처마다 칸을 나눠 네이버 기사를 다른 출처와 섞지 않는다. 네이버 기사는 제목·언론사·날짜·링크만 보인다.
// "지난 방문" 시각은 이 브라우저에만 저장한다(localStorage). 다른 컴퓨터에서 열면 따로 센다.
// 30분 안에 새로 고침하거나 다시 열면 같은 방문으로 보아, 새 기사 수가 0으로 돌아가지 않는다.

import { useEffect, useRef, useState } from "react";
import type { ArticleListResult, DomesticResult, NewsArticle, Outcome } from "../_lib/collect";
import { pickBrief, pickCommon } from "../_lib/briefing";
import type { CollectionStatus } from "../_lib/screen-data";
import { BreakingBadge } from "./breaking-badge";
import { NAVER_ENABLED } from "../_lib/keywords";
import { formatSeoulDate, formatSeoulDateTime } from "../_lib/text";

// 방문 기록 (이 브라우저에만 저장)
//   - CURRENT: 지금 방문이 시작된 뒤 마지막으로 화면을 연 시각
//   - PREVIOUS: 그 전 방문의 마지막 시각. "새 기사"는 이 시각 이후에 저장된 기사를 센다
// 30분 안에 다시 열면(새로 고침 포함) 같은 방문으로 보고 PREVIOUS 를 바꾸지 않는다.
const CURRENT_VISIT_KEY = "news:currentVisit";
const PREVIOUS_VISIT_KEY = "news:previousVisit";
const OLD_VISIT_KEY = "news:lastVisit"; // 예전 버전이 쓰던 칸 (있으면 한 번 옮긴다)
const SAME_VISIT_MS = 30 * 60 * 1000;

// ───────── 수집 상태 ─────────

const STATE_STYLE: Record<CollectionStatus["state"], { dot: string; text: string; label: string }> = {
  ok: { dot: "bg-[#1f9d55]", text: "text-[#1f7a43]", label: "정상" },
  partial: { dot: "bg-[#e0a100]", text: "text-[#7a5200]", label: "일부만 수집" },
  failed: { dot: "bg-[#c62828]", text: "text-[#a11d1d]", label: "실패" },
  never: { dot: "bg-faint", text: "text-muted", label: "아직 수집 전" },
  sample: { dot: "bg-faint", text: "text-muted", label: "키 없음 · 샘플" },
};

/** 출처별 마지막 수집 상태. 문제가 있으면 노란·빨간색으로 이유를 보여 준다. */
/**
 * 수집 상태 작은 한 줄: "수집 상태 ● 국내 ● 해외 ● KOTRA · 12-01 10:13"
 * 품목 버튼 옆(다른 탭에서는 목록 위 오른쪽)에 작게 둔다. 점 색으로 정상(초록)·일부 실패(노랑)·실패(빨강)를 보인다.
 */
export function CollectionStatusInline({ status }: { status: CollectionStatus[] }) {
  const times = status.map((s) => s.at).filter((t): t is string => !!t).sort();
  const latest = times.at(-1);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-faint">
      <span className="font-semibold text-muted">수집 상태</span>
      {status.map((s) => {
        const style = STATE_STYLE[s.state];
        return (
          <span
            key={s.source}
            className="inline-flex items-center gap-1"
            title={`${s.label}: ${style.label}${s.message ? ` — ${s.message}` : ""}${s.lastSuccessAt && s.state !== "ok" ? ` (마지막 정상 수집 ${formatSeoulDateTime(s.lastSuccessAt)})` : ""}`}
          >
            <span className={`inline-block size-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
            {s.label.split(" ")[0]}
            <span className="sr-only">{style.label}</span>
          </span>
        );
      })}
      {latest && <span>· {formatSeoulDateTime(latest)}</span>}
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

/** 지난 방문 뒤에 새로 저장된 기사인지 (지난 방문을 모르면 false) */
function isNewSince(a: NewsArticle, since: number | null): boolean {
  return since !== null && !!a.savedAt && new Date(a.savedAt).getTime() > since;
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
  /** 이 시각 이후 기사만 고른다 (최근 30일. 화면에는 90일치까지 와 있다) */
  since: number;
}) {
  // 지난 방문 시각: 화면을 처음 그린 뒤 브라우저에서 읽고, 지금 시각으로 바꿔 둔다. (한 번만)
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    let store: Storage;
    try {
      store = window.localStorage;
      store.getItem(CURRENT_VISIT_KEY); // 저장소가 막힌 브라우저(일부 사생활 보호 모드)는 여기서 오류가 난다
    } catch {
      return; // 방문 기록 없이 브리핑만 보여 준다
    }
    const now = Date.now();
    const current = Number(store.getItem(CURRENT_VISIT_KEY) ?? store.getItem(OLD_VISIT_KEY)) || 0;
    let previous = Number(store.getItem(PREVIOUS_VISIT_KEY)) || 0;
    // 30분 넘게 지나 다시 왔으면 새 방문: 지난 방문 시각을 한 칸 밀어 둔다.
    if (current > 0 && now - current > SAME_VISIT_MS) {
      previous = current;
      store.setItem(PREVIOUS_VISIT_KEY, String(previous));
    }
    try {
      store.setItem(CURRENT_VISIT_KEY, String(now));
      store.removeItem(OLD_VISIT_KEY);
    } catch {
      // 저장 공간이 가득 찬 경우 등: 이번 방문 기록만 못 남긴다
    }
    // 브라우저 저장값은 화면을 그린 뒤에만 읽을 수 있어 여기서 상태를 바꾼다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (previous > 0) setLastVisit(previous);
  }, []);

  const recent = (a: NewsArticle) => !a.publishedAt || new Date(a.publishedAt).getTime() >= since;
  const domesticAll = domestic.ok ? [...domestic.data.products, ...domestic.data.issues].flatMap((g) => g.articles).filter(recent) : [];
  const overseasAll = overseas.ok ? overseas.data.articles.filter(recent) : [];

  // 국내·해외 공통: 같은 품목을 국내·해외가 함께 다룬 소식 (2026-12-03 팀 의견으로 KOTRA 칸 대신 맨 앞에 둠. KOTRA 는 KOTRA 소식 탭)
  const common = pickCommon(domesticAll, overseasAll, productNames);
  const picks = {
    // 네이버 기사는 약관상 네이버가 준 순서를 지킨다. NewsData 국내 기사는 다른 칸처럼 긴급 먼저·최신순
    domestic: pickBrief(domesticAll, productWords, { keepOrder: NAVER_ENABLED }),
    overseas: pickBrief(overseasAll, productWords),
  };
  // 제목 옆 표시: 긴급 기사 수 (최신 관련 기사로 채운 칸은 세지 않는다)
  const flagged = Object.values(picks).flatMap((p) => (p.fallback ? [] : p.items));
  const urgentCount = flagged.filter((a) => a.importance === "긴급").length;

  const domesticItem = (a: NewsArticle) =>
    NAVER_ENABLED ? (
      // 네이버 기사는 약관에 맞춰 제목·언론사·날짜·링크만 보인다
      <BriefItem key={a.url} href={a.url} title={a.title} meta={`${a.press || "언론사 정보 없음"} · ${formatSeoulDate(a.publishedAt)}`} />
    ) : (
      <BriefItem
        key={a.url}
        href={a.url}
        title={a.title}
        gov={a.source === "gov"}
        isNew={isNewSince(a, lastVisit)}
        badge={a.importance}
        meta={`${a.press} · ${formatSeoulDate(a.publishedAt)}`}
      />
    );
  const overseasItem = (a: NewsArticle) => (
    <BriefItem
      key={a.url}
      href={a.url}
      title={a.titleKo ?? a.title}
      gov={a.source === "gov"}
      isNew={isNewSince(a, lastVisit)}
      badge={a.importance}
      meta={`${a.press} · ${formatSeoulDate(a.publishedAt)}`}
    />
  );

  return (
    // 화면에서 가장 먼저 눈에 들어오도록: 굵은 빨간 윗줄, 옅은 빨간 바탕, 큰 제목과 긴급 건수 표시
    <section className="mb-4 rounded-xl border-2 border-[#e9a8a8] border-t-[6px] border-t-[#c62828] bg-[#fff8f8] px-3 py-3.5 shadow-sm sm:px-5">
      <h2 className="mb-3 flex items-center gap-2 text-[21px] font-extrabold text-[#b71c1c]">
        {urgentCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c62828] px-2.5 py-1 text-[15px] font-extrabold tracking-wide text-white shadow">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" aria-hidden="true" />
            긴급 {urgentCount}건
          </span>
        ) : null}
        주요 소식
      </h2>

      {/* 공통 칸은 짝이 있을 때만 보인다 (2026-12-03: 빈 칸으로 두지 않기). 없으면 국내·해외 2칸 */}
      <div className={`grid gap-3 ${common.length > 0 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {common.length > 0 && (
        <BriefColumn title="국내·해외 공통 품목" empty="국내·해외에 함께 나온 중요한 품목 소식이 아직 없습니다.">
          {common.map((c) => (
            <li key={c.product} className="min-w-0 py-2 first:pt-0 last:pb-0">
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
        <BriefColumn title={NAVER_ENABLED ? "국내 뉴스 (네이버)" : "국내 뉴스"} empty="최근 회사 품목·화학 관련 국내 기사가 없습니다.">
          {picks.domestic.items.map(domesticItem)}
        </BriefColumn>
        <BriefColumn title="해외 뉴스" empty="최근 회사 품목·화학 관련 해외 기사가 없습니다.">
          {picks.overseas.items.map(overseasItem)}
        </BriefColumn>
      </div>
    </section>
  );
}

/** 주요 소식 한 칸. 기사 사이에 옅은 구분선을 둔다 (2026-12-03 팀 의견) */
function BriefColumn({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-[#f0d0d0] bg-white px-3 py-2.5 shadow-sm">
      <p className="mb-2 border-b border-line-soft pb-1.5 text-[15.5px] font-extrabold text-ink">{title}</p>
      {children.length === 0 ? (
        <p className="py-3 text-[13.5px] text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line-soft">{children}</ul>
      )}
    </div>
  );
}

function BriefItem({
  href,
  title,
  meta,
  badge,
  breaking = false,
  isNew = false,
  gov = false,
}: {
  href: string;
  title: string;
  meta: string;
  isNew?: boolean; // 지난 방문 뒤에 새로 들어온 기사면 NEW 표시 (네이버 기사는 약관상 표시 안 함)
  badge?: string;
  gov?: boolean; // 정부 발표(국내 부처·미국·EU)면 남색 "정부" 표시
  breaking?: boolean; // KOTRA 단신속보면 빨간 "속보" 표시와 빨간 왼쪽 띠
}) {
  return (
    <li className={`min-w-0 py-2 first:pt-0 last:pb-0 ${breaking ? "rounded border-l-4 border-[#c62828] bg-[#fff6f6] pl-2" : ""}`}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={title}
        // 제목은 두 줄까지만 보인다 (긴 제목 때문에 칸 높이가 들쭉날쭉하지 않게. 전체 제목은 마우스를 올리면 보임)
        className="line-clamp-2 text-[16px] leading-[1.45] font-bold text-ink hover:text-brand-sky hover:underline"
      >
        {breaking && <BreakingBadge small />}
        {gov && (
          <span className="mr-1 rounded bg-brand-navy px-1 py-px align-[1px] text-[11.5px] font-bold text-white">정부</span>
        )}
        {isNew && (
          <span className="mr-1 rounded bg-[#fdeeee] px-1 py-px align-[1px] text-[11.5px] font-bold text-[#c62828]">NEW</span>
        )}
        {/* "긴급"만 표시한다 ("주의" 문구는 보이지 않게) */}
        {badge === "긴급" && (
          <span className="mr-1 rounded bg-[#c62828] px-1 py-px align-[1px] text-[11.5px] font-bold text-white">긴급</span>
        )}
        {title}
      </a>
      <span className="text-[13px] text-faint">{meta}</span>
    </li>
  );
}
