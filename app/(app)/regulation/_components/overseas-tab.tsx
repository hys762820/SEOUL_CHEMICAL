import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/app/(app)/page-frame";
import type { OverseasPage } from "../_lib/overseas-screen";
import { Pager } from "./pager";
import { RelatedTags } from "./change-item";
import { BodyMatchInfo } from "./body-match-info";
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
// 문서 칸: 첫 줄 한국어 번역 제목(굵게, 원문 링크) + 작은 "AI 번역"(마우스·키보드로 가면 "AI가 번역한 제목이라 틀릴 수 있습니다. …"), 둘째 줄 원문 제목(보통 굵기). 번역이 없으면 원문 제목만 굵게(표시 없음).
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


/** 제목 옆 "AI 번역" 표시에 마우스를 올리거나 키보드로 갔을 때 나오는 말 */
const AI_TITLE_NOTE = "AI가 번역한 제목이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요.";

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
        {/* 위쪽 설명 글은 없다(2026-12-03). 시행일 안내는 맨 아래 출처 펼침 "해외" 첫 줄, 번역 안내는 제목 옆 "AI 번역" 표시(title·aria-label) */}
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 text-[12.5px]">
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
                        role="note"
                        tabIndex={0}
                        className="shrink-0 rounded border border-brand-navy/40 px-1.5 py-px text-[11px] font-semibold text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
                        title={AI_TITLE_NOTE}
                        aria-label={`AI 번역: ${AI_TITLE_NOTE}`}
                      >
                        AI 번역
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
                  {r.itemNos.length === 0 && r.bodyMatch?.kind === "rule" ? (
                    // 중국 2곳: 규제 단어로만 걸림 → 관련 품목 "확인 필요" + (i)(걸린 단어·한국어 뜻·앞뒤 문장)
                    <span className="inline-flex items-center text-[13px]">
                      <Small>관련 품목</Small>
                      <span className="font-semibold text-brand-navy">확인 필요</span>
                      <BodyMatchInfo kind="rule" hits={r.bodyMatch.hits} />
                    </span>
                  ) : (
                    <span className="inline-flex flex-wrap items-center">
                      {/* 바뀐 내역·관련 법령 탭과 같은 태그(3개 + "+N", 누르면 그 자리에서 펼치고 "접기") */}
                      <RelatedTags
                        related={{ all: false, items: r.itemNos.map((no) => ({ no, nameKo: nameOf.get(no) ?? "" })) }}
                        view={view}
                        labelClass="md:hidden"
                      />
                      {r.bodyMatch?.kind === "name" && <BodyMatchInfo kind="name" hits={r.bodyMatch.hits} />}
                    </span>
                  )}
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

        {/* "전체 N건 중 a~b"(지금 자리) + 쪽 넘김(가운데, pager.tsx) */}
        {total > 0 && (
          <div className="mt-3 border-t border-line-soft pt-3">
            <p className="text-[12.5px] text-ink tabular-nums">
              전체 {total}건 중 {first}~{last}
            </p>
            <Pager view={view} page={page} pageCount={pageCount} size={pageSize} />
          </div>
        )}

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
