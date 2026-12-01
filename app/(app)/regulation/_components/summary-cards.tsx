import Link from "next/link";
import type { Summary } from "../_lib/screen-data";
import { viewHref } from "./view";
import type { ListKind, ViewState } from "./view";

// 요약 카드 3개(바뀐 규제 / 바뀐 법령 / 조회 실패). 바뀐 규제·법령을 누르면 구분 거르기(?kind=regulation|law)가 걸리고(머리줄 구분 칸에 보임),
// 조회 실패는 ?filter=failed. 기간은 유지, 다시 누르면 푼다.
// 바뀐 규제·법령 = 날짜(detected_at)가 최근 7일(오늘 포함)인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이 똑같이 센다).
// 위쪽 띠 색: 1건 이상이면 눈에 띄는 색, 0이면 회색(line). 빨간색이 없어서 '조회 실패'는 가장 진한 색(brand-navy).

type Card = {
  key: ListKind | "failed";
  title: string;
  basis: string; // 제목 아래 작은 글씨: 무엇을 세는지
  count: number;
  hot: string; // 1건 이상일 때 띠 색
};

export function SummaryCards({ summary, view }: { summary: Summary; view: ViewState }) {
  const cards: Card[] = [
    { key: "regulation", title: "바뀐 규제", basis: "최근 7일 동안 바뀐 것", count: summary.changedRegulations, hot: "bg-brand-sky" },
    { key: "law", title: "바뀐 법령", basis: "최근 7일 동안 바뀐 것", count: summary.changedLaws, hot: "bg-brand-sky" },
    { key: "failed", title: "조회 실패", basis: "가장 최근 확인에서 실패한 출처", count: summary.failedSources, hot: "bg-brand-navy" },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {cards.map((c) => {
        const active =
          view.tab === "changes" && (c.key === "failed" ? view.filter === "failed" : view.filter !== "failed" && view.kind === c.key);
        const strip = c.count > 0 ? c.hot : "bg-line";
        // 다시 누르면 거르기를 푼다. 기간은 그대로.
        const href =
          c.key === "failed"
            ? viewHref(view, { tab: "changes", filter: active ? null : "failed" })
            : viewHref(view, { tab: "changes", filter: null, kind: active ? null : c.key });
        return (
          <Link
            key={c.key}
            href={href}
            className={`block overflow-hidden rounded-xl border bg-white transition-colors hover:border-brand-sky ${
              active ? "border-brand-sky ring-2 ring-brand-sky-pale" : "border-line"
            }`}
          >
            <div className={`h-1.5 ${strip}`} />
            <div className="px-4 py-3">
              <p className="text-[12.5px] font-semibold text-muted">{c.title}</p>
              <p className="text-[11px] text-faint">{c.basis}</p>
              <p className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink">
                {c.count}
                <span className="ml-0.5 text-[14px] font-semibold text-muted">건</span>
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
