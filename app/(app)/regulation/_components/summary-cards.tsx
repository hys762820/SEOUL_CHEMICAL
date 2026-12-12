import Link from "next/link";
import type { ReactNode } from "react";
import type { OverseasSummary } from "../_lib/overseas-screen";
import type { CardItemTag, Summary } from "../_lib/screen-data";
import { CARD_BASIS, CARD_BASIS_NOTE, cardHealth, overseasBasis } from "../_lib/card-health";
import { InfoTip } from "./info-tip";
import { OneLineTags } from "./one-line-tags";
import { screenCardCount, type ScreenCardKey } from "../_lib/summary-card-counts";
import { SCREEN_CARD_LINKS, seoulDay, shortDateTime, viewHref } from "./view";
import type { ListKind, OverseasCountry, ViewState } from "./view";

// 요약 카드 4개(2026-12-08, 카드 3개의 "품목 분류 변경"을 둘로 나눔): 국내 변경(규제 + 법령) / 위험물·유해화학물질 지정 / HS 코드 변경 / 새 해외 문서.
// 지정·HS 카드는 국내 변경 안의 일부라 국내 변경 카드에도 같이 세어진다. 지정 카드는 시행일이 오늘 이후인 지정 줄이 있으면 숫자 아래
// "시행 예정 N건"(누르면 지정 줄 전체 기간). 넓은 화면(1280px~) 한 줄 4개 같은 폭, 그보다 좁으면 2개씩, 휴대폰은 1개씩.
// 109단계(2026-12-11): 홈 화면 값(public.ts)도 같은 카드 4개·같은 숫자 함수(summary-card-counts.ts screenCardCount)·같은 이름·주소(view.ts SCREEN_CARD_LINKS).
// (아래는 예전 설명: 모두 최근 7일(오늘 포함, 서울), 목록의 기간 버튼과 상관없다.)
// "최근 7일" 기준과 확인 시각은 "규제" 제목 오른쪽 한 줄에 한 번만(CheckLine, 2026-12-12 카드 줄 위에서 옮김): "최근 7일 기준 · 국내 12/8 12:45 확인 · 해외 12/8 15:33 확인".
// 네 카드는 폭·높이가 같다(grid auto-rows-fr). 태그 이름표("해당 품목"·"발행국")는 태그와 같은 줄 왼쪽, 넘친 태그는 이름표 오른쪽 칸 안에서 줄바꿈.
// - 규제 변경·법령 변경 = 날짜(detected_at)가 최근 7일인 줄 수(확인 여부·불러온 개정 이력 여부와 상관없이, 알림 꺼진 품목은 바뀐 규제에서 뺌, screen-data.ts loadSummary).
// - 새 해외 문서 = regulation_overseas_docs 에서 처음 본 날(first_seen_at)이 최근 7일인 켜진 줄 수 = 해외 규제 목록 [최근 7일] 전체 건수(overseas-screen.ts loadOverseasSummary).
// 카드 왼쪽(제목·설명·숫자)을 누르면: 규제 변경 → 변경 내역(구분 규제, 최근 7일), 법령 변경 → 변경 내역(구분 법령, 최근 7일), 새 해외 문서 → 해외 규제(최근 7일).
// 지금 그 화면(그 구분이 걸린 변경 내역, 해외 규제 탭)이면 카드 테두리를 남색으로.
// 오른쪽(좁은 화면은 아래)에 "해당 품목"·"나라" 태그: "19. 글리세린 · 2건", "미국 · 2건". 건수 많은 순, 한 줄에 들어가는 만큼만 넘으면 "+N"(그 자리에서 펼치고 "접기", one-line-tags.tsx).
//   품목 태그는 그 카드 구분 + 그 품목으로 거른 변경 내역(최근 7일), 나라 태그는 그 나라로 거른 해외 규제(최근 7일). "모든 품목" 태그는 누를 수 없다.
// 0건이면 숫자 "0 건"만(설명 글은 2026-12-08 뺐다). 위쪽 띠는 모든 카드 남색 계열(건수가 있으면 진하게, 0건이면 옅게).
// 빨간색·흐린 회색 글씨를 쓰지 않는다. 휴대폰 폭에서는 카드가 세로로 쌓인다.

