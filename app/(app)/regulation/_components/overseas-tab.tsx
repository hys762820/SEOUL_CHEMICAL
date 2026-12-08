import Link from "next/link";
import type { EuMeasureGroup, ItcCaseGroup, OverseasPage } from "../_lib/overseas-screen";
import { EuMeasuresBox } from "./eu-measures-box";
import { ItcCasesBox } from "./itc-cases-box";
import { Pager } from "./pager";
import { ConditionChips, type Chip } from "./condition-chips";
import { HeaderMenu, type MenuOption } from "./header-menu";
import { ItemMultiSelect } from "./item-multi-select";
import { MasterDetail, MasterHead, type MasterRow } from "./master-detail";
import { COUNTRY_LANG, OverseasDetail, kindShort, overseasDate } from "./overseas-detail";
import { ListToolbar, PeriodButtons } from "./list-toolbar";
import { SearchEmpty, SearchResult, SearchRow } from "./search-row";
import { searchTerms } from "../_lib/list-search";
import { OVERSEAS_COUNTRIES, OVERSEAS_DEFAULT_PERIOD, viewHref } from "./view";
import type { OverseasCountry, OverseasSort, ViewState } from "./view";

// 해외 규제 탭(2026-12-05 왼쪽 표 + 오른쪽 상세, master-detail.tsx): 해외 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서.
// 왼쪽 표: 품목 | 번역 제목(없으면 원문 제목) + 작은 줄 "나라 · 문서 종류" | 공포일(없으면 시행일, 둘 다 없으면 "-"). 한 쪽 10줄.
// 표 위 한 줄 오른쪽: 기간 버튼 [최근 7일][최근 30일][최근 90일(기본, 62단계)][기간 설정(전체 기간·직접 지정)](처음 본 날 기준, list-toolbar.tsx).
// 머리줄: 품목 ▼ · 제목 · 나라 ▼(?country=, 여러 나라) · 날짜 칸 ▼ = 정렬(공포일 최신 기본 / 공포일 오래된 순 / 시행일 최신 / 시행일 오래된 순, ?sort=).
// 위쪽 나라 버튼 줄·문서 종류 ▾ 는 없앴다. 예전 주소(?dtype=)로 오면 그대로 걸리고 조건 칩 + [조건 지우기]로 보인다.
// 오른쪽: 고른 문서(?sel=줄 번호, 없으면 첫 줄)의 상세(overseas-detail.tsx). 나라 "전체"·"EU"일 때 위에 EU 수입 조치(참고) 묶음(eu-measures-box.tsx),
// 나라 "전체"·"미국"일 때 미국 무역위원회 조사(참고) 묶음(itc-cases-box.tsx, 46단계).
// 번역은 저장된 값(title_ko)만 읽는다. 화면을 열 때 API 를 부르지 않는다(overseas-translate.ts).
// (2026-12-08, 61단계) 검색창(?q=): 표 위 줄 바로 위. 제목(원문·번역)·나라·사이트·문서 종류·발행 기관·걸린 말·품목으로 서버에서 거른다
//   (overseas-screen.ts loadOverseasPage match). 나라 메뉴 건수도 검색 결과 안에서 센다. 걸린 글자는 굵게.

const OVERSEAS_SORT_TEXT: Record<OverseasSort, string> = { pub: "공포일 최신", pub_old: "공포일 오래된 순", eff: "시행일 최신", eff_old: "시행일 오래된 순" };

