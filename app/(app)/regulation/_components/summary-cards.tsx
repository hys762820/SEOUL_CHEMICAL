import Link from "next/link";
import type { Summary } from "../_lib/screen-data";
import { viewHref } from "./view";
import type { Filter, ViewState } from "./view";

// 요약 카드 4개. 누르면 아래 바뀐 내역이 그 조건으로 걸러진다(?filter=...).
// 위쪽 띠 색: 1건 이상이면 눈에 띄는 색, 0이면 회색(line).
// globals.css에 빨간색이 없어서 '확인 필요'·'조회 실패'는 가장 진한 색(brand-navy)을 쓴다.

type Card = {
  filter: Filter;
  title: string;
  count: number | null; // null이면 "준비 중"
  hot: string; // 1건 이상일 때 띠 색
  note?: string;
};

export function SummaryCards({ summary, view }: { summary: Summary; view: ViewState }) {
  const cards: Card[] = [
    { filter: "regulation", title: "바뀐 규제", count: summary.changedRegulations, hot: "bg-brand-sky" },
    { filter: "law", title: "바뀐 법령", count: null, hot: "bg-brand-sky", note: "법령 API 승인 후" },
    { filter: "check", title: "확인 필요", count: summary.needCheck, hot: "bg-brand-navy" },
    { filter: "failed", title: "조회 실패", count: summary.failedSources, hot: "bg-brand-navy" },
  ];

  return (
    <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const active = view.tab === "changes" && view.filter === c.filter;
        const strip = c.count != null && c.count > 0 ? c.hot : "bg-line";
        // 다시 누르면 거르기를 푼다.
        const href = viewHref(view, { tab: "changes", filter: active ? null : c.filter });
        return (
          <Link
            key={c.filter}
            href={href}
            className={`block overflow-hidden rounded-xl border bg-white transition-colors hover:border-brand-sky ${
              active ? "border-brand-sky ring-2 ring-brand-sky-pale" : "border-line"
            }`}
          >
            <div className={`h-1.5 ${strip}`} />
            <div className="px-4 py-3">
              <p className="text-[12.5px] font-semibold text-muted">{c.title}</p>
              {c.count == null ? (
                <>
                  <p className="mt-1 text-[22px] leading-tight font-extrabold tracking-[-0.03em] text-faint">준비 중</p>
                  <p className="text-[11.5px] text-faint">{c.note}</p>
                </>
              ) : (
                <p className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink">
                  {c.count}
                  <span className="ml-0.5 text-[14px] font-semibold text-muted">건</span>
                </p>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
