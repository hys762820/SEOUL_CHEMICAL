import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { OverseasSummary } from "../_lib/overseas-screen";
import type { CardItemTag, Summary } from "../_lib/screen-data";
import { cardHealth } from "../_lib/card-health";
import type { ScheduleData } from "../_lib/schedule-load";
import { inRange } from "../_lib/schedule-view";
import { OneLineTags } from "./one-line-tags";
import { screenCardCount, type ScreenCardKey } from "../_lib/summary-card-counts";
import { SCREEN_CARD_LINKS, seoulDay, shortDateTime, viewHref } from "./view";
import type { ListKind, OverseasCountry, ViewState } from "./view";

// 요약 카드 4개(2026-12-13): 국내 변경(규제 + 법령) / 위험물·HS 코드 변경 / 새 해외 문서 / 다가오는 일정.
// 위험물·HS 카드 = 위험물·유해화학물질 지정 + HS 코드 변경의 합계(누르면 두 종류를 함께 거른 변경 내역 ?kind=class). 국내 변경 안의 일부라 국내 변경 카드에도 같이 세어진다.
// 다가오는 일정 = 오늘부터 7일 이내 일정 수, 아래 줄 "30일 이내 N건". 일정 읽기를 기다리지 않게 이 카드만 나중에 채운다(Suspense).
// 넓은 화면(1280px~) 한 줄 4개 같은 폭, 그보다 좁으면 2개씩, 휴대폰은 1개씩. 높이 약 90px(2026-12-13, 76px에서 늘림).
// 홈 화면 값(public.ts)은 예전 카드 4개(view.ts SCREEN_CARD_LINKS) 그대로다. 위험물·HS 카드의 합계도 같은 숫자 함수(summary-card-counts.ts)로 센다.
// (아래는 예전 설명: 모두 최근 7일(오늘 포함, 서울), 목록의 기간 버튼과 상관없다.)
// "최근 7일" 기준과 확인 시각은 "규제" 제목 오른쪽 한 줄에 한 번만(CheckLine, 2026-12-12 카드 줄 위에서 옮김): "최근 7일 기준 · 국내 12/8 12:45 확인 · 해외 12/8 15:33 확인".
// 네 카드는 폭·높이가 같다(grid auto-rows-fr). 태그 이름표("해당 품목"·"발행국")는 태그와 같은 줄 왼쪽, 넘친 태그는 이름표 오른쪽 칸 안에서 줄바꿈.
// - 규제 변경·법령 변경 = 날짜(detected_at)가 최근 7일인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이, 알림 꺼진 품목은 바뀐 규제에서 뺌, screen-data.ts loadSummary).
// - 새 해외 문서 = regulation_overseas_docs 에서 처음 본 날(first_seen_at)이 최근 7일인 켜진 줄 수 = 해외 규제 목록 [최근 7일] 전체 건수(overseas-screen.ts loadOverseasSummary).
// 카드 왼쪽(제목·설명·숫자)을 누르면: 규제 변경 → 변경 내역(구분 규제, 최근 7일), 법령 변경 → 변경 내역(구분 법령, 최근 7일), 새 해외 문서 → 해외 규제(최근 7일).
// 지금 그 화면(그 구분이 걸린 변경 내역, 해외 규제 탭)이면 카드 테두리를 남색으로.
// 오른쪽(좁은 화면은 아래)에 "해당 품목"·"나라" 태그: "19. 글리세린 · 2건", "미국 · 2건". 건수 많은 순, 한 줄에 들어가는 만큼만 넘으면 "+N"(그 자리에서 펼치고 "접기", one-line-tags.tsx).
//   품목 태그는 그 카드 구분 + 그 품목으로 거른 변경 내역(최근 7일), 나라 태그는 그 나라로 거른 해외 규제(최근 7일). "모든 품목" 태그는 누를 수 없다.
// 0건이면 숫자 "0 건"만(설명 글은 2026-12-08 뺐다). 위쪽 띠는 모든 카드 남색 계열(건수가 있으면 진하게). 0건이면 띠·숫자·"건"이 회색(2026-12-13, 배차 화면의 0곳 카드와 같은 색).
// 빨간색·흐린 회색 글씨를 쓰지 않는다. 휴대폰 폭에서는 카드가 세로로 쌓인다.

const TAG = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-body leading-snug font-normal text-brand-navy";
const TAG_LINK = `${TAG} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`;

type Card = {
  title: string;
  count: number | null; // null = 모름("–")
  href: string;
  active: boolean;
  tagLabel?: string; // "해당 품목" / "발행국"(문서를 낸 나라, 2026-12-03 "나라"에서 바꿈)
  tags?: ReactNode[];
  line?: string; // 태그가 없을 때 그 자리의 작은 글("30일 이내 N건")
};

/** 카드 이름·누르면 갈 곳(view.ts SCREEN_CARD_LINKS, 홈 화면 값 public.ts 와 같이 씀) */
const cardLink = (key: ScreenCardKey) => SCREEN_CARD_LINKS.find((c) => c.key === key)!;

