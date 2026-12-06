import Link from "next/link";
import type { ReactNode } from "react";
import type { OverseasSummary } from "../_lib/overseas-screen";
import type { CardItemTag, Summary } from "../_lib/screen-data";
import { MoreToggle } from "./more-toggle";
import { SUMMARY_CARD_LINKS, seoulDay, shortDateTime, viewHref } from "./view";
import type { ListKind, OverseasCountry, ViewState } from "./view";

// 요약 카드 3개(규제 변경 / 법령 변경 / 새 해외 문서, 2026-12-04 "바뀐 …"에서 바꿈). 모두 최근 7일(오늘 포함, 서울), 목록의 기간 버튼과 상관없다.
// "최근 7일" 기준과 확인 시각은 카드마다 제목 줄 오른쪽 작은 회색 글씨(2026-12-05, 카드 위 한 줄 check-line.tsx 는 없앰).
// - 규제 변경·법령 변경 = 날짜(detected_at)가 최근 7일인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이, 알림 꺼진 품목은 바뀐 규제에서 뺌, screen-data.ts loadSummary).
// - 새 해외 문서 = regulation_overseas_docs 에서 처음 본 날(first_seen_at)이 최근 7일인 켜진 줄 수 = 해외 규제 목록 [최근 7일] 전체 건수(overseas-screen.ts loadOverseasSummary).
// 카드 왼쪽(제목·설명·숫자)을 누르면: 규제 변경 → 변경 내역(구분 규제, 최근 7일), 법령 변경 → 변경 내역(구분 법령, 최근 7일), 새 해외 문서 → 해외 규제(최근 7일).
// 지금 그 화면(그 구분이 걸린 변경 내역, 해외 규제 탭)이면 카드 테두리를 남색으로.
// 오른쪽(좁은 화면은 아래)에 "해당 품목"·"나라" 태그: "19. 글리세린 · 2건", "미국 · 2건". 건수 많은 순, 6개까지 넘으면 "+N"(그 자리에서 펼치고 "접기", more-toggle.tsx).
//   품목 태그는 그 카드 구분 + 그 품목으로 거른 변경 내역(최근 7일), 나라 태그는 그 나라로 거른 해외 규제(최근 7일). "모든 품목" 태그는 누를 수 없다.
// 0건이면 숫자 아래 "최근 7일 동안 … 없습니다"(진한 색). 위쪽 띠는 세 카드 모두 남색 계열(건수가 있으면 진하게, 0건이면 옅게).
// 빨간색·흐린 회색 글씨를 쓰지 않는다. 휴대폰 폭에서는 카드가 세로로 쌓인다.

const MAX_TAGS = 6;
const TAG = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12.5px] leading-snug font-semibold text-brand-navy";
const TAG_LINK = `${TAG} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`;

type CardKey = ListKind | "overseas";

type Card = {
  key: CardKey;
  title: string;
  count: number;
  emptyText: string; // 0건일 때 숫자 아래
  href: string;
  active: boolean;
  tagLabel: string; // "해당 품목" / "발행국"(문서를 낸 나라, 2026-12-03 "나라"에서 바꿈)
  tags: ReactNode[];
};

/** 카드 이름·누르면 갈 곳(view.ts SUMMARY_CARD_LINKS, 홈 화면 값 public.ts 와 같이 씀) */
const cardLink = (key: CardKey) => SUMMARY_CARD_LINKS.find((c) => c.key === key)!;

/**
 * 카드 제목 줄 오른쪽 작은 회색 글씨(2026-12-05, 카드 위 한 줄 check-line.tsx 를 없애고 옮김): "최근 7일 · 국내 14:16 확인".
 * 시각은 collection_runs 의 마지막 성공 실행(screen-data.ts loadLastSuccessAt). 오늘이 아니면 뒤에 "(2일 전)"(하늘색, 빨간색 아님).
 */
export type CardChecks = {
  domestic: string | null; // 국내 마지막 성공 확인(ISO)
  overseas: string | null; // 해외 마지막 성공 확인(ISO)
  noticesMissing: boolean; // 입법·행정예고 단계만 실패했거나 기록이 없음 → 법령 변경 카드 아래 한 줄
  today: string; // 서울 YYYY-MM-DD
};

