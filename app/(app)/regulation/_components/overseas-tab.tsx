import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import type { EuMeasureGroup, OverseasPage } from "../_lib/overseas-screen";
import { EuMeasuresBox } from "./eu-measures-box";
import { LIST_ANCHOR, Pager } from "./pager";
import { DateCell, ItemCell, ItemLead, SourceLink } from "./list-parts";
import { LIST_CELL, LIST_MENU_ROW_OVERSEAS, LIST_ROW_OVERSEAS } from "./view";
import { BodyMatchInfo } from "./body-match-info";
import { InfoTip } from "./info-tip";
import { EffectiveMultiInfo } from "./effective-multi-info";
import { HeaderMenu, type MenuOption } from "./header-menu";
import { ItemMultiSelect } from "./item-multi-select";
import { PeriodRange } from "./period-range";
import { OVERSEAS_COUNTRIES, OVERSEAS_DEFAULT_PERIOD, PERIOD_LABEL, dotDate, viewHref } from "./view";
import type { OverseasCountry, OverseasSort, ViewState } from "./view";

// 해외 규제 탭: 해외 9곳 공식 사이트에서 찾은, 우리 품목과 관련된 규제·법령 문서. 원문 제목 그대로 + 원문 링크(요약·번역 없음).
// 위: 나라 거르기(건수 함께), 기간(처음 본 날 기준, 기본 최근 30일). 품목 거르기는 메뉴 줄 "품목 ▾"(item-multi-select.tsx, 변경 내역과 같은 것).
// 목록 한 줄: 품목 | 발행국 | 제목(번역 제목 굵게 = 원문 링크, 한 줄·넓은 화면은 끝 "…", 뒤에 문서 종류 작은 글자 · [AI 번역] · 원문 링크) | 날짜(시행·공포).
// 값이 없으면 "-". 시행일이 여러 개(effective_on_multi)면 날짜 옆 작은 "외" + (i)(effective-multi-info.tsx, 안내 문장과 읽은 원문 문장).
// 스웨덴은 공포일 "-", 문서 칸 작은 줄에 "처음 제정 YYYY-MM-DD". 시행일이 오늘 뒤면 아래에 관련 법령 탭과 같은 모양: 30일 안 "곧 시행 · D-N"(채운 남색), 그 뒤 "시행 예정 · D-N"(하늘색 테두리).
// 처음 본 날 칸은 없다(기간 거르기는 그대로 처음 본 날 기준). 처음 본 날이 최근 7일이면 제목 옆 "새 문서"(남색). 한 페이지 10줄.
// 문서 칸: 첫 줄 한국어 번역 제목(굵게, 원문 링크) + 작은 "AI 번역"(마우스·키보드로 가면 "AI가 번역한 제목이라 틀릴 수 있습니다. …"), 둘째 줄 원문 제목(보통 굵기). 번역이 없으면 원문 제목만 굵게(표시 없음).
//   번역은 저장된 값(title_ko)만 읽는다. 화면을 열 때 API 를 부르지 않는다(overseas-translate.ts).
// 메뉴 줄(header-menu.tsx ▾): 품목 | 발행국 ▾(여러 개, 위쪽 나라 버튼과 같은 ?country=) | "제목" 옆 문서 종류 ▾(?dtype=한국어 이름, overseas-doc-kinds.ts)
// | 정렬 ▾(?sort=, 기본 공포일 최신). 품목 ▾(?item=)는 메뉴 줄 맨 앞(품목 칸 위).
// 조건은 주소에 남고, 탭 버튼으로 들어오면 기본값(tabs.tsx). 걸러서 0건이면 "조건에 맞는 문서가 없습니다" + [조건 지우기].
// 맨 아래: 사이트마다 정해진 출처·라이선스 문구. 자료는 _lib/overseas-screen.ts loadOverseasPage.

const QUICK_PERIODS = [7, 30] as const;

/** 인도 QCO 줄의 관련 품목 칸 (i)(2026-12-04). 예외 조항은 PDF 를 봐야 해서 단정하지 않는다 */
const INDIA_QCO_NOTE =
  "인도에서 팔리는 제품에 인도 표준(BIS) 인증을 의무로 거는 명령입니다. 한국으로 수입하는 물건에 바로 적용되는 규제는 아닙니다.";


/** 정렬 메뉴 글자(기본 공포일 최신) */
const OVERSEAS_SORT_TEXT: Record<OverseasSort, string> = { pub: "공포일 최신", pub_old: "공포일 오래된 순", eff: "시행일 최신", eff_old: "시행일 오래된 순" };