export function OverseasTab({
  data,
  view,
  items,
  today,
  euMeasures = [],
  itcCases = [],
  auAccessedOn,
}: {
  data: OverseasPage;
  view: ViewState;
  items: { no: number; nameKo: string }[];
  today: string;
  euMeasures?: EuMeasureGroup[]; // EU 수입 조치(참고, 44단계)
  itcCases?: ItcCaseGroup[]; // 미국 무역위원회 조사(참고, 46단계)
  auAccessedOn: string; // 호주 CC BY 표기 날짜(상세 맨 아래 출처)
}) {
  const { rows, total, page, pageCount } = data;
  const terms = searchTerms(view.q);
  const nameOf = new Map(items.map((it) => [it.no, it.nameKo]));
  const sel = rows.find((r) => String(r.id) === view.sel) ?? rows[0] ?? null;

  // 화면에서 뺀 거르기(문서 종류·정렬)가 예전 주소로 걸려 왔을 때만 칩
  const chips: Chip[] = [];
  if (view.docKind)
    chips.push({ label: "문서 종류", value: data.kindCounts.find((k) => k.kind === view.docKind)?.label ?? view.docKind, clearHref: viewHref(view, { docKind: null }) });

  const itemText = (nos: number[], fallback: string) =>
    nos.length === 0 ? fallback : `${nameOf.get(nos[0]) ?? nos[0]}${nos.length > 1 ? ` 외 ${nos.length - 1}` : ""}`;
  const masterRows: MasterRow[] = rows.map((r) => ({
    key: String(r.id),
    href: viewHref(view, { sel: String(r.id) }),
    item: itemText(r.itemNos, r.bodyMatch?.kind === "rule" || (r.source === "tw-moj" && r.itemNos.length === 0) ? "확인 필요" : "-"),
    title: r.titleKo ?? r.title,
    titleLang: r.titleKo || r.isKotra || r.source === "eu-a2m" || r.source === "us-itc" ? "ko" : COUNTRY_LANG[r.country],
    sub: [r.countryKo, kindShort(r)].filter(Boolean).join(" · "),
    date: (() => {
      // 날짜 칸 = 정렬 기준 날짜(공포일 정렬이면 공포일, 시행일 정렬이면 시행일). 앞에 작은 글자로 어떤 날짜인지
      const d = overseasDate(r, view.overseasSort);
      return (
        <>
          <span className="mr-1 text-[11.5px] text-muted">{d.label}</span>
          {d.value}
        </>
      );
    })(),
  }));

  return (
    <div>
      {/* EU 수입 조치(참고, 44단계): 나라 "전체"나 "EU"를 골랐을 때만, 접어 둔 묶음 */}
      {(view.countries.length === 0 || view.countries.includes("EU")) && <EuMeasuresBox groups={euMeasures} />}
      {/* 미국 무역위원회 조사(참고, 46단계): 나라 "전체"나 "미국"을 골랐을 때만 */}
      {(view.countries.length === 0 || view.countries.includes("US")) && <ItcCasesBox groups={itcCases} />}
      <SearchRow view={view} />
      <ListToolbar right={<PeriodButtons view={view} />} />
      <MasterDetail
        size={view.size}
        page={page}
        label="해외 규제 문서 목록"
        highlight={terms}
        above={
          view.q.trim() || chips.length > 0 ? (
            <>
              <SearchResult view={view} total={total} outside={data.outside} />
              {chips.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
                  <ConditionChips chips={chips} />
                  <Link href={viewHref(view, { docKind: null })} className="mb-2 text-[12px] font-semibold text-brand-sky hover:underline">
                    조건 지우기
                  </Link>
                </div>
              )}
            </>
          ) : null
        }
        head={
          <MasterHead
            item={<ItemMultiSelect head key={view.itemList.join(",")} view={view} items={items} />}
            title={
              <HeaderMenu
                head
                multi
                label="제목 · 나라"
                current={view.countries.length ? `제목 · ${view.countries.map((c) => OVERSEAS_COUNTRIES[c]).join(", ")}` : null}
                options={countryOptions(view, data)}
              />
            }
            date={
              // 날짜 칸 ▼ = 정렬(2026-12-05). 기본(공포일 최신)이 아니면 하늘색. 바꾸면 ?sel= 과 쪽은 처음으로
              <HeaderMenu
                head
                label={OVERSEAS_SORT_TEXT.pub}
                current={view.overseasSort === "pub" ? null : OVERSEAS_SORT_TEXT[view.overseasSort]}
                align="right"
                options={(Object.keys(OVERSEAS_SORT_TEXT) as OverseasSort[]).map((k) => ({
                  label: OVERSEAS_SORT_TEXT[k] + (k === "pub" ? "(기본)" : ""),
                  href: viewHref(view, { overseasSort: k }),
                  selected: view.overseasSort === k,
                }))}
              />
            }
          />
        }
        rows={masterRows}
        selectedKey={sel ? String(sel.id) : null}
        mobileOpenKey={view.sel}
        detail={sel ? <OverseasDetail r={sel} today={today} view={view} nameOf={nameOf} auAccessedOn={auAccessedOn} /> : null}
        empty={
          view.q.trim() ? (
            <SearchEmpty view={view} outside={data.outside} />
          ) : // 나라 "인도"만 고르고 기간이 기본(30일)이면: 인도 자료는 옛 공고라(처음 본 날 = 공포일) 기간 "전체"에서 보인다고 알린다(2026-12-04)
          view.countries.length === 1 && view.countries[0] === "IN" && view.period === OVERSEAS_DEFAULT_PERIOD ? (
            "인도 자료는 오래된 공고라 [기간 설정]에서 '전체 기간'을 고르면 보입니다."
          ) : filtered(view) ? (
            <>
              <p>조건에 맞는 문서가 없습니다.</p>
              <Link
                href={viewHref(view, { countries: [], docKind: null, itemList: [] })}
                className="mt-2 inline-block rounded-md border border-brand-navy px-3 py-1 text-[13px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
              >
                조건 지우기
              </Link>
            </>
          ) : (
            emptyText(view)
          )
        }
        footer={total > 0 ? <Pager view={view} page={page} pageCount={pageCount} total={total} className="" /> : null}
      />
    </div>
  );
}

/** 머리줄 조건(나라·문서 종류·관련 품목)이 하나라도 걸려 있는지. 0건일 때 "조건에 맞는 문서가 없습니다" + [조건 지우기] */
function filtered(view: ViewState): boolean {
  return view.countries.length > 0 || view.docKind !== null || view.itemList.length > 0;
}

/** "제목 · 나라 ▼" 메뉴: 전체 + 나라마다(건수, 0건은 고른 것만) 넣고 빼기 */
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

function emptyText(view: ViewState): string {
  const span = view.period === "all" ? "지금까지" : view.period === "range" ? `${view.from ?? "처음"} ~ ${view.to ?? "오늘"} 동안` : `최근 ${view.period}일 동안`;
  return `${span} 새로 찾은 해외 문서가 없습니다.`;
}
