"use client";

// 관련 법령 탭 "덤핑방지관세 부과 규칙" 묶음 한 줄(2026-12-04, 28단계). 다른 법령 묶음(law-group-row.tsx)과 같은 칸 모양.
//   2026-12-05 왼쪽 표 + 오른쪽 상세: 왼쪽 줄은 laws-tab.tsx, 여기는 오른쪽 상세(AntidumpingDetail).
//   상세: 우리 품목에 걸린 규칙(물품 이름 원문 · 원문 ↗ / 공급국 · 관세율 · 부과 기간, 걸린 품목과 까닭) → 입법예고·행정예고 → "그 밖 N건(우리 품목 아님)"
//   → "무역위원회 공고"(관보에 실린 우리 품목 공고, 37단계) → "무역위원회 조사 진행 현황 ↗"(바깥 링크만, 35단계).
// 원문 값 그대로: 물품 이름(예: "고체 수산화나트륨(…)"이라 액체가 아님이 보인다), 공급국, 관세율(못 읽으면 "원문 확인").
// 부과 기간: 원문 끝 날짜 → D-N / "…부터 N년간" → 시행일 + N년(계산)과 원문 문장 / 없으면 "원문 확인"(D-N 없음). 색은 "시행 예정" 계열, 빨강 없음.

import type { LawItems } from "../_lib/change-words";
import { adDaysLeft, adPeriod, adRateText, AD_GROUP_NAME, KTC_INVEST_LABEL, KTC_INVEST_URL } from "../_lib/antidumping-view";
import type { AdPeriod, AdRuleView } from "../_lib/antidumping-view";
import type { AntidumpingView } from "../_lib/antidumping-screen";
import type { NoticeView } from "../_lib/notice-view";
import { AppliesBadge } from "./applies-badge";
import { RelatedList } from "./change-item";
import { Meta, SourceLink } from "./list-parts";
import { DateBoxes, DetailSection, DetailTags, DetailTitle } from "./master-detail";
import { NoticeList, NoticeOpenLine } from "./notice-parts";
import { dotDate } from "./view";
import type { ViewState } from "./view";

const PILL = "inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";

export function AdPeriodBadge({ p, today }: { p: AdPeriod; today: string }) {
  const left = adDaysLeft(p, today);
  if (left == null) return null;
  if (left < 0) return <span className={`${PILL} bg-canvas text-ink ring-1 ring-line`}>끝남</span>;
  return <span className={`${PILL} border border-brand-sky text-brand-sky`}>부과 중 · D-{left}</span>;
}

/** 부과 기간 글자: "2026.11.06 ~ 2027.03.05" / "2023.04.28 ~ 2028.04.28(5년 계산)" / "원문 확인" */
export function adPeriodText(p: AdPeriod): string {
  if (p.kind === "dated") return `${p.start ? dotDate(p.start) : ""} ~ ${dotDate(p.end)}`.trim();
  if (p.kind === "years") return `${dotDate(p.start)} ~ ${dotDate(p.end)}(${p.years}년 계산)`;
  return "원문 확인";
}

