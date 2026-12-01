import Link from "next/link";
import type { Summary } from "../_lib/screen-data";
import { viewHref } from "./view";
import type { ListKind, ViewState } from "./view";

// 요약 카드 2개(바뀐 규제 / 바뀐 법령). 누르면 구분 거르기(?kind=regulation|law)가 걸리고(조건 칩과 머리줄 구분 칸에 보임), 다시 누르면 푼다. 기간은 유지.
// 숫자 = 날짜(detected_at)가 최근 7일(오늘 포함)인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이 똑같이 센다). 목록의 기간 버튼과 상관없이 늘 최근 7일.
// 조회 실패는 카드 대신 카드 위 "확인 상태" 한 줄(check-status.tsx)로 보여 준다.
// 위쪽 띠 색: 1건 이상이면 눈에 띄는 색, 0이면 회색(line).

type Card = {
  key: ListKind;
  title: string;
  basis: string; // 제목 아래 작은 글씨: 무엇을 세는지
  count: number;
};

export function SummaryCards({ summary, view }: { summary: Summary; view: ViewState }) {
  const cards: Card[] = [
    {
      key: "regulation",
      title: "바뀐 규제",
      basis: "최근 7일 동안 바뀐 것",
      count: summary.changedRegulations,
    },
    {
      key: "law",
      title: "바뀐 법령",
      basis: "최근 7일 동안 바뀐 것",
      count: summary.changedLaws,
    },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cards.map((c) => {
        const active = view.tab === "changes" && view.kind === c.key;
        const strip = c.count > 0 ? "bg-brand-sky" : "bg-line";
        // 다시 누르면 거르기를 푼다. 기간은 그대로. 예전 ?filter=failed 는 카드를 누르면 지운다.
        const href = viewHref(view, {
          tab: "changes",
          filter: null,
          kind: active ? null : c.key,
        });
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