/**
 * 카드 줄 위 오른쪽 한 줄(2026-12-08 B안, 카드 안 제목 줄 오른쪽에서 옮김): "최근 7일 기준 · 국내 12/8 14:16 확인 · 해외 … 확인"(오늘이어도 월/일).
 * 시각은 collection_runs 의 마지막 성공 실행(screen-data.ts loadLastSuccessAt). 오늘이 아니면 뒤에 "(2일 전)"(하늘색, 빨간색 아님).
 */
export type CardChecks = {
  domestic: string | null; // 국내 마지막 성공 확인(ISO)
  overseas: string | null; // 해외 마지막 성공 확인(ISO)
  /** 112단계: 마지막 성공 뒤 시작해 끝나지 않은 국내 확인의 시작 시각(ISO). 없으면 null */
  domesticCut?: string | null;
  /** 가장 최근 실행이 실패한 출처 이름(국내·해외, 2026-12-12). 건수 확인 가능 여부 판단용 */
  failed?: { domestic: string[]; overseas: string[] };
  today: string; // 서울 YYYY-MM-DD
};

function daysAgo(iso: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seoulDay(iso)}T00:00:00Z`)) / 86_400_000);
}

/** 카드 줄 위 한 줄 안의 "국내 2026-12-08 12:45"(앞에 "마지막 수집", 오늘이 아니면 뒤에 "(2일 전)". UI 통일 3단계) */
function CheckStamp({ label, at, today }: { label: string; at: string | null; today: string }) {
  if (!at) return <span className="whitespace-nowrap">{label} 기록 없음</span>;
  const ago = daysAgo(at, today);
  const time = shortDateTime(at); // "YYYY-MM-DD HH:mm"(서울)
  return (
    <span className="whitespace-nowrap tabular-nums">
      {label} {time}
      {ago > 0 && <span className="ml-1 font-semibold text-brand-sky">({ago}일 전)</span>}
    </span>
  );
}

/** 기준·마지막 수집 한 줄(2026-12-12: 카드 줄 위에서 "규제" 제목 오른쪽으로 옮김, page.tsx) */
export function CheckLine({ checks }: { checks: CardChecks }) {
  return (
    <p className="flex flex-wrap justify-end gap-x-1 text-right text-sub text-muted">
      <span className="whitespace-nowrap">최근 7일 기준 · 마지막 수집</span>
      <CheckStamp label="국내" at={checks.domestic} today={checks.today} />
      {checks.domesticCut && (
        // 112단계: 예약 실행이 시간 상한에 잘린 날(실행 기록 "진행 중"·"중단됨"). 빨간색 없이 진한 남색
        <span className="whitespace-nowrap font-semibold text-brand-navy">(국내 확인이 중간에 끊겼어요 · {shortDateTime(checks.domesticCut)} 시작)</span>
      )}
      <span aria-hidden="true">·</span>
      <CheckStamp label="해외" at={checks.overseas} today={checks.today} />
    </p>
  );
}

/** 같은 품목의 태그를 건수를 더해 하나로(위험물 + HS), 건수 많은 순 */
function mergeTags(tags: CardItemTag[]): CardItemTag[] {
  const out = new Map<number | null, CardItemTag>();
  for (const t of tags) out.set(t.no, { ...t, count: t.count + (out.get(t.no)?.count ?? 0) });
  return [...out.values()].sort((a, b) => b.count - a.count || (a.no ?? 0) - (b.no ?? 0));
}

export function SummaryCards({
  summary,
  overseas,
  view,
  checks,
  schedule,
}: {
  summary: Summary;
  overseas: OverseasSummary;
  view: ViewState;
  checks: CardChecks;
  schedule: Promise<ScheduleData | null>;
}) {
  const onChanges = view.tab === "changes" && !view.lawWatch;
  // 수집 실패로 건수를 모르면 null("–")
  const known = (side: "domestic" | "overseas", count: number) => {
    const at = checks[side];
    return cardHealth({ count, failed: checks.failed?.[side] ?? [], lastSuccessDay: at ? seoulDay(at) : null, today: checks.today }).known ? count : null;
  };
  const hazmat = screenCardCount("hazmat", summary, overseas.count);
  const hs = screenCardCount("hs", summary, overseas.count);
  const cards: Card[] = [
    {
      title: cardLink("domestic").title,
      count: known("domestic", screenCardCount("domestic", summary, overseas.count)),
      href: viewHref(view, cardLink("domestic").link),
      active: onChanges && view.kind == null,
      tagLabel: "해당 품목",
      tags: summary.domestic.items.map((t) => itemTag(t, null, "국내 변경", view)),
    },
    {
      title: CLASS_TITLE,
      count: known("domestic", hazmat + hs),
      href: viewHref(view, { ...cardLink("hazmat").link, kind: "class" }),
      active: onChanges && (view.kind === "class" || view.kind === "hazmat" || view.kind === "hs"),
      tagLabel: "해당 품목",
      tags: mergeTags([...summary.hazmat.items, ...summary.hs.items]).map((t) => itemTag(t, "class", CLASS_TITLE, view)),
      line: `위험물 지정 ${hazmat} · HS ${hs}`,
    },
    {
      title: cardLink("overseas").title,
      count: known("overseas", screenCardCount("overseas", summary, overseas.count)),
      href: viewHref(view, cardLink("overseas").link),
      active: view.tab === "overseas",
      tagLabel: "발행국",
      tags: overseas.countries.map((c) => (
        <Link
          key={c.code}
          href={viewHref(view, { tab: "overseas", countries: [c.code as OverseasCountry], docKind: null, overseasSort: "pub", period: 7, from: null, to: null, item: null, newOnly: true })}
          title={`${c.label}에서 최근 7일 동안 새로 찾은 문서 ${c.count}건 보기`}
          className={TAG_LINK}
        >
          {c.label} · {c.count}건
        </Link>
      )),
    },
  ];
  const upcoming = {
    title: "다가오는 일정",
    href: viewHref(view, { tab: "schedule", range: 7, month: null, day: null, item: null, q: "" }),
    active: view.tab === "schedule",
  };

  return (
    // 같은 줄의 카드는 높이가 같다(grid 기본 stretch), 폭도 같은 칸
    <div className="mb-3 grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <CardBox key={c.title} c={c} />
      ))}
      <Suspense fallback={<CardBox c={{ ...upcoming, count: null, line: "불러오는 중" }} />}>
        <UpcomingCard base={upcoming} schedule={schedule} />
      </Suspense>
    </div>
  );
}

const CLASS_TITLE = "위험물·HS 코드 변경";

async function UpcomingCard({ base, schedule }: { base: Pick<Card, "title" | "href" | "active">; schedule: Promise<ScheduleData | null> }) {
  const items = (await schedule)?.items;
  const within = (days: 7 | 30) => items?.filter((i) => inRange(i.days, days)).length ?? null;
  return <CardBox c={{ ...base, count: within(7), line: items ? `30일 이내 ${within(30)}건` : "불러오지 못했습니다" }} />;
}

function CardBox({ c }: { c: Card }) {
  // UI 통일 2단계: 강조 띠는 카드 위쪽 테두리 4px. 고른 카드·마우스를 올려도 띠 색은 그대로
  // 0건(수집은 됨): 배차 화면 0곳 카드와 같은 회색(quote/delivery plan-view.tsx TILE_TONE.gray). "–"(건수를 모름)는 옅은 남색 띠
  const zero = c.count === 0;
  const strip = zero ? "border-t-[#dde1ea] hover:border-t-[#dde1ea]" : c.count ? "border-t-brand-navy hover:border-t-brand-navy" : "border-t-brand-navy/15 hover:border-t-brand-navy/15";
  return (
    <div
      className={`rounded-card shadow-card border border-t-4 bg-white transition-colors hover:border-brand-navy ${
        c.active ? "border-brand-navy ring-2 ring-brand-sky-pale" : "border-line"
      } ${strip}`}
    >
      <div className="flex min-h-[85px] flex-col justify-center gap-1.5 px-4 py-[14px]">
        {/* 제목과 숫자를 한 줄에(2026-12-12, 카드 높이 낮추기) */}
        <Link href={c.href} aria-current={c.active ? "true" : undefined} className="flex items-baseline justify-between gap-1 rounded focus-visible:outline-2 focus-visible:outline-brand-sky">
          <span className="min-w-0 truncate text-card leading-tight font-bold tracking-[-0.04em] text-ink" title={c.title}>
            {c.title}
          </span>
          <span className={`shrink-0 text-num leading-none font-bold tracking-[-0.03em] tabular-nums ${zero ? "text-faint" : "text-ink"}`}>
            {c.count ?? "–"}
            <span className="ml-0.5 text-card font-bold tracking-normal">건</span>
          </span>
        </Link>
        {c.tags?.length ? (
          // 한 줄: 이름표 · 태그(넘치면 "+N")
          <div className="flex min-w-0 items-start gap-2">
            <p className="shrink-0 py-px text-body leading-snug font-normal whitespace-nowrap text-muted">{c.tagLabel}</p>
            <OneLineTags tags={c.tags} className={TAG} label={c.tagLabel ?? c.title} />
          </div>
        ) : (
          c.line && <p className="py-px text-sub leading-snug font-normal text-muted tabular-nums">{c.line}</p>
        )}
      </div>
    </div>
  );
}

/** 해당 품목 태그 하나: "19. 글리세린 · 2건". "모든 품목"은 누를 수 없고, 품목은 그 카드 구분 + 그 품목으로 거른 변경 내역(최근 7일). */
function itemTag(t: CardItemTag, kind: ListKind | null, title: string, view: ViewState) {
  const text = `${t.label} · ${t.count}건`;
  return t.no == null ? (
    <span key="all" className={TAG} title={`모든 품목에 걸리는 법령 ${t.count}건`}>
      {text}
    </span>
  ) : (
    <Link
      key={t.no}
      href={viewHref(view, { tab: "changes", kind, lawWatch: false, item: t.no, period: 7, from: null, to: null })}
      title={`${title} 중 ${t.label} ${t.count}건만 보기`}
      className={TAG_LINK}
    >
      {text}
    </Link>
  );
}