const TAG = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-body leading-snug font-semibold text-brand-navy";
const TAG_LINK = `${TAG} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`;

type CardKey = ScreenCardKey;

type Card = {
  key: CardKey;
  title: string;
  count: number;
  href: string;
  active: boolean;
  tagLabel: string; // "해당 품목" / "발행국"(문서를 낸 나라, 2026-12-03 "나라"에서 바꿈)
  tags: ReactNode[];
  extra?: ReactNode; // 숫자 아래 작은 줄(지정 카드 "시행 예정 N")
};

/** 카드 이름·누르면 갈 곳(view.ts SCREEN_CARD_LINKS, 홈 화면 값 public.ts 와 같이 씀) */
const cardLink = (key: CardKey) => SCREEN_CARD_LINKS.find((c) => c.key === key)!;

/**
 * 카드 줄 위 오른쪽 한 줄(2026-12-08 B안, 카드 안 제목 줄 오른쪽에서 옮김): "최근 7일 기준 · 국내 12/8 14:16 확인 · 해외 … 확인"(오늘이어도 월/일).
 * 시각은 collection_runs 의 마지막 성공 실행(screen-data.ts loadLastSuccessAt). 오늘이 아니면 뒤에 "(2일 전)"(하늘색, 빨간색 아님).
 */
