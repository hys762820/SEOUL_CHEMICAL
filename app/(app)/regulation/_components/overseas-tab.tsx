import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { OverseasPage } from "../_lib/overseas-screen";
import { PageLink, pageNumbers } from "./changes-tab";
import { ItemMultiSelect } from "./item-multi-select";
import { PeriodRange } from "./period-range";
import { OVERSEAS_COUNTRIES, PERIOD_LABEL, shortDateTime, viewHref } from "./view";
import type { OverseasCountry, ViewState } from "./view";

// 해외 규제 탭: 해외 9곳 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서. 원문 제목 그대로 + 원문 링크(요약·번역 없음).
// 위: 나라 거르기(건수 함께), 품목 체크 목록(바뀐 내역과 같은 것), 기간(처음 본 날 기준, 기본 최근 30일).
// 표: 나라 | 문서(원문 제목 굵게, 아래 발행 기관·종류 작게) | 관련 품목 | 발행일 | 처음 본 날 | 원문 ↗. 처음 본 날이 최근 7일이면 "새 문서"(남색).
// 맨 아래: 사이트마다 정해진 출처·라이선스 문구. 자료는 _lib/overseas-screen.ts loadOverseasPage.

const QUICK_PERIODS = [7, 30] as const;

/** 표 칸(머리줄과 줄이 같이 쓴다). 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다. */
const COLS_MD = "md:grid-cols-[76px_minmax(0,2.4fr)_minmax(0,1.1fr)_104px_104px_56px]";
const GAP = "gap-x-3 px-1";

const tag = "inline-block rounded bg-brand-sky-pale px-1.5 py-px text-[12px] leading-snug font-semibold text-brand-navy";