/** 원문 제목의 언어(화면 읽기 프로그램용 lang) */
const COUNTRY_LANG: Record<string, string> = { CN: "zh", VN: "vi", JP: "ja", AU: "en", US: "en", GB: "en", AT: "de", SE: "sv", IN: "en", EU: "en", CA: "en", TW: "zh-Hant" };


/** 제목 옆 "AI 번역" 표시에 마우스를 올리거나 키보드로 갔을 때 나오는 말 */
const AI_TITLE_NOTE = "AI가 번역한 제목이라 틀릴 수 있습니다. 정확한 내용은 원문을 확인하세요.";

export function OverseasTab({
  data,
  view,
  items,
  today,
  euMeasures = [],
}: {
  data: OverseasPage;
  view: ViewState;
  items: { no: number; nameKo: string }[];
  today: string;
  euMeasures?: EuMeasureGroup[]; // EU 수입 조치(참고, 44단계)
}) {
  const { rows, total, page, pageCount } = data;
  const nameOf = new Map(items.map((it) => [it.no, it.nameKo]));
  return (
    <Panel>
      <div className="mx-auto max-w-[1280px]">
        {/* 위쪽 설명 글·"마지막 확인"은 없다(2026-12-03). 확인 시각은 요약 카드 위 한 줄(check-line.tsx), 시행일 안내는 맨 아래 출처 펼침,
            번역 안내는 제목 옆 "AI 번역" 표시 */}

        {/* 나라 거르기 */}
        <nav className="mb-2 flex flex-wrap gap-1.5" aria-label="발행국">
          <CountryLink view={view} country={null} label="전체" count={data.allCount} />
          {(Object.keys(OVERSEAS_COUNTRIES) as OverseasCountry[]).map((c) => (
            <CountryLink key={c} view={view} country={c} label={OVERSEAS_COUNTRIES[c]} count={data.countryCounts[c] ?? 0} />
          ))}
        </nav>

        {/* EU 수입 조치(참고, 44단계): 나라 "전체"나 "EU"를 골랐을 때만, 접어 둔 묶음 */}
        {(view.countries.length === 0 || view.countries.includes("EU")) && <EuMeasuresBox groups={euMeasures} />}

        {/* 기간 */}
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 text-[12.5px]">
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

        {/* 쪽을 넘기면 여기(목록 표 맨 위)로 온다 */}
        <div id={LIST_ANCHOR} className="scroll-mt-4" />
        {/* 목록 위 메뉴 줄(2026-12-03, 머리줄 자리): 칸에 맞춰 품목 ▾ | 발행국 ▾ | "제목" 문서 종류 ▾ | 정렬(오른쪽).
            휴대폰 폭은 한 줄로 모아 줄바꿈 */}
        <div className={LIST_MENU_ROW_OVERSEAS}>
          <span className="hidden md:block" />
          <div className="min-w-0">
            <ItemMultiSelect key={view.itemList.join(",")} view={view} items={items} />
          </div>
          <div>
            <HeaderMenu
              label="발행국"
              multi
              current={view.countries.length ? view.countries.map((c) => OVERSEAS_COUNTRIES[c]).join(", ") : null}
              options={countryOptions(view, data)}
            />
          </div>
          {/* "제목" 글자 옆에 문서 종류 ▾(문서 종류는 제목 뒤 작은 글자로 보인다) */}
          <div className="flex flex-wrap items-center gap-x-4">
            <span>제목</span>
            <HeaderMenu
              label="문서 종류"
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
          </div>
          <div className="md:justify-self-end">
            <HeaderMenu
              sort
              label={`정렬: ${OVERSEAS_SORT_TEXT[view.overseasSort]}`}
              current={null}
              align="right"
              options={(Object.keys(OVERSEAS_SORT_TEXT) as OverseasSort[]).map((k) => ({
                label: OVERSEAS_SORT_TEXT[k],
                href: viewHref(view, { overseasSort: k }),
                selected: view.overseasSort === k,
              }))}
            />
          </div>
        </div>

        {rows.length === 0 ? (
          // 발행국 "인도"만 고르고 기간이 기본(30일)이면: 인도 자료는 옛 공고라(처음 본 날 = 공포일) 기간 "전체"에서 보인다고 알린다(2026-12-04)
          view.countries.length === 1 && view.countries[0] === "IN" && view.period === OVERSEAS_DEFAULT_PERIOD ? (
            <p className="py-10 text-center text-[14px] text-ink">인도 자료는 오래된 공고라 기간을 &apos;전체&apos;로 바꾸면 보입니다.</p>
          ) : filtered(view) ? (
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
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              // EU(2026-12-04): 시행일이 공포일보다 앞선 문서(소급 적용, 시행일이 모두 공포일 전일 때만 이렇게 저장됨)는 "(소급)", 상태 배지 없음
              const retro = r.source === "eu-cellar" && Boolean(r.effectiveOn && r.publishedOn && r.effectiveOn < r.publishedOn);
              // 문서 종류: 한국어 이름만("공고 (Notice)" → "공고"), 원래 이름은 마우스를 올리면. 종류가 없으면 붙이지 않는다
              // KOTRA "KOTRA 동향(참고)"는 이름에 괄호가 들어 있어 자르지 않는다(2026-12-04)
              const kindShort = r.kindLabel === "종류 없음" ? null : r.isKotra ? r.kindLabel : r.kindLabel.replace(/\s*\(.*\)\s*$/, "");
              // 제목에 마우스를 올리면: 번역 제목 전체(잘린 제목을 다 보이게) + 원문 제목 + 기관(+ 문서 번호, 처음 제정)
              const hover = [r.titleKo ?? r.title, r.titleKo ? r.title : null, r.issuer || r.siteKo, r.docNumber, r.enactedOn ? `처음 제정 ${dotDate(r.enactedOn)}` : null]
                .filter(Boolean)
                .join("\n");
              return (
                // 한 건 = 한 줄(2026-12-03): 품목 | 발행국 | 번역 제목 문서 종류 [AI 번역] 원문 링크 | 날짜
                <li key={r.id} className={`py-4 text-[14px] ${LIST_ROW_OVERSEAS}`}>
                  {/* › 자리(해외 규제는 펼치기가 없다) */}
                  <span aria-hidden="true" />
                  {/* 품목·발행국: 넓은 화면은 각 칸, 휴대폰 폭은 제목 위 한 줄 */}
                  <div className={`${LIST_CELL} flex flex-wrap items-baseline gap-x-2.5 gap-y-1 md:contents`}>
                    <ItemCell>
                      {r.itemNos.length === 0 && r.bodyMatch?.kind === "rule" ? (
                        <span className="inline-flex items-center">
                          확인 필요
                          <BodyMatchInfo kind="rule" hits={r.bodyMatch.hits} lang={r.bodyMatch.lang} titleOnly={r.bodyMatch.titleOnly} />
                        </span>
                      ) : r.source === "tw-moj" && r.itemNos.length === 0 ? (
                        // 대만 법령 개정(2026-12-05): 관련 품목은 附表 PDF 를 사람이 봐야 알 수 있다
                        <span className="inline-flex items-center">
                          확인 필요
                          <InfoTip label="대만 법령" text="관련 품목은 법령의 附表(첨부 PDF)를 직접 확인해야 알 수 있습니다." />
                        </span>
                      ) : r.isReference ? (
                        // KOTRA 참고 동향(2026-12-04): 품목 이름이 걸리지 않은 글. 걸린 단어는 (i)에
                        <span className="inline-flex items-center">
                          -
                          <InfoTip
                            label="참고 동향"
                            text={`KOTRA 무역관의 동향 글입니다(법령 원문이 아닙니다).${r.matchedTerms.length ? ` 걸린 단어: ${r.matchedTerms.join(", ")}` : ""}`}
                          />
                        </span>
                      ) : r.itemNos.length > 0 ? (
                        <span className="inline-flex flex-wrap items-center">
                          <ItemLead items={r.itemNos.map((no) => ({ no, nameKo: nameOf.get(no) ?? "" }))} view={view} />
                          {r.bodyMatch?.kind === "name" && <BodyMatchInfo kind="name" hits={r.bodyMatch.hits} />}
                          {r.source === "in-dcpc" && <InfoTip label="인도 품질관리명령" text={INDIA_QCO_NOTE} />}
                        </span>
                      ) : (
                        "-"
                      )}
                    </ItemCell>
                    <span className="text-[13.5px] font-semibold text-ink md:pt-px">{r.countryKo}</span>
                  </div>
                  {/* 제목: 번역 제목(굵게, 원문 링크) 문서 종류 [AI 번역] [새 문서] 원문 링크 — 한 줄.
                      넓은 화면은 제목만 끝을 "…"로 자르고 뒤의 표시들은 늘 보인다(shrink-0). 휴대폰 폭은 자르지 않고 줄바꿈.
                      번역 제목 전체·원문 제목·기관은 마우스를 올리면(title), 화면 읽기 프로그램용 글에는 번역 제목 전체 + 원문 제목 */}
                  <div className={`${LIST_CELL} min-w-0`}>
                  <p className="flex min-w-0 flex-wrap items-baseline leading-snug text-ink md:flex-nowrap">
                    <a
                      lang={r.titleKo || r.isKotra || r.source === "eu-a2m" ? "ko" : COUNTRY_LANG[r.country]}
                      title={hover || undefined}
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative min-w-0 font-bold break-words decoration-1 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky md:truncate"
                    >
                      {r.titleKo ?? r.title}
                      {r.titleKo && (
                        <span className="sr-only" lang={COUNTRY_LANG[r.country]}>
                          {" "}
                          (원문 제목: {r.title})
                        </span>
                      )}
                      <span className="sr-only"> (원문, 새 탭에서 열림)</span>
                    </a>
                    {kindShort && (
                      <span className="ml-2 shrink-0 text-[12px] whitespace-nowrap text-muted" title={r.kindLabel}>
                        {kindShort}
                      </span>
                    )}
                    {r.titleKo && (
                      <span
                        role="note"
                        tabIndex={0}
                        className="ml-1.5 shrink-0 rounded border border-brand-navy/40 px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
                        title={AI_TITLE_NOTE}
                        aria-label={`AI 번역: ${AI_TITLE_NOTE}`}
                      >
                        AI 번역
                      </span>
                    )}
                    {r.isNew && <span className="ml-1.5 shrink-0 rounded bg-brand-navy px-1.5 py-px text-[11px] font-bold whitespace-nowrap text-white">새 문서</span>}
                    <span className="shrink-0">
                      <SourceLink href={r.url} label={r.isKotra ? "첨부 보고서" : `${r.siteKo} 원문`} />
                    </span>
                  </p>
                  {/* KOTRA 동향 중국·일본(2026-12-04): 발행 무역관과 원문 요약(KOTRA 원문 그대로, 우리가 요약하지 않음) */}
                  {r.isKotra && (
                    <>
                      <p className="mt-1 text-[12.5px] text-ink">발행 {r.issuer || "KOTRA"}</p>
                      {r.summary && <p className="mt-0.5 line-clamp-3 text-[13px] leading-snug whitespace-pre-line text-ink">{r.summary}</p>}
                    </>
                  )}
                  </div>
                  {/* 날짜 칸: 시행(굵게, 여러 개면 "외" (i)) / 시행 예정 표시 / 공포(작게). 시행일이 없으면 "시행 -" */}
                  <div className={LIST_CELL}>
                    {r.isKotra ? (
                      // KOTRA 글은 시행일이 없다: 공개일만
                      <DateCell main={`공개 ${dotDate(r.publishedOn)}`} />
                    ) : (
                    <DateCell
                      main={
                        <span className="inline-flex items-center">
                          시행 {dotDate(r.effectiveOn)}
                          {retro && <span className="ml-1 font-semibold">(소급)</span>}
                          {r.effectiveOn && r.effectiveMulti && <EffectiveMultiInfo source={r.effectiveSource} lang={COUNTRY_LANG[r.country]} />}
                        </span>
                      }
                      badge={r.effectiveOn && !retro ? <EffectiveBadge day={r.effectiveOn} today={today} /> : null}
                      sub={
                        r.dateNote ? (
                          <span className="inline-flex items-center">
                            {r.dateBasis === "개정일" ? "개정" : "공포"} {dotDate(r.publishedOn)}
                            <InfoTip label={r.dateBasis ?? "공포일"} text={r.dateNote} />
                          </span>
                        ) : (
                          `공포 ${dotDate(r.publishedOn)}`
                        )
                      }
                    />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* 쪽 넘김: 왼쪽 "전체 N건", 가운데 ‹ 쪽 번호 ›(pager.tsx). 목록과 사이에 선 없이 여백만 */}
        {total > 0 && <Pager view={view} page={page} pageCount={pageCount} total={total} />}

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



/** 시행 예정이면 날짜 아래 상태(관련 법령 탭 law-group-row.tsx 와 같은 모양): 30일 안 "곧 시행 · D-N", 그 뒤 "시행 예정 · D-N". 오늘이거나 지났으면 없음 */
const SOON_DAYS = 30;
function EffectiveBadge({ day, today }: { day: string; today: string }) {
  const dDay = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (!(dDay > 0)) return null;
  const base = "inline-block w-fit rounded-full px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap";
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
