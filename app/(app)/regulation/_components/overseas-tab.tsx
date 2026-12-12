import Link from "next/link";
import { ALL_CHEM, isAllChemRow } from "../_lib/all-chem-view";
import type { OverseasPage } from "../_lib/overseas-screen";
import { Pager } from "./pager";
import { ConditionChips, type Chip } from "./condition-chips";
import { HeaderMenu, type MenuOption } from "./header-menu";
import { ItemMultiSelect } from "./item-multi-select";
import { MasterDetail, MasterHead, type MasterRow } from "./master-detail";
import { COUNTRY_LANG, OverseasDetail, WithdrawnBadge, kindShort, overseasDate } from "./overseas-detail";
import { ListToolbar, PeriodButtons } from "./list-toolbar";
import { SearchEmpty, SearchResult, SearchRow } from "./search-row";
import { searchTerms } from "../_lib/list-search";
import { matchEvidence } from "../_lib/match-evidence";
import { isHs6Only } from "../_lib/match-labels";
import { InfoTip } from "./info-tip";
import { inAltNotesOf } from "../_lib/overseas-names";
import { draftItemWord } from "../_lib/vn-drafts";
import { OVERSEAS_COUNTRIES, OVERSEAS_DEFAULT_PERIOD, viewHref } from "./view";
import type { OverseasCountry, OverseasSort, ViewState } from "./view";

// 해외 규제 탭(2026-12-05 왼쪽 표 + 오른쪽 상세, master-detail.tsx): 해외 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서.
// 왼쪽 표: 품목 | 번역 제목(없으면 원문 제목) + 작은 줄 "나라 · 문서 종류" | 문서 날짜(무슨 날인지는 overseas-dates.ts, 없으면 "-"). 한 쪽 10줄.
// 표 위 한 줄 오른쪽: 기간 버튼 [최근 7일][최근 30일][최근 90일(기본, 62단계)][기간 설정(전체 기간·직접 지정)](처음 본 날 기준, list-toolbar.tsx).
// 머리줄: 품목 ▼ · 제목 · 나라 ▼(?country=, 여러 나라) · 날짜 칸 ▼ = 정렬(공포일 최신 기본 / 공포일 오래된 순 / 시행일 최신 / 시행일 오래된 순, ?sort=).
// 위쪽 나라 버튼 줄·문서 종류 ▾ 는 없앴다. 예전 주소(?dtype=)로 오면 그대로 걸리고 조건 칩 + [조건 지우기]로 보인다.
// 오른쪽: 고른 문서(?sel=줄 번호, 없으면 첫 줄)의 상세(overseas-detail.tsx).
// (2026-12-08) 목록 위 "EU 수입 조치(참고)"·"미국 무역위원회 조사(참고)" 접힌 묶음은 뺐다(회사가 이미 적용 중인 내역이라 보지 않아도 됨).
//   수집·기준 표는 그대로이고, 바뀐 것만 이 목록에 한 줄로 나온다(eu-measures.ts compareEuMeasures 신설·종료·변경, us-itc.ts compareItc 새 조사·상태·일정 변경).
// 번역은 저장된 값(title_ko)만 읽는다. 화면을 열 때 API 를 부르지 않는다(overseas-translate.ts).
// (2026-12-08, 61단계) 검색창(?q=): 표 위 줄 바로 위. 제목(원문·번역)·나라·사이트·문서 종류·발행 기관·걸린 말·품목으로 서버에서 거른다
//   (overseas-screen.ts loadOverseasPage match). 나라 메뉴 건수도 검색 결과 안에서 센다. 걸린 글자는 굵게.

const OVERSEAS_SORT_TEXT: Record<OverseasSort, string> = { pub: "문서 날짜 최신", pub_old: "문서 날짜 오래된 순", eff: "시행일 최신", eff_old: "시행일 오래된 순" };