export function OverseasTab({
  data,
  view,
  items,
  today,
}: {
  data: OverseasPage;
  view: ViewState;
  items: { no: number; nameKo: string }[];
  today: string;
}) {
  const { rows, total, page, pageCount, pageSize } = data;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const nameOf = new Map(items.map((it) => [it.no, it.nameKo]));
  return (
    <Panel>
      <div className="mx-auto max-w-[1280px]">
        {/* 제목 줄: 마지막 확인 */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <div className="font-semibold text-muted">해외 공식 사이트에서 찾은 품목 관련 문서</div>
          {data.lastCheckedAt && <span className="text-[12px] text-muted tabular-nums">마지막 확인 {shortDateTime(data.lastCheckedAt)}</span>}
        </div>

        {/* 나라 거르기 */}
        <nav className="mb-2 flex flex-wrap gap-1.5" aria-label="나라">
          <CountryLink view={view} country={null} label="전체" count={data.allCount} />
          {(Object.keys(OVERSEAS_COUNTRIES) as OverseasCountry[]).map((c) => (
            <CountryLink key={c} view={view} country={c} label={OVERSEAS_COUNTRIES[c]} count={data.countryCounts[c] ?? 0} />
          ))}
        </nav>

        {/* 품목 선택과 기간 */}
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 text-[12.5px]">
          <ItemMultiSelect key={view.itemList.join(",")} view={view} items={items} />
          {view.period === "all" && <span className="text-[11.5px] text-faint">전체 기간</span>}
          <div className="inline-flex rounded-md border border-line" role="group" aria-label="기간(처음 본 날)">
            {QUICK_PERIODS.map((p, i) => {
              const active = view.period === p;
              return (
                <Link
                  key={p}
                  href={viewHref(view, { period: active ? "all" : p, from: null, to: null })}
                  aria-current={active ? "true" : undefined}
                  title={active ? "한 번 더 누르면 전체 기간" : undefined}
                  className={`px-3 py-1 font-semibold ${i === 0 ? "rounded-l-md" : "border-l border-line"} ${
                    active ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-ink"
                  }`}
                >
                  {PERIOD_LABEL[String(p)]}
                </Link>
              );
            })}
            <PeriodRange key={`${view.from}~${view.to}`} view={view} />
          </div>
        </div>

        {/* 머리줄 */}
        <div
          className={`hidden rounded-md border-b border-line bg-canvas py-1.5 text-[11.5px] font-bold text-muted md:grid md:items-center ${GAP} ${COLS_MD}`}
        >
          <span>나라</span>
          <span>문서</span>
          <span>관련 품목</span>
          <span>발행일</span>
          <span>처음 본 날</span>
          <span>원문</span>
        </div>

        {rows.length === 0 ? (
          <p className="py-10 text-center text-[14px] text-muted">{emptyText(view)}</p>
        ) : (
          <ul>
            {rows.map((r, i) => (
              <li
                key={r.id}
                className={`grid grid-cols-1 gap-y-1 border-b border-line-soft py-2.5 text-[14px] md:items-start ${GAP} ${COLS_MD} ${
                  i % 2 === 1 ? "bg-canvas/50" : ""
                }`}
              >
                <div className="font-semibold text-ink">
                  <Small>나라</Small>
                  {r.countryKo}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-start gap-1.5">
                    <span className="font-bold break-words text-ink">{r.title}</span>
                    {r.isNew && (
                      <span className="shrink-0 rounded bg-brand-navy px-1.5 py-px text-[11px] font-bold text-white">새 문서</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[12px] break-words text-muted">
                    {[r.siteKo, r.issuer, r.docType].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Small>관련 품목</Small>
                  {r.itemNos.slice(0, 3).map((no) => (
                    <Link
                      key={no}
                      href={viewHref(view, { item: no })}
                      className={`${tag} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky ${
                        view.itemList.includes(no) ? "ring-1 ring-brand-navy" : ""
                      }`}
                    >
                      {no}. {nameOf.get(no) ?? ""}
                    </Link>
                  ))}
                  {r.itemNos.length > 3 && (
                    <span className="text-[12px] text-muted" title={r.itemNos.slice(3).map((n) => `${n}. ${nameOf.get(n) ?? ""}`).join(", ")}>
                      +{r.itemNos.length - 3}
                    </span>
                  )}
                </div>
                <div className="tabular-nums text-ink">
                  <Small>발행일</Small>
                  {r.publishedOn ?? "-"}
                </div>
                <div className="tabular-nums text-ink">
                  <Small>처음 본 날</Small>
                  {r.firstSeenAt ? dayOf(r.firstSeenAt) : "-"}
                </div>
                <div>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold whitespace-nowrap text-brand-sky hover:underline"
                    aria-label={`원문 열기: ${r.title}`}
                  >
                    원문 ↗
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* 페이지 나누기 */}
        {total > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 text-[12.5px]">
            <span className="text-muted tabular-nums">
              전체 {total}건 중 {first}~{last}
            </span>
            {pageCount > 1 && (
              <nav className="flex items-center gap-1" aria-label="페이지">
                <PageLink view={view} page={page - 1} disabled={page <= 1} label="이전" />
                {pageNumbers(page, pageCount).map((n, i) =>
                  n === null ? (
                    <span key={`gap${i}`} className="px-1 text-faint">
                      …
                    </span>
                  ) : (
                    <PageLink key={n} view={view} page={n} active={n === page} label={String(n)} />
                  ),
                )}
                <PageLink view={view} page={page + 1} disabled={page >= pageCount} label="다음" />
              </nav>
            )}
          </div>
        )}

        <SourceNotices auAccessedOn={data.auAccessedOn ?? today} />
      </div>
    </Panel>
  );
}

function CountryLink({ view, country, label, count }: { view: ViewState; country: OverseasCountry | null; label: string; count: number }) {
  const active = view.country === country;
  return (
    <Link
      href={viewHref(view, { country })}
      aria-current={active ? "true" : undefined}
      className={`rounded-md border px-2.5 py-1 text-[13px] font-semibold ${
        active ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-muted hover:text-ink"
      }`}
    >
      {label} <span className="tabular-nums">{count}</span>
    </Link>
  );
}

/** 좁은 화면에서만 칸 이름을 앞에 작게 */
function Small({ children }: { children: ReactNode }) {
  return <span className="mr-1.5 text-[11.5px] font-normal text-muted md:hidden">{children}</span>;
}

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
const dayOf = (iso: string) => SEOUL_DAY.format(new Date(iso));

function emptyText(view: ViewState): string {
  const span =
    view.period === "all"
      ? "지금까지"
      : view.period === "range"
        ? `${view.from ?? "처음"} ~ ${view.to ?? "오늘"} 동안`
        : `최근 ${view.period}일 동안`;
  return `${span} 새로 찾은 해외 문서가 없습니다.`;
}

const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** 호주 표기의 날짜("[full date of download]"): 2026-12-02 → 2 December 2026 */
function fullDate(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${EN_MONTHS[m - 1]} ${y}`;
}

const linkCls = "text-brand-sky hover:underline";

/** 사이트마다 정해진 출처·라이선스 문구(regulation.md "해외 규제" 표와 같다). */
function SourceNotices({ auAccessedOn }: { auAccessedOn: string }) {
  return (
    <section className="mt-5 space-y-1 border-t border-line-soft pt-3 text-[11.5px] leading-relaxed text-muted" aria-label="출처와 라이선스">
      <p className="font-semibold text-ink">각 나라 공식 사이트의 공개 자료를 찾아 연결한 것이며, 참고용입니다.</p>
      <p>중국: 출처 중국 국무원(www.gov.cn), 중국 응급관리부(www.mem.gov.cn)</p>
      <p>베트남: 출처 베트남 정부 법령문서(vanban.chinhphu.vn)</p>
      <p>일본: 출처 e-Gov 법령검색(laws.e-gov.go.jp)</p>
      <p>
        호주: Sourced from the Federal Register of Legislation at {fullDate(auAccessedOn)}. For the latest information on Australian Government
        law please go to{" "}
        <a href="https://www.legislation.gov.au" target="_blank" rel="noopener noreferrer" className={linkCls}>
          https://www.legislation.gov.au
        </a>
        . 라이선스:{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className={linkCls}>
          CC BY 4.0
        </a>
      </p>
      <p>미국: 출처 미국 연방관보(www.federalregister.gov)</p>
      <p>
        영국: 영국 공공정보 라이선스(
        <a
          href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
          target="_blank"
          rel="noopener noreferrer"
          className={linkCls}
        >
          Open Government Licence
        </a>
        )에 따른 공공부문 정보를 포함함
      </p>
      <p>
        오스트리아: 출처: 오스트리아 연방법령정보시스템. 라이선스:{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener noreferrer" className={linkCls}>
          CC BY 4.0
        </a>
      </p>
      <p>스웨덴: 출처: 스웨덴 의회</p>
    </section>
  );
}
