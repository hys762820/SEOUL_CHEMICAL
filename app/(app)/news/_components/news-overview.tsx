"use client";

// 이 파일은 뉴스 화면 맨 위의 "수집 상태"와 "오늘의 브리핑" 역할을 한다.
//   - 수집 상태: 국내·해외·KOTRA 마다 마지막 수집이 성공했는지, 실패했으면 왜인지 보여 준다.
//     개발자가 없어도 직원이 "수집이 멈췄다"는 것을 알아챌 수 있게 하기 위해서다.
//   - 오늘의 브리핑: 지난 방문 이후 새로 들어온 기사 수와, 출처별로 꼭 볼 기사(긴급·주의)를 몇 건씩 보여 준다.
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
import { pickImportant } from "../_lib/briefing";
import { importanceReason } from "../_lib/importance";
import type { CollectionStatus } from "../_lib/screen-data";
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
export function CollectionStatusBar({ status }: { status: CollectionStatus[] }) {
  const problems = status.filter((s) => s.state === "failed" || s.state === "partial");
  return (
    <div
      className={`mb-3 rounded-lg border px-3 py-2 text-[13.5px] ${
        problems.length > 0 ? "border-[#f2d28a] bg-[#fffbeb]" : "border-line-soft bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-bold text-ink">수집 상태</span>
        {status.map((s) => {
          const style = STATE_STYLE[s.state];
          return (
            <span key={s.source} className="inline-flex items-center gap-1.5">
              <span className={`inline-block size-2 rounded-full ${style.dot}`} aria-hidden="true" />
              <span className="text-muted">{s.label}</span>
              <span className={`font-semibold ${style.text}`}>{style.label}</span>
              {s.at && <span className="text-faint">{formatSeoulDateTime(s.at)}</span>}
            </span>
          );
        })}
      </div>
      {problems.map((s) => (
        <p key={s.source} className="mt-1 text-[#7a5200]">
          {s.label}: {s.message || "원인을 알 수 없는 오류"}
          {s.lastSuccessAt ? ` (마지막 정상 수집 ${formatSeoulDateTime(s.lastSuccessAt)})` : ""}
        </p>
      ))}
    </div>
  );
}

// ───────── 오늘의 브리핑 ─────────

function countNew(articles: NewsArticle[], since: number | null): number {
  if (since === null) return 0;
  return new Set(articles.filter((a) => a.savedAt && new Date(a.savedAt).getTime() > since).map((a) => a.url)).size;
}

export function Briefing({
  domestic,
  overseas,
  kotra,
  productWords,
}: {
  domestic: Outcome<DomesticResult>;
  overseas: Outcome<ArticleListResult>;
  kotra: Outcome<ArticleListResult>;
  productWords: string[];
}) {
  // 지난 방문 시각: 화면을 처음 그린 뒤 브라우저에서 읽고, 지금 시각으로 바꿔 둔다. (한 번만)
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const [firstVisit, setFirstVisit] = useState(false);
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
    else setFirstVisit(true);
  }, []);

  const domesticAll = domestic.ok ? [...domestic.data.products, ...domestic.data.issues].flatMap((g) => g.articles) : [];
  const overseasAll = overseas.ok ? overseas.data.articles : [];
  const kotraAll = kotra.ok ? kotra.data.articles : [];

  const newCounts = {
    domestic: countNew(domesticAll, lastVisit),
    overseas: countNew(overseasAll, lastVisit),
    kotra: countNew(kotraAll, lastVisit),
  };
  const newTotal = newCounts.domestic + newCounts.overseas + newCounts.kotra;

  return (
    <section className="mb-3 rounded-xl border border-line bg-white px-3 py-3 sm:px-5">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[17px] font-bold text-ink">오늘의 브리핑</h2>
        <span className="text-[13.5px] text-muted">
          {lastVisit !== null
            ? `지난 방문(${formatSeoulDateTime(new Date(lastVisit).toISOString())}) 이후 새 기사 ${newTotal}건 · 국내 ${newCounts.domestic} · 해외 ${newCounts.overseas} · KOTRA ${newCounts.kotra}`
            : firstVisit
              ? "이 브라우저에서 처음 방문했습니다. 다음 방문부터 새 기사 수를 알려 드립니다."
              : ""}
        </span>
        <span className="ml-auto text-[12.5px] text-faint">
          회사 품목·화학 관련 기사 중 긴급(품목 + 수출 통제·반덤핑·관세 등)과 주의(규제·가격 변동) · 의견 글 제외
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <BriefColumn
          tag="국내"
          tagClass="bg-brand-sky-pale text-brand-sky"
          title="국내 뉴스 (네이버)"
          items={pickImportant(domesticAll, productWords, { keepOrder: true })}
          render={(a) => (
            // 네이버 기사는 약관에 맞춰 네이버가 준 순서 그대로, 제목·언론사·날짜·링크만 보인다. (중요도·선정 이유 표시 없음)
            <BriefItem key={a.url} href={a.url} title={a.title} meta={`${a.press || "언론사 정보 없음"} · ${formatSeoulDate(a.publishedAt)}`} />
          )}
        />
        <BriefColumn
          tag="해외"
          tagClass="bg-[#fff1e6] text-[#b4530f]"
          title="해외 뉴스"
          items={pickImportant(overseasAll, productWords)}
          render={(a) => (
            <BriefItem
              key={a.url}
              href={a.url}
              title={a.titleKo ?? a.title}
              badge={a.importance}
              reason={importanceReason(a.title)}
              meta={`${a.press} · ${formatSeoulDate(a.publishedAt)}`}
            />
          )}
        />
        <BriefColumn
          tag="KOTRA"
          tagClass="bg-[#eaf5ee] text-[#1f7a43]"
          title="KOTRA 소식"
          items={pickImportant(kotraAll, productWords)}
          render={(a) => (
            <BriefItem
              key={a.url}
              href={a.url}
              title={a.title}
              badge={a.importance}
              reason={importanceReason(a.title)}
              meta={`${a.country ?? ""} · ${formatSeoulDate(a.publishedAt)}`}
            />
          )}
        />
      </div>
    </section>
  );
}

function BriefColumn({
  tag,
  tagClass,
  title,
  items,
  render,
}: {
  tag: string;
  tagClass: string;
  title: string;
  items: NewsArticle[];
  render: (a: NewsArticle) => React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-line-soft px-3 py-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[14px] font-bold text-ink">
        <span className={`rounded px-1.5 py-px text-[12px] font-bold ${tagClass}`}>{tag}</span>
        {title} · 꼭 볼 기사
      </p>
      {items.length === 0 ? (
        <p className="py-3 text-[13.5px] text-muted">오늘은 회사 품목 관련 긴급·주의 기사가 없습니다.</p>
      ) : (
        <ul className="grid gap-1.5">{items.map(render)}</ul>
      )}
    </div>
  );
}

function BriefItem({
  href,
  title,
  meta,
  badge,
  reason,
}: {
  href: string;
  title: string;
  meta: string;
  badge?: string;
  reason?: string; // 어떤 말 때문에 골랐는지 (예: 반덤핑)
}) {
  return (
    <li className="min-w-0">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-[14px] leading-[1.4] font-semibold text-ink hover:text-brand-sky hover:underline"
      >
        {badge && (
          <span
            className={`mr-1 rounded px-1 py-px align-[1px] text-[11.5px] font-bold ${
              badge === "긴급" ? "bg-[#c62828] text-white" : "bg-[#fff1cc] text-[#7a5200]"
            }`}
          >
            {badge}
          </span>
        )}
        {title}
      </a>
      <span className="text-[12.5px] text-faint">
        {meta}
        {reason && <span className="ml-1.5 rounded bg-canvas px-1 py-px text-muted">선정 이유: {reason}</span>}
      </span>
    </li>
  );
}
