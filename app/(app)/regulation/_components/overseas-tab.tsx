import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { OverseasPage } from "../_lib/overseas-screen";
import { PageLink, pageNumbers } from "./changes-tab";
import { RelatedTags } from "./change-item";
import { EffectiveMultiInfo } from "./effective-multi-info";
import { HeaderMenu, type MenuOption } from "./header-menu";
import { ItemMultiSelect } from "./item-multi-select";
import { PeriodRange } from "./period-range";
import { OVERSEAS_COUNTRIES, PERIOD_LABEL, shortDateTime, viewHref } from "./view";
import type { OverseasCountry, ViewState } from "./view";

// 해외 규제 탭: 해외 9곳 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서. 원문 제목 그대로 + 원문 링크(요약·번역 없음).
// 위: 나라 거르기(건수 함께), 품목 체크 목록(바뀐 내역과 같은 것), 기간(처음 본 날 기준, 기본 최근 30일).
// 표: 나라 | 문서(원문 제목 굵게 = 원문 링크(새 탭, 끝에 작은 ↗, 마우스를 올리면 밑줄), 아래 발행 기관·종류 작게) | 관련 품목(RelatedTags: 3개 + "+N" 그 자리 펼치기·접기) | 시행일 | 공포일.
// 값이 없으면 "-". 시행일이 여러 개(effective_on_multi)면 날짜 옆 작은 "외" + (i)(effective-multi-info.tsx, 안내 문장과 읽은 원문 문장).
// 스웨덴은 공포일 "-", 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD". 시행일이 오늘 뒤면 아래에 관련 법령 탭과 같은 모양: 30일 안 "곧 시행 · D-N"(채운 남색), 그 뒤 "시행 예정 · D-N"(하늘색 테두리).
// 처음 본 날 칸은 없다(기간 거르기는 그대로 처음 본 날 기준). 처음 본 날이 최근 7일이면 제목 옆 "새 문서"(남색). 한 페이지 10줄.
// 문서 칸: 첫 줄 한국어 번역 제목(굵게, 원문 링크) + 작은 "자동 번역", 둘째 줄 원문 제목(보통 굵기). 번역이 없으면 원문 제목만 굵게(표시 없음).
//   번역은 저장된 값(title_ko)만 읽는다. 화면을 열 때 API 를 부르지 않는다(overseas-translate.ts).
// 머리줄(진한 글씨)을 누르면 거르기·정렬(바뀐 내역 탭과 같은 header-menu.tsx ▾): 나라 ▾(여러 개, 위쪽 나라 버튼과 같은 ?country=),
// 문서 ▾(문서 종류 ?dtype=한국어 이름, "성령 (MinisterialOrdinance)" 모양, overseas-doc-kinds.ts), 관련 품목 ▾(여러 개, 위쪽 품목 선택과 같은 ?item=), 시행일 ▾·공포일 ▾(정렬 ?sort=, 기본 공포일 최신).
// 조건은 주소에 남고, 탭 버튼으로 들어오면 기본값(tabs.tsx). 걸러서 0건이면 "조건에 맞는 문서가 없습니다" + [조건 지우기].
// 맨 아래: 사이트마다 정해진 출처·라이선스 문구. 자료는 _lib/overseas-screen.ts loadOverseasPage.

const QUICK_PERIODS = [7, 30] as const;

/** 표 칸(머리줄과 줄이 같이 쓴다). 좁은 화면(md 아래)에서는 줄이 세로로 쌓이고 머리줄은 숨긴다. */
// 원문 칸은 없다(문서 제목이 원문 링크). 그만큼 문서 칸을 넓혔다.
const COLS_MD = "md:grid-cols-[76px_minmax(0,2.8fr)_minmax(0,1.1fr)_120px_120px]";
const GAP = "gap-x-3 px-1";