export type CardChecks = {
  domestic: string | null; // 국내 마지막 성공 확인(ISO)
  overseas: string | null; // 해외 마지막 성공 확인(ISO)
  /** 112단계: 마지막 성공 뒤 시작해 끝나지 않은 국내 확인의 시작 시각(ISO). 없으면 null */
  domesticCut?: string | null;
  /** 가장 최근 실행이 실패한 출처 이름(국내·해외, 2026-12-12). 카드에 "수집 실패 N곳" */
  failed?: { domestic: string[]; overseas: string[] };
  noticesMissing: boolean; // 입법·행정예고 단계만 실패했거나 기록이 없음 → 법령 변경 카드 아래 한 줄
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

export function SummaryCards({ summary, overseas, view, checks }: { summary: Summary; overseas: OverseasSummary; view: ViewState; checks: CardChecks }) {
  const onChanges = view.tab === "changes" && !view.lawWatch;
  const cards: Card[] = [
    {
      key: "domestic",
      title: cardLink("domestic").title,
      count: screenCardCount("domestic", summary, overseas.count),
      href: viewHref(view, cardLink("domestic").link),
      active: onChanges && view.kind == null,
      tagLabel: "해당 품목",
      tags: summary.domestic.items.map((t) => itemTag(t, null, "국내 변경", view)),
    },
    {
      key: "hazmat",
      title: cardLink("hazmat").title,
      count: screenCardCount("hazmat", summary, overseas.count),
      href: viewHref(view, cardLink("hazmat").link),
      active: onChanges && view.kind === "hazmat",
      tagLabel: "해당 품목",
      tags: summary.hazmat.items.map((t) => itemTag(t, "hazmat", "위험물·유해화학물질 지정", view)),
      extra:
        summary.hazmat.upcoming > 0 ? (
          <Link
            href={viewHref(view, { tab: "changes", kind: "hazmat", lawWatch: false, period: "all", from: null, to: null, item: null, soon: true })}
            className="text-body font-semibold text-brand-sky hover:underline"
            title="시행일이 오늘 이후인 지정·해제(감지한 날과 상관없이) 보기"
          >
            시행 예정 {summary.hazmat.upcoming}건
          </Link>
        ) : undefined,
    },
    {
      key: "hs",
      title: cardLink("hs").title,
      count: screenCardCount("hs", summary, overseas.count),
      href: viewHref(view, cardLink("hs").link),
      active: onChanges && view.kind === "hs",
      tagLabel: "해당 품목",
      tags: summary.hs.items.map((t) => itemTag(t, "hs", "HS 코드 변경", view)),
    },
    {
      key: "overseas",
      title: cardLink("overseas").title,
      count: screenCardCount("overseas", summary, overseas.count),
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

  return (
    <div className="mb-3">
      {/* 같은 줄의 카드는 높이가 같다(grid 기본 stretch), 폭도 같은 칸 */}
      <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => {
        const side = c.key === "overseas" ? "overseas" : "domestic";
        const at = checks[side];
        const health = cardHealth({ count: c.count, failed: checks.failed?.[side] ?? [], lastSuccessDay: at ? seoulDay(at) : null, today: checks.today });
        // UI 통일 2단계: 강조 띠는 카드 위쪽 테두리 4px(예전 안쪽 6px 막대). 고른 카드·마우스를 올려도 띠 색은 그대로
        const strip = c.count > 0 ? "border-t-brand-navy hover:border-t-brand-navy" : "border-t-brand-navy/15 hover:border-t-brand-navy/15";
        return (
          <div
            key={c.key}
            className={`rounded-card shadow-card border border-t-4 bg-white transition-colors hover:border-brand-navy ${
              c.active ? "border-brand-navy ring-2 ring-brand-sky-pale" : "border-line"
            } ${strip}`}
          >
            <div className="flex flex-col gap-1 px-3 pt-2 pb-2">
              {/* 제목과 숫자를 한 줄에(2026-12-12, 카드 높이 낮추기) */}
              <Link
                href={c.href}
                aria-current={c.active ? "true" : undefined}
                className="flex items-baseline justify-between gap-1 rounded focus-visible:outline-2 focus-visible:outline-brand-sky"
              >
                <span className="min-w-0 truncate text-card leading-tight font-bold tracking-[-0.04em] text-ink" title={c.title}>
                  {c.title}
                </span>
                <span className="shrink-0 text-num leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">
                  {health.known ? c.count : "–"}
                  <span className="ml-0.5 text-card font-bold tracking-normal">건</span>
                </span>
              </Link>
              {/* 무엇을 센 숫자인지(2026-12-12). 수집이 실패했으면 0건이 "없음"이 아닐 수 있다고 알린다 */}
              <p className="flex items-center text-sub leading-snug text-muted">
                {c.key === "overseas" ? overseasBasis(c.count, overseas.referenceCount) : CARD_BASIS[c.key]}
                <InfoTip label={c.title} text={CARD_BASIS_NOTE[c.key]} />
              </p>
              {health.warning && (
                <p className="text-sub leading-snug font-semibold text-brand-navy" title={health.detail || undefined}>
                  {health.warning}
                </p>
              )}
              {/* 입법·행정예고 단계만 실패했거나 기록이 없을 때만(국내 확인과 같은 작업이라 보통은 쓰지 않음) */}
              {c.key === "domestic" && checks.noticesMissing && <p className="text-sub text-muted">입법센터 수집이 불완전해 의견 마감일이 빠질 수 있습니다</p>}
              {(c.tags.length > 0 || c.extra) && (
                // 한 줄: "시행 예정 N건"(지정 카드) · 이름표 · 태그(넘치면 "+N")
                <div className="flex min-w-0 items-start gap-2">
                  {c.extra && <div className="shrink-0 whitespace-nowrap">{c.extra}</div>}
                  {c.tags.length > 0 && (
                    <>
                      <p className="shrink-0 py-px text-body leading-snug font-bold whitespace-nowrap text-ink">{c.tagLabel}</p>
                      <OneLineTags tags={c.tags} className={TAG} label={c.tagLabel} />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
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