export function OverseasTab({
  data,
  view,
  items,
  today,
  auAccessedOn,
}: {
  data: OverseasPage;
  view: ViewState;
  items: { no: number; nameKo: string }[];
  today: string;
  auAccessedOn: string; // 호주 CC BY 표기 날짜(상세 맨 아래 출처)
}) {
  const { rows, total, page, pageCount } = data;
  const terms = searchTerms(view.q);
  const nameOf = new Map(items.map((it) => [it.no, it.nameKo]));
  const sel = rows.find((r) => String(r.id) === view.sel) ?? rows[0] ?? null;

  // 화면에서 뺀 거르기(문서 종류·정렬)가 예전 주소로 걸려 왔을 때, 그리고 "새 문서만"(111단계)일 때 칩
  const chips: Chip[] = [];
  if (view.docKind)
    chips.push({ label: "문서 종류", value: data.kindCounts.find((k) => k.kind === view.docKind)?.label ?? view.docKind, clearHref: viewHref(view, { docKind: null }) });
  // 111단계: 맨 위 "새 해외 문서" 카드·홈 카드에서 오면 카드와 같은 줄만(참고 줄 뺌). 칩을 지우면 모든 줄
  if (view.newOnly) chips.push({ label: "보기", value: "새 문서만(카드와 같은 줄)", clearHref: viewHref(view, { newOnly: false }) });

  const itemText = (nos: number[], fallback: string) =>
    nos.length === 0 ? fallback : `${nameOf.get(nos[0]) ?? nos[0]}${nos.length > 1 ? ` 외 ${nos.length - 1}` : ""}`;
  const evidenceLabel = (r: (typeof rows)[number]) => {
    const evidence = matchEvidence(r);
    if (evidence.where !== "body") return null;
    return evidence.confirmed ? "원문 언급" : "검색 후보";
  };
  const masterRows: MasterRow[] = rows.map((r) => ({
    key: String(r.id),
    href: viewHref(view, { sel: String(r.id) }),
    // 70단계: HS 6자리로만 걸린 줄은 품목이 있어도 "확인 필요"
    // 품목 칸 두 줄용 전체 이름(2026-12-08, master-detail.tsx MasterRow.itemNames)
    itemNames: !isHs6Only(r.matchedTerms) && r.itemNos.length > 1 ? r.itemNos.map((n) => nameOf.get(n) ?? String(n)) : undefined,
    // 86단계: 인도 IN_ALT 이름 중 용도가 다른 것(사료용 Common salt)으로 걸린 줄도 "확인 필요"
    // 87단계: 인도 관보 MSIHC 규칙 이름으로만 걸린 줄(품목 미확인)은 "화학 전반"
    // 11단계: 법령 초안 중 품목 없이 걸린 줄은 "확인 필요"(HS 분류표 전체)·"화학 전반"·"수출입·관세"(draftItemWord)
    // 111단계: 화학물질 전반 줄(all-chem-view.ts isAllChemRow: 후생성·대만 cha·영국 HSE·캐나다 품목 없는 줄, 화학 규제 초안, 인도 규칙 이름 줄)은 모두 "화학물질 전반"
    item: isAllChemRow({ source: r.source, itemNos: r.itemNos, matchedTerms: r.matchedTerms, draft: Boolean(r.draft) }) ? ALL_CHEM : r.draft && draftItemWord(r.itemNos.length, r.matchedTerms) ? (draftItemWord(r.itemNos.length, r.matchedTerms) as string) : isHs6Only(r.matchedTerms) || inAltNotesOf(r.matchedTerms).some((n) => n.check) ? "확인 필요" : itemText(r.itemNos, r.bodyMatch?.kind === "rule" || (r.source === "tw-moj" && r.itemNos.length === 0) ? "확인 필요" : "-"),
    title: r.titleKo ?? r.title,
    titleLang: r.titleKo || r.isKotra || r.source === "eu-a2m" || r.source === "us-itc" ? "ko" : COUNTRY_LANG[r.country],
    // 86단계: 철회된 인도 표준국 명령은 회색 "철회됨 (날짜)"(지금 효력이 있는 명령처럼 보이지 않게)
    sub: r.withdrawnOn ? (
      <>
        {[r.countryKo, kindShort(r)].filter(Boolean).join(" · ")} <WithdrawnBadge on={r.withdrawnOn} />
      </>
    ) : (
      [r.countryKo, kindShort(r), evidenceLabel(r), r.isReference ? "참고" : null].filter(Boolean).join(" · ")
    ),
    date: (() => {
      // 날짜 칸 = 정렬 기준 날짜(공포일 정렬이면 공포일, 시행일 정렬이면 시행일). 앞에 작은 글자로 어떤 날짜인지
      const d = overseasDate(r, view.overseasSort);
      return (
        <>
          <span className="mr-1 text-sub text-muted">{d.label}</span>
          {d.value}
        </>
      );
    })(),
  }));

  return (
    <div>
      {/* 검색창은 기간 버튼 바로 왼쪽(2026-12-08) */}
      <ListToolbar
        right={
          <>
            <SearchRow view={view} />
            <PeriodButtons view={view} />
          </>
        }
      />
      <MasterDetail
        size={view.size}
        page={page}
        label="해외 규제 문서 목록"
        highlight={terms}
        above={
          view.q.trim() || chips.length > 0 || data.referenceCount > 0 ? (
            <>
              <SearchResult view={view} total={total} outside={data.outside} />
              {/* 위 카드 "새 해외 문서"와 건수가 다른 까닭(2026-12-12): 참고 줄은 목록에만 있고 카드·메일에는 세지 않는다 */}
              {data.referenceCount > 0 && (
                <p className="inline-flex items-center px-4 pt-2 text-sub text-muted">
                  알림 대상 {total - data.referenceCount}건 · 참고 {data.referenceCount}건
                  <InfoTip
                    label="참고 문서"
                    text="처음 기준으로 저장했거나, 같은 소식을 다른 출처에서 이미 알렸거나, 우리 품목과 바로 관련되지 않은 동향입니다. 목록에는 보이지만 위 '새 해외 문서' 숫자와 메일에는 넣지 않습니다."
                  />
                </p>
              )}
              {chips.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
                  <ConditionChips chips={chips} />
                  <Link href={viewHref(view, { docKind: null, newOnly: false })} className="mb-2 text-body font-semibold text-brand-sky hover:underline">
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
                className="mt-2 inline-block rounded-md border border-brand-navy px-3 py-1 text-body font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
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