/** 원문 제목의 언어(화면 읽기 프로그램용 lang) */
const COUNTRY_LANG: Record<string, string> = { CN: "zh", VN: "vi", JP: "ja", AU: "en", US: "en", GB: "en", AT: "de", SE: "sv" };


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
          <div>
            <div className="font-semibold text-ink">2026년 1월 1일 이후 우리 품목과 관련된 해외 문서입니다.</div>
            <p className="mt-0.5 text-[12px] text-ink">시행일은 그 나라 사이트나 문서 본문에 적힌 날짜이고, 찾지 못하면 -로 표시합니다.</p>
            <p className="mt-0.5 text-[12px] text-ink">제목 번역은 AI 자동 번역이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요.</p>
          </div>
          {data.lastCheckedAt && <span className="text-[12px] text-ink tabular-nums">마지막 확인 {shortDateTime(data.lastCheckedAt)}</span>}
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
          {view.period === "all" && <span className="text-[11.5px] text-ink">전체 기간</span>}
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
                    active ? "bg-brand-navy text-white" : "bg-white text-ink"
                  }`}
                >
                  {PERIOD_LABEL[String(p)]}
                </Link>
              );
            })}
            <PeriodRange key={`${view.from}~${view.to}`} view={view} />
          </div>
        </div>

        {/* 머리줄: 칸 이름을 누르면 거르기·정렬(바뀐 내역 탭과 같은 header-menu.tsx). 진한 글씨 */}
        <div
          className={`hidden rounded-md border-b border-line bg-canvas py-1.5 text-[12px] font-bold text-ink md:grid md:items-center ${GAP} ${COLS_MD}`}
        >
          <span>
            <HeaderMenu
              label="나라"
              multi
              current={view.countries.length ? view.countries.map((c) => OVERSEAS_COUNTRIES[c]).join(", ") : null}
              options={countryOptions(view, data)}
            />
          </span>
          <span>
            <HeaderMenu
              label="문서"
              current={view.docKind ? (data.kindCounts.find((k) => k.kind === view.docKind)?.label ?? view.docKind) : null}
              options={[
                { label: "전체", href: viewHref(view, { docKind: null }), selected: !view.docKind },
                ...data.kindCounts.map((k) => ({
                  label: `${k.label} · ${k.count}`,
                  href: viewHref(view, { docKind: k.kind }),
                  selected: view.docKind === k.kind,
                })),
              ]}
            />
          </span>
          <span>
            <HeaderMenu
              label="관련 품목"
              multi
              current={view.itemList.length ? view.itemList.map((n) => `${n}. ${nameOf.get(n) ?? ""}`).join(", ") : null}
              options={itemOptions(view, data, items)}
            />
          </span>
          <span>
            <HeaderMenu
              label="시행일"
              current={view.overseasSort === "eff" ? "최신순" : view.overseasSort === "eff_old" ? "오래된순" : null}
              options={[
                { label: "최신순", href: viewHref(view, { overseasSort: "eff" }), selected: view.overseasSort === "eff" },
                { label: "오래된순", href: viewHref(view, { overseasSort: "eff_old" }), selected: view.overseasSort === "eff_old" },
              ]}
              align="right"
            />
          </span>
          <span>
            <HeaderMenu
              label="공포일"
              current={view.overseasSort === "pub_old" ? "오래된순" : null}
              options={[
                { label: "최신순(기본)", href: viewHref(view, { overseasSort: "pub" }), selected: view.overseasSort === "pub" },
                { label: "오래된순", href: viewHref(view, { overseasSort: "pub_old" }), selected: view.overseasSort === "pub_old" },
              ]}
              align="right"
            />
          </span>
        </div>

        {rows.length === 0 ? (
          filtered(view) ? (
            <div className="py-10 text-center text-[14px] text-ink">
              <p>조건에 맞는 문서가 없습니다.</p>
              <Link
                href={viewHref(view, { countries: [], docKind: null, itemList: [] })}
                className="mt-2 inline-block rounded-md border border-brand-navy px-3 py-1 text-[13px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
              >
                조건 지우기
              </Link>
            </div>
          ) : (
            <p className="py-10 text-center text-[14px] text-ink">{emptyText(view)}</p>
          )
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
                    {/* 첫 줄 = 한국어 번역 제목(없으면 원문), 원문 링크(새 탭). 글자는 진한 색 그대로, 마우스를 올리면 밑줄. 끝의 작은 ↗로 누를 수 있음을 알린다 */}
                    <a
                      lang={r.titleKo ? "ko" : COUNTRY_LANG[r.country]}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold break-words text-ink decoration-1 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
                    >
                      {r.titleKo ?? r.title}
                      <span className="ml-1 text-[12px] font-semibold text-brand-navy" aria-hidden="true">
                        ↗
                      </span>
                      <span className="sr-only"> (원문, 새 탭에서 열림)</span>
                    </a>
                    {r.titleKo && (
                      <span
                        className="shrink-0 rounded border border-brand-navy/40 px-1.5 py-px text-[11px] font-semibold text-brand-navy"
                        title="AI 자동 번역이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요."
                      >
                        자동 번역
                      </span>
                    )}
                    {r.isNew && (
                      <span className="shrink-0 rounded bg-brand-navy px-1.5 py-px text-[11px] font-bold text-white">새 문서</span>
                    )}
                  </div>
                  {/* 둘째 줄 = 원문 제목(번역이 있을 때만, 보통 굵기·진한 글씨) */}
                  {r.titleKo && (
                    <p lang={COUNTRY_LANG[r.country]} className="mt-0.5 text-[13.5px] leading-snug break-words text-ink">
                      {r.title}
                    </p>
                  )}
                  <div className="mt-0.5 text-[12px] break-words text-ink">
                    {[r.siteKo, r.issuer, r.docNumber, r.kindLabel, r.enactedOn && `처음 제정 ${r.enactedOn}`].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="min-w-0">
                  {/* 바뀐 내역·관련 법령 탭과 같은 태그(3개 + "+N", 누르면 그 자리에서 펼치고 "접기") */}
                  <RelatedTags
                    related={{ all: false, items: r.itemNos.map((no) => ({ no, nameKo: nameOf.get(no) ?? "" })) }}
                    view={view}
                    labelClass="md:hidden"
                  />
                </div>
                <div className="tabular-nums text-ink">
                  <Small>시행일</Small>
                  {r.effectiveOn ?? "-"}
                  {r.effectiveOn && r.effectiveMulti && <EffectiveMultiInfo source={r.effectiveSource} lang={COUNTRY_LANG[r.country]} />}
                  {r.effectiveOn && <EffectiveBadge day={r.effectiveOn} today={today} />}
                </div>
                <div className="tabular-nums text-ink">
                  <Small>공포일</Small>
                  {r.publishedOn ?? "-"}
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* 페이지 나누기 */}
        {total > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 text-[12.5px]">
            <span className="text-ink tabular-nums">
              전체 {total}건 중 {first}~{last}
            </span>
            {pageCount > 1 && (
              <nav className="flex items-center gap-1" aria-label="페이지">
                <PageLink view={view} page={page - 1} disabled={page <= 1} label="이전" />
                {pageNumbers(page, pageCount).map((n, i) =>
                  n === null ? (
                    <span key={`gap${i}`} className="px-1 text-ink">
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

/**
 * 위쪽 나라 버튼. 머리줄 "나라 ▾"와 같은 주소 값(?country=)을 쓴다. 버튼은 그 나라 하나만 고르고("전체"는 풀기),
 * 여러 나라는 머리줄 메뉴에서 고른다. 고른 나라는 모두 눌린 모양.
 */
function CountryLink({ view, country, label, count }: { view: ViewState; country: OverseasCountry | null; label: string; count: number }) {
  const active = country === null ? view.countries.length === 0 : view.countries.includes(country);
  return (
    <Link
      href={viewHref(view, { countries: country === null ? [] : [country] })}
      aria-current={active ? "true" : undefined}
      className={`rounded-md border px-2.5 py-1 text-[13px] font-semibold ${
        active ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink"
      }`}
    >
      {label} <span className="tabular-nums">{count}</span>
    </Link>
  );
}

/** 머리줄 조건(나라·문서 종류·관련 품목)이 하나라도 걸려 있는지. 0건일 때 "조건에 맞는 문서가 없습니다" + [조건 지우기] */
function filtered(view: ViewState): boolean {
  return view.countries.length > 0 || view.docKind !== null || view.itemList.length > 0;
}


/** "나라 ▾" 메뉴: 전체 + 나라마다(건수, 0건은 고른 것만) 넣고 빼기 */
function countryOptions(view: ViewState, data: OverseasPage): MenuOption[] {
  const toggle = (c: OverseasCountry) => (view.countries.includes(c) ? view.countries.filter((x) => x !== c) : [...view.countries, c]);
  return [
    { label: "전체", href: viewHref(view, { countries: [] }), selected: view.countries.length === 0 },
    ...(Object.keys(OVERSEAS_COUNTRIES) as OverseasCountry[])
      .filter((c) => (data.countryCounts[c] ?? 0) > 0 || view.countries.includes(c))
      .map((c) => ({
        label: `${OVERSEAS_COUNTRIES[c]} · ${data.countryCounts[c] ?? 0}`,
        href: viewHref(view, { countries: toggle(c) }),
        selected: view.countries.includes(c),
      })),
  ];
}

/** "관련 품목 ▾" 메뉴: 전체 + 품목마다(번호 순, 건수, 0건은 고른 것만) 넣고 빼기. 위쪽 품목 선택(?item=)과 같은 값 */
function itemOptions(view: ViewState, data: OverseasPage, items: { no: number; nameKo: string }[]): MenuOption[] {
  const toggle = (n: number) => (view.itemList.includes(n) ? view.itemList.filter((x) => x !== n) : [...view.itemList, n].sort((a, b) => a - b));
  return [
    { label: "전체", href: viewHref(view, { itemList: [] }), selected: view.itemList.length === 0 },
    ...items
      .filter((it) => (data.itemCounts[it.no] ?? 0) > 0 || view.itemList.includes(it.no))
      .map((it) => ({
        label: `${it.no}. ${it.nameKo} · ${data.itemCounts[it.no] ?? 0}`,
        href: viewHref(view, { itemList: toggle(it.no) }),
        selected: view.itemList.includes(it.no),
      })),
  ];
}

/** 좁은 화면에서만 칸 이름을 앞에 작게 */
function Small({ children }: { children: ReactNode }) {
  return <span className="mr-1.5 text-[11.5px] font-normal text-ink md:hidden">{children}</span>;
}

/** 시행 예정이면 날짜 아래 상태(관련 법령 탭 law-group-row.tsx 와 같은 모양): 30일 안 "곧 시행 · D-N", 그 뒤 "시행 예정 · D-N". 오늘이거나 지났으면 없음 */
const SOON_DAYS = 30;
function EffectiveBadge({ day, today }: { day: string; today: string }) {
  const dDay = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (!(dDay > 0)) return null;
  const base = "mt-1 block w-fit rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";
  return dDay <= SOON_DAYS ? (
    <span className={`${base} bg-brand-navy text-white`}>곧 시행 · D-{dDay}</span>
  ) : (
    <span className={`${base} border border-brand-sky text-brand-sky`}>시행 예정 · D-{dDay}</span>
  );
}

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
    <section className="mt-5 space-y-1 border-t border-line-soft pt-3 text-[11.5px] leading-relaxed text-ink" aria-label="출처와 라이선스">
      <p className="font-semibold text-ink">각 나라 공식 사이트의 공개 자료를 찾아 연결한 것이며, 참고용입니다.</p>
      <p>문서 제목의 한국어 번역은 원자료를 가공(AI 자동 번역)한 것입니다. 원문 제목과 원문 링크는 그대로 둡니다.</p>
      <p>중국: 출처 중국 국무원(www.gov.cn), 중국 응급관리부(www.mem.gov.cn)</p>
      <p>베트남: 출처 베트남 정부 법령문서(vanban.chinhphu.vn)</p>
      <p>일본: 출처 e-Gov 법령검색(laws.e-gov.go.jp). 제목 번역은 원자료를 가공(AI 번역)했음.</p>
      <p>
        {/* 제목을 번역(변경)해 보여 주므로 호주 terms-of-use 의 "바꾼 내용" 문구를 쓴다 */}
        호주: Based on content from the Federal Register of Legislation at {fullDate(auAccessedOn)}. For the latest information on Australian
        Government legislation please go to{" "}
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
      <p>스웨덴: 출처: 스웨덴 의회. 시행일 출처: 스웨덴 정부 법령 등록부(rkrattsbaser.gov.se)</p>
    </section>
  );
}
