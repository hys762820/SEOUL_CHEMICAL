import Link from "next/link";
import type { ReactNode } from "react";
import type { OverseasSummary } from "../_lib/overseas-screen";
import type { CardItemTag, Summary } from "../_lib/screen-data";
import { InfoTip } from "./info-tip";
import { MoreToggle } from "./more-toggle";
import { SCREEN_CARD_LINKS, seoulDay, shortDateTime, viewHref } from "./view";
import type { ListKind, OverseasCountry, ViewState } from "./view";

// 요약 카드 3개(2026-12-07, 51단계 뒤 고침): 국내 변경(규제 + 법령) / 품목 분류 변경(위험물·유해화학물질 지정 + HS 코드) / 새 해외 문서.
// 품목 분류 변경은 국내 변경 안의 일부라 두 카드에 같이 세어진다(카드 아래 "세는 기준 (i)"). 숫자 아래 작게 "지정 N · HS N",
// 시행일이 오늘 이후인 지정 줄이 있으면 "시행 예정 N"(누르면 지정 줄 전체 기간).
// 홈 화면 값(public.ts)은 예전 카드 3개(규제 변경·법령 변경·새 해외 문서) 그대로다.
// (아래는 예전 설명: 모두 최근 7일(오늘 포함, 서울), 목록의 기간 버튼과 상관없다.)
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

type CardKey = "domestic" | "class" | "overseas";

type Card = {
  key: CardKey;
  title: string;
  count: number;
  emptyText: string; // 0건일 때 숫자 아래
  href: string;
  active: boolean;
  tagLabel: string; // "해당 품목" / "발행국"(문서를 낸 나라, 2026-12-03 "나라"에서 바꿈)
  tags: ReactNode[];
  info?: string; // 제목 옆 (i) 설명
  extra?: ReactNode; // 숫자 아래 작은 줄(지정 카드 "시행 예정 N")
};

/** 카드 이름·누르면 갈 곳(view.ts SUMMARY_CARD_LINKS, 홈 화면 값 public.ts 와 같이 씀) */
const cardLink = (key: CardKey) => SCREEN_CARD_LINKS.find((c) => c.key === key)!;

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
    domestic: <CheckStamp label="국내" at={checks.domestic} today={checks.today} />,
    class: <CheckStamp label="국내" at={checks.domestic} today={checks.today} />,
    overseas: <CheckStamp label="해외" at={checks.overseas} today={checks.today} />,
  };
  const onChanges = view.tab === "changes" && !view.lawWatch;
  const cards: Card[] = [
    {
      key: "domestic",
      title: cardLink("domestic").title,
      count: summary.domestic.count,
      emptyText: "변경 사항이 없습니다",
      href: viewHref(view, cardLink("domestic").link),
      active: onChanges && view.kind == null,
      tagLabel: "해당 품목",
      tags: summary.domestic.items.map((t) => itemTag(t, null, "국내 변경", view)),
      info: "규제(세관장확인 수입 요건·화학물질 정보·MSDS·위험물)와 법령(개정·관보 공고·국회 법률안·지정 고시) 변경 전체입니다. 옆의 위험물·유해화학물질 지정, HS 코드 변경 줄도 여기에 같이 세어집니다.",
    },
    {
      key: "class",
      title: cardLink("class").title,
      count: summary.hazmat.count + summary.hs.count,
      emptyText: "지정·해제와 HS 번호 변경이 없습니다",
      href: viewHref(view, cardLink("class").link),
      active: onChanges && (view.kind === "class" || view.kind === "hazmat" || view.kind === "hs"),
      tagLabel: "해당 품목",
      tags: mergeTags([...summary.hazmat.items, ...summary.hs.items]).map((t) => itemTag(t, "class", "품목 분류 변경", view)),
      info: "위험물·유해화학물질 지정: 국내 위험물(위험물안전관리법)·해상 운송 위험물(IMDG) 여부가 바뀐 줄, 국내 위험물 종류(품명)·해상 IMDG 등급·용기등급이 바뀐 줄과, 인체급성·만성·생태유해성물질, 제한·금지물질, 사고대비물질 지정 고시에서 우리 품목이 지정·해제된 줄. HS 코드: 「관세ㆍ통계통합품목분류표」 고시(HS 10자리 번호·품명)가 바뀐 줄과, 우리 품목 HS 코드가 HS부호 파일에서 없어지거나 나뉜 줄. 두 가지를 더한 수이고, 국내 변경에도 같이 세어집니다. 새 HS부호 파일이 올라온 것은 화면 위 안내로 알려 드립니다.",
      extra: (
        <>
          <span className="text-[12.5px] font-semibold text-ink tabular-nums">
            지정 {summary.hazmat.count} · HS {summary.hs.count}
          </span>
          {summary.hazmat.upcoming > 0 && (
            <Link
              href={viewHref(view, { tab: "changes", kind: "hazmat", lawWatch: false, period: "all", from: null, to: null, item: null, soon: true })}
              className="text-[12.5px] font-semibold text-brand-sky hover:underline"
              title="시행일이 오늘 이후인 지정·해제(감지한 날과 상관없이) 보기"
            >
              시행 예정 {summary.hazmat.upcoming}건
            </Link>
          )}
        </>
      ),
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
              {/* (i) 는 링크 밖(누르면 설명만). 지정 카드는 시행 예정 줄 */}
              {(c.info || c.extra) && (
                <div className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {c.extra}
                  {c.info && (
                    <span className="inline-flex items-center text-[12px] text-muted">
                      세는 기준
                      <InfoTip label={`${c.title} 세는 기준`} text={c.info} />
                    </span>
                  )}
                </div>
              )}
              {/* 입법·행정예고 단계만 실패했거나 기록이 없을 때만(국내 확인과 같은 작업이라 보통은 쓰지 않음) */}
              {c.key === "domestic" && checks.noticesMissing && <p className="text-[12px] text-muted">입법·행정예고는 아직 받지 못했습니다</p>}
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

/** 같은 품목 태그를 하나로(건수 더함), 건수 많은 순 → 번호 순 */
function mergeTags(tags: CardItemTag[]): CardItemTag[] {
  const m = new Map<string, CardItemTag>();
  for (const t of tags) {
    const k = String(t.no);
    const x = m.get(k) ?? { ...t, count: 0 };
    x.count += t.count;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || (a.no ?? 0) - (b.no ?? 0));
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