function daysAgo(iso: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seoulDay(iso)}T00:00:00Z`)) / 86_400_000);
}

function CheckStamp({ label, at, today }: { label: string; at: string | null; today: string }) {
  if (!at) return <span className="text-[12px] font-normal whitespace-nowrap text-muted">최근 7일 · {label} 확인 기록 없음</span>;
  const ago = daysAgo(at, today);
  const time = shortDateTime(at).slice(6); // "MM/DD HH:mm" → "HH:mm"
  return (
    <span className="text-[12px] font-normal whitespace-nowrap text-muted tabular-nums">
      최근 7일 · {label} {time} 확인
      {ago > 0 && <span className="ml-1 font-semibold text-brand-sky">({ago}일 전)</span>}
    </span>
  );
}

export function SummaryCards({ summary, overseas, view, checks }: { summary: Summary; overseas: OverseasSummary; view: ViewState; checks: CardChecks }) {
  const stamp: Record<CardKey, ReactNode> = {
    regulation: <CheckStamp label="국내" at={checks.domestic} today={checks.today} />,
    law: <CheckStamp label="국내" at={checks.domestic} today={checks.today} />,
    notice: null,
    overseas: <CheckStamp label="해외" at={checks.overseas} today={checks.today} />,
  };
  const cards: Card[] = [
    {
      key: "regulation",
      title: cardLink("regulation").title,
      count: summary.changedRegulations,
      emptyText: "변경 사항이 없습니다",
      href: viewHref(view, cardLink("regulation").link),
      active: view.tab === "changes" && view.kind === "regulation",
      tagLabel: "해당 품목",
      tags: summary.regulationItems.map((t) => itemTag(t, "regulation", "규제 변경", view)),
    },
    {
      key: "law",
      title: cardLink("law").title,
      count: summary.changedLaws,
      emptyText: "변경 사항이 없습니다",
      href: viewHref(view, cardLink("law").link),
      active: view.tab === "changes" && view.kind === "law",
      tagLabel: "해당 품목",
      tags: summary.lawItems.map((t) => itemTag(t, "law", "법령 변경", view)),
    },
    {
      key: "overseas",
      title: cardLink("overseas").title,
      count: overseas.count,
      emptyText: "새로 찾은 것이 없습니다",
      href: viewHref(view, cardLink("overseas").link),
      active: view.tab === "overseas",
      tagLabel: "발행국",
      tags: overseas.countries.map((c) => (
        <Link
          key={c.code}
          href={viewHref(view, { tab: "overseas", countries: [c.code as OverseasCountry], docKind: null, overseasSort: "pub", period: 7, from: null, to: null, item: null })}
          title={`${c.label}에서 최근 7일 동안 새로 찾은 문서 ${c.count}건 보기`}
          className={TAG_LINK}
        >
          {c.label} · {c.count}건
        </Link>
      )),
    },
  ];

  return (
    <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
      {cards.map((c) => {
        const strip = c.count > 0 ? "bg-brand-navy" : "bg-brand-navy/15";
        const shown = c.tags.slice(0, MAX_TAGS);
        const rest = c.tags.slice(MAX_TAGS);
        return (
          <div
            key={c.key}
            className={`overflow-hidden rounded-xl border bg-white transition-colors hover:border-brand-navy ${
              c.active ? "border-brand-navy ring-2 ring-brand-sky-pale" : "border-line"
            }`}
          >
            <div className={`h-1.5 ${strip}`} />
            <div className="flex flex-col gap-2.5 px-4 py-3">
              <Link
                href={c.href}
                aria-current={c.active ? "true" : undefined}
                className="block rounded focus-visible:outline-2 focus-visible:outline-brand-sky"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <span className="text-[16px] leading-tight font-extrabold text-ink">{c.title}</span>
                  {stamp[c.key]}
                </span>
                <p className="mt-1.5 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink tabular-nums">
                  {c.count}
                  <span className="ml-1 text-[18px] font-bold tracking-normal">건</span>
                </p>
                {c.count === 0 && <p className="mt-0.5 text-[13px] font-medium text-ink">{c.emptyText}</p>}
              </Link>
              {/* 입법·행정예고 단계만 실패했거나 기록이 없을 때만(국내 확인과 같은 작업이라 보통은 쓰지 않음) */}
              {c.key === "law" && checks.noticesMissing && <p className="text-[12px] text-muted">입법·행정예고는 아직 받지 못했습니다</p>}
              {c.tags.length > 0 && (
                <div className="min-w-0">
                  <p className="mb-1 text-[12px] font-bold text-ink">{c.tagLabel}</p>
                  <div className="flex flex-wrap gap-1">
                    {shown}
                    {rest.length > 0 && (
                      <MoreToggle count={rest.length} className={TAG} label={c.tagLabel}>
                        {rest}
                      </MoreToggle>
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

/** 해당 품목 태그 하나: "19. 글리세린 · 2건". "모든 품목"은 누를 수 없고, 품목은 그 카드 구분 + 그 품목으로 거른 변경 내역(최근 7일). */
function itemTag(t: CardItemTag, kind: ListKind, title: string, view: ViewState) {
  const text = `${t.label} · ${t.count}건`;
  return t.no == null ? (
    <span key="all" className={TAG} title={`모든 품목에 걸리는 법령 ${t.count}건`}>
      {text}
    </span>
  ) : (
    <Link
      key={t.no}
      href={viewHref(view, { tab: "changes", kind, item: t.no, period: 7, from: null, to: null })}
      title={`${title} 중 ${t.label} ${t.count}건만 보기`}
      className={TAG_LINK}
    >
      {text}
    </Link>
  );
}