function RuleItem({ r, today, items }: { r: AdRuleView; today: string; items: Map<number, string> }) {
  const p = adPeriod(r);
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 text-ink">
          <b className="mr-1.5">{r.kind === "고시" ? "잠정 고시" : "규칙"}</b>
          <span className="font-semibold">{r.goods || "원문 확인"}</span>
          <SourceLink href={r.url} label={r.kind === "고시" ? "고시 원문" : "규칙 원문"} />
        </p>
        <AdPeriodBadge p={p} today={today} />
      </div>
      <Meta parts={[`공급국 ${r.countries || "원문 확인"}`, `관세율 ${adRateText(r.rateValues)}`, `부과 기간 ${adPeriodText(p)}`, `공포 ${dotDate(r.promulgatedOn)}`]} />
      {p.kind === "years" && <p className="mt-0.5 text-[12.5px] text-ink">원문: “{p.sentence}”</p>}
      {/* 공급국·공급자·관세율(고시 첨부 원문 그대로, 2026-12-04 31단계) */}
      {r.rateRows.length > 0 && (
        <table className="mt-1.5 w-full border-collapse text-left text-[12.5px] text-ink">
          <caption className="sr-only">공급국·공급자별 관세율</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-1 pr-2 font-semibold">공급국</th>
              <th scope="col" className="py-1 pr-2 font-semibold">공급자</th>
              <th scope="col" className="py-1 text-right font-semibold whitespace-nowrap">관세율(%)</th>
            </tr>
          </thead>
          <tbody>
            {r.rateRows.map((x, i) => (
              <tr key={i} className="border-b border-line-soft align-top">
                <td className="py-1 pr-2 whitespace-nowrap">{x.country}</td>
                <td className="py-1 pr-2 break-words">{x.supplier}</td>
                <td className="py-1 text-right tabular-nums">{x.rate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-0.5 text-[12.5px] text-ink">
        {r.name}
      </p>
      <ul className="mt-1 space-y-0.5 text-[12.5px]">
        {r.matched.map((m) => (
          <li key={m.no}>
            <span className="font-semibold text-brand-navy">
              {m.no}. {items.get(m.no) ?? ""}
            </span>
            <span className="text-ink">
              {" "}
              · {m.level}
              {m.hs.length > 0 && ` · HS ${m.hs.map((h) => `${h.slice(0, 4)}.${h.slice(4, 6)}`).join(", ")}`}
              {m.names.length > 0 && ` · 이름 ${m.names.join(", ")}`}
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

/**
 * 관련 법령 탭 "덤핑방지관세 부과 규칙" 묶음의 오른쪽 상세(2026-12-05, 예전 AntidumpingRow 펼친 곳 그대로 + 제목·날짜·적용 여부·관련 품목을 위로).
 */
export function AntidumpingDetail({
  ad,
  notices,
  related,
  today,
  view,
}: {
  ad: AntidumpingView;
  notices: NoticeView[];
  related: LawItems | null;
  today: string;
  view: ViewState;
}) {
  const leadItems = related?.items ?? [];
  const items = new Map(leadItems.map((i) => [i.no, i.nameKo]));
  const laws = ad.rules.filter((r) => r.kind === "부령").length;
  const nearest = ad.hits
    .map((r) => adPeriod(r))
    .filter((p) => (adDaysLeft(p, today) ?? -1) >= 0)
    .sort((a, b) => (adDaysLeft(a, today) ?? 0) - (adDaysLeft(b, today) ?? 0))[0];
  return (
    <article className="space-y-3 text-[13.5px] text-ink">
      <div>
        <DetailTags
          kind="법령"
          detail={[`규칙 ${laws}`, `잠정 고시 ${ad.rules.length - laws}`, ...ad.hits.filter((r) => r.rateValues.length).map((r) => `관세율 ${adRateText(r.rateValues)}`)].join(" · ")}
          badges={
            <>
              {nearest && <AdPeriodBadge p={nearest} today={today} />}
              <NoticeOpenLine notices={notices} today={today} />
            </>
          }
        />
        <DetailTitle
          title={AD_GROUP_NAME}
          note={<p className="mt-1 text-[12.5px] text-muted">감시 까닭: 우리 품목에 덤핑방지관세(반덤핑)가 붙는지. 규칙(재정경제부령)과 잠정 고시를 매일 확인합니다.</p>}
        />
        <DateBoxes boxes={[{ label: "최근 공포", value: dotDate(ad.latestPromulgatedOn) }]} />
      </div>
      <DetailSection title="적용 여부">
        <p>
          <AppliesBadge applies="확인 필요" />
          <span className="ml-1.5 text-ink">규칙에 적힌 공급국에서 그 물품을 수입할 때 붙습니다. 수입하는 곳을 확인하세요.</span>
        </p>
      </DetailSection>
      <DetailSection title="관련 품목">
        <RelatedList related={leadItems.length ? { all: false, reason: "", items: leadItems } : null} view={view} />
      </DetailSection>
      <div>
        <p className="font-bold text-brand-navy">우리 품목에 걸린 규칙{ad.hits.length ? ` ${ad.hits.length}` : ""}</p>
        {ad.hits.length === 0 ? (
          <p className="text-ink">걸린 규칙 없음</p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {ad.hits.map((r) => (
              <RuleItem key={r.id} r={r} today={today} items={items} />
            ))}
          </ul>
        )}
      </div>
      <NoticeList notices={notices} today={today} />
      <p className="text-[12.5px] text-ink">
        그 밖 {ad.others}건(우리 품목 아님){ad.endedHits > 0 ? ` · 부과 기간이 끝난 걸림 ${ad.endedHits}건` : ""}
      </p>
      {/* 무역위원회 공고(2026-12-05, 37단계): 관보에 실린 우리 품목 무역위원회·덤핑 공고. 발행일 · 제목 원문 · 관보 ↗ */}
      {ad.gazette.length > 0 && (
        <div>
          <p className="font-bold text-brand-navy">무역위원회 공고</p>
          <ul className="mt-1 divide-y divide-line">
            {ad.gazette.map((g) => (
              <li key={g.id} className="flex flex-col gap-0.5 py-1.5 md:flex-row md:items-baseline md:gap-3">
                <span className="shrink-0 text-[12.5px] whitespace-nowrap text-ink tabular-nums">{dotDate(g.publishedOn)}</span>
                <span className="min-w-0 break-words text-ink">
                  {g.title}
                  <a href={g.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-[12.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline">
                    관보 ↗<span className="sr-only"> (새 창에서 열림)</span>
                  </a>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* 조사 단계(개시·판정)는 무역위원회 화면에서 직접 본다(바깥 링크만, 35단계) */}
      <p className="text-[12.5px]">
        <a href={KTC_INVEST_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-sky hover:underline">
          {KTC_INVEST_LABEL} ↗<span className="sr-only"> (새 창에서 열림)</span>
        </a>
      </p>
    </article>
  );
}
