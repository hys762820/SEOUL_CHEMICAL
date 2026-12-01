import Link from "next/link";
import type { CardItemTag, Summary } from "../_lib/screen-data";
import { viewHref } from "./view";
import type { ListKind, ViewState } from "./view";

// 요약 카드 2개(바뀐 규제 / 바뀐 법령). 왼쪽(제목·숫자)을 누르면 구분 거르기(?kind=regulation|law)가 걸리고(조건 칩에 보임), 다시 누르면 푼다. 기간은 유지.
// 숫자 = 날짜(detected_at)가 최근 7일(오늘 포함)인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이 똑같이 센다). 목록의 기간 버튼과 상관없이 늘 최근 7일.
// 오른쪽 빈 곳에 "해당 품목" 태그(같은 7일, screen-data.ts loadSummary): 바뀐 규제는 그 줄의 품목, 바뀐 법령은 관련 품목(law-items.ts).
//   "19. 글리세린 2"처럼 품목마다 줄 수, 건수 많은 순 → 번호 순, 6개까지 넘으면 "+N". "모든 품목" 법령이 있으면 "모든 품목" 태그 하나(누를 수 없음).
//   태그 모양은 목록의 관련 품목 태그와 같다. 누르면 아래 목록이 그 카드 구분 + 그 품목으로 걸러진다(?kind=…&item=번호, 기간 최근 7일).
//   0건이면 태그 자리를 비운다(카드 높이는 그대로). 휴대폰 폭에서는 태그가 숫자 아래로 내려간다.
// 조회 실패는 카드에 두지 않는다(3일 연속 실패만 팝업, failure-popup.tsx). 위쪽 띠 색: 1건 이상이면 눈에 띄는 색, 0이면 회색(line).

const MAX_TAGS = 6;
const TAG = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12px] leading-snug font-semibold text-brand-navy";

type Card = {
  key: ListKind;
  title: string;
  basis: string; // 제목 아래 작은 글씨: 무엇을 세는지
  count: number;
  tags: CardItemTag[];
};

export function SummaryCards({ summary, view }: { summary: Summary; view: ViewState }) {
  const cards: Card[] = [
    { key: "regulation", title: "바뀐 규제", basis: "최근 7일 동안 바뀐 것", count: summary.changedRegulations, tags: summary.regulationItems },
    { key: "law", title: "바뀐 법령", basis: "최근 7일 동안 바뀐 것", count: summary.changedLaws, tags: summary.lawItems },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cards.map((c) => {
        const active = view.tab === "changes" && view.kind === c.key;
        const strip = c.count > 0 ? "bg-brand-sky" : "bg-line";
        // 다시 누르면 거르기를 푼다. 기간은 그대로.
        const href = viewHref(view, { tab: "changes", kind: active ? null : c.key });
        const shown = c.tags.slice(0, MAX_TAGS);
        const rest = c.tags.slice(MAX_TAGS);
        return (
          <div
            key={c.key}
            className={`overflow-hidden rounded-xl border bg-white transition-colors hover:border-brand-sky ${
              active ? "border-brand-sky ring-2 ring-brand-sky-pale" : "border-line"
            }`}
          >
            <div className={`h-1.5 ${strip}`} />
            <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <Link href={href} className="block shrink-0 rounded focus-visible:outline-2 focus-visible:outline-brand-sky">
                <p className="text-[12.5px] font-semibold text-muted">{c.title}</p>
                <p className="text-[11px] text-faint">{c.basis}</p>
                <p className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink">
                  {c.count}
                  <span className="ml-0.5 text-[14px] font-semibold text-muted">건</span>
                </p>
              </Link>
              {c.tags.length > 0 && (
                <div className="min-w-0 sm:max-w-[62%]">
                  <p className="mb-1 text-[10.5px] text-faint sm:text-right">해당 품목</p>
                  <div className="flex flex-wrap gap-1 sm:justify-end">
                    {shown.map((t) =>
                      t.no == null ? (
                        <span key="all" className={TAG} title={`모든 품목에 걸리는 법령 ${t.count}건`}>
                          {t.label} <span className="font-normal">{t.count}</span>
                        </span>
                      ) : (
                        <Link
                          key={t.no}
                          href={viewHref(view, { tab: "changes", kind: c.key, item: t.no, period: 7, from: null, to: null })}
                          title={`${c.title} 중 ${t.label} ${t.count}건만 보기`}
                          className={`${TAG} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
                        >
                          {t.label} <span className="font-normal">{t.count}</span>
                        </Link>
                      ),
                    )}
                    {rest.length > 0 && (
                      <span className={TAG} title={rest.map((t) => `${t.label} ${t.count}`).join(", ")}>
                        +{rest.length}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
