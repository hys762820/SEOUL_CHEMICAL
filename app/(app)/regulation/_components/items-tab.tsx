import Link from "next/link";
import { MD_BORDER, MD_FIT_HEIGHT, MD_HEAD_BG, MD_SELECTED_BG } from "./master-detail";
import { FitFrame } from "./fit-frame";
import { LIST_ANCHOR, Pager } from "./pager";
import { RowKeys } from "./row-keys";
import type { ItemDetail } from "../_lib/screen-data";
import { AddItemForm } from "./add-item-form";
import { ItemSelect } from "./item-select";
import { ItemsGrid } from "./items-grid";
import { ItemDetailView } from "./item-detail";
import { hasRisk, importLevel, splitLawLines } from "./item-glance";
import { viewHref } from "./view";
import { HsUploadPanel } from "./hs-upload-panel";
import type { HsListStatus } from "../_lib/hs-upload";
import type { HsUploadGate } from "../_lib/hs-admin";
import { strategicItemLine, type StrategicState } from "../_lib/strategic-view";
import { supplyItemLines, type SupplyState } from "../_lib/supply-view";
import type { ViewState } from "./view";
import { SearchEmpty, SearchResult, SearchRow } from "./search-row";
import { Marked } from "./marked";
import { searchTerms } from "../_lib/list-search";

// 현재 적용 규제 탭. 화면만 그린다(자료는 screen-data.ts loadItemDetails, 바꾸지 않음).
// 맨 위: 규제 화면 공통 검색창(2026-12-08, 61단계, search-row.tsx). 품명·다른 이름·CAS·HS 코드로 거른다(screen-data.ts loadItemDetails).
//   목록 상자 맨 위 "‘단어’ 검색 결과 N건 ×", 걸린 글자는 굵게. 예전 검색 칸 + [찾기]는 이 검색창으로 바꿨다.
// 위 줄: 보기 전환 [목록] [한눈에 보기](?view=grid), 오른쪽 끝 [+ 품목 추가](add-item-form.tsx, 동작 그대로).
// 목록 보기: 왼쪽 품목 목록(링크, 키보드로 고름, 높이는 오른쪽 상세 아래 끝에 맞춤(최소 480px), 그 안에서만 스크롤) + 오른쪽 상세. 고른 품목은 주소 ?item=번호(없거나 검색 결과에 없으면 첫 품목,
//   검색 결과가 1개면 그 품목). 변경 내역 탭의 ?item=과 같은 값이라 탭을 오가도 유지된다(view.ts viewHref). 휴대폰 폭은 목록 대신 품목 선택 상자.
// 한눈에 보기: 품목 × 법령 표(items-grid.tsx).
// 71단계(2026-12-08): 오른쪽 상세는 item-detail.tsx(한눈에 칸 5개 등). 왼쪽 목록 줄 오른쪽에 점 3개(수입요건 · 위험 · 반덤핑),
//   머리줄 오른쪽에 점 이름, 목록 아래 범례 한 줄. 점은 줄 높이를 바꾸지 않는다(한 쪽 줄 수가 상자에 맞아야 한다).

const hsMissing = (d: ItemDetail) => d.slots.some((s) => s.enabled && !s.inHsList);

export function ItemsTab({
  details,
  view,
  uses,
  recentCounts,
  lawCounts,
  adLines = new Map(),
  adGazette = new Map(),
  lawLines = new Map(),
  overseasCounts = new Map(),
  hsStatus = [],
  hsGate = { allowed: false, reason: null },
  strategic = null,
  supply = null,
}: {
  supply?: SupplyState | null; // 매점매석 고시 감시 상태(84단계, supply-state.ts). 없으면 2026-12-09 확인 값
  strategic?: StrategicState | null; // 전략물자 별표 마지막 결과(82단계, strategic-state.ts). 없으면 11/26 수동 값
  hsStatus?: HsListStatus[]; // HS 목록 파일 지금 판(76-2b, hs-upload.ts loadHsListStatus)
  hsGate?: HsUploadGate; // 올리기 권한(hs-admin.ts)
  overseasCounts?: Map<number, number>; // 품목별 해외 문서 수(최근 90일, 71단계, page.tsx loadOverseasItemCounts)
  adGazette?: Map<number, { text: string; url: string }>; // 품목별 가장 최근 관보 무역위원회·덤핑 공고 한 줄(antidumping-screen.ts adGazetteLines, 2026-12-05)
  details: ItemDetail[];
  view: ViewState;
  uses: ("미확인" | "공업" | "식품" | "의약" | "사료")[]; // 용도 선택지(custom-items.ts ITEM_USES)
  recentCounts: Map<number, number>; // 품목별 최근 7일 변경 내역 줄 수(요약 카드와 같은 기준)
  lawLines?: Map<number, { text: string; url: string; more?: string[] }[]>; // 품목별 해외 법령 줄(캐나다, overseas-screen.ts loadOverseasLawLines, 2026-12-04)
  adLines?: Map<number, string[]>; // 품목별 덤핑방지관세 한 줄(antidumping-screen.ts adItemLines, 2026-12-04). 걸린 규칙이 있는 품목만
  lawCounts: Map<number, number>; // 품목별 관련 법령 묶음 수(관련 법령 탭을 그 품목으로 걸렀을 때와 같음, law-items.ts lawGroupCountForItem)
}) {
  // 왼쪽 목록 10개씩 쪽 넘김(2026-12-05, 안쪽 스크롤 대신). 고른 품목(?item=)이 있는 쪽을 연다(쪽을 넘기면 그 쪽 첫 품목).
  const pageCount = Math.max(1, Math.ceil(details.length / view.size));
  const itemIndex = view.item == null ? -1 : details.findIndex((d) => d.item.no === view.item);
  const page = view.page > 1 ? Math.min(view.page, pageCount) : itemIndex >= 0 ? Math.floor(itemIndex / view.size) + 1 : 1;
  const pageItems = details.slice((page - 1) * view.size, page * view.size);
  const selected = pageItems.find((d) => d.item.no === view.item) ?? pageItems[0] ?? null;
  const toggle = (grid: boolean, label: string) => {
    const on = (view.itemsView === "grid") === grid;
    return (
      <Link
        href={viewHref(view, { itemsView: grid ? "grid" : "list" })}
        aria-current={on ? "true" : undefined}
        className={`px-3 py-1.5 text-[13.5px] font-semibold ${grid ? "border-l border-line" : ""} ${
          on ? "bg-brand-navy text-white" : "bg-white text-ink"
        } ${grid ? "rounded-r-md" : "rounded-l-md"}`}
      >
        {label}
      </Link>
    );
  };

  const terms = searchTerms(view.q);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  return (
    <div>
      {/* 위 줄: 왼쪽 보기 버튼, 오른쪽 검색창(2026-12-08 이 줄로 옮김, 다른 탭과 같은 모양) + 품목 추가 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex shrink-0 rounded-md border border-line" role="group" aria-label="보기">
          {toggle(false, "목록")}
          {toggle(true, "한눈에 보기")}
        </div>
        <div className="ml-auto flex min-w-0">
          <SearchRow view={view} />
        </div>
        <div className="max-w-full has-[[role=region]]:w-full">
          <AddItemForm uses={uses} compact />
        </div>
      </div>

      {/* HS 목록 파일(76-2b): 지금 판 한 줄, 관리자만 새 파일 올리기 */}
      <HsUploadPanel status={hsStatus} canUpload={hsGate.allowed} reason={hsGate.allowed ? null : hsGate.reason} />

      {view.hsIssues && (
        <p className="mb-3 text-[13px] text-ink">
          <b className="text-ink">HS 코드 확인 필요</b> 품목만 보는 중 ·{" "}
          <Link href={viewHref(view, { hsIssues: false })} className="text-brand-sky hover:underline">
            모두 보기
          </Link>
        </p>
      )}

      {details.length === 0 ? (
        <div className="py-10 text-center text-[14px] text-ink">
          {view.hsIssues ? "HS 코드 확인이 필요한 품목이 없습니다." : view.q.trim() ? <SearchEmpty view={view} /> : "품목이 없습니다."}
        </div>
      ) : view.itemsView === "grid" ? (
        <ItemsGrid details={details} view={view} recentCounts={recentCounts} />
      ) : (
        <FitFrame size={view.size} page={page} anchor={itemIndex >= 0 ? itemIndex : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[330px_minmax(0,1fr)]">
          {/* 휴대폰 폭: 목록 대신 품목 선택 상자 */}
          <div className="md:hidden">
            <ItemSelect
              value={selected ? String(selected.item.no) : ""}
              options={details.map((d) => ({
                value: String(d.item.no),
                label: `${d.item.no}. ${d.item.nameKo}`,
                href: viewHref(view, { item: d.item.no }),
              }))}
            />
          </div>
          {/* 왼쪽 품목 목록(다른 탭 왼쪽 표와 같은 상자·머리줄·고른 색·높이, master-detail.tsx·fit-frame.tsx). 한 쪽 줄 수는 상자 높이에 맞춤(?size=) */}
          <section
            id={LIST_ANCHOR}
            aria-label="품목 목록"
            data-list-box
            className={`hidden scroll-mt-4 flex-col rounded-md border ${MD_BORDER} bg-white md:flex ${MD_FIT_HEIGHT}`}
          >
            {view.q.trim() && (
              <div data-list-above>
                <SearchResult view={view} total={details.length} />
              </div>
            )}
            <div
              data-list-head
              className={`flex items-center justify-between gap-2 border-b ${view.q.trim() ? "" : "rounded-t-md"} ${MD_BORDER} ${MD_HEAD_BG} px-4 py-2 text-[13px] font-bold text-ink`}
            >
              <span>품목</span>
              <span className="text-[11.5px] font-semibold whitespace-nowrap text-muted">수입요건 · 위험 · 반덤핑</span>
            </div>
            <RowKeys className="flex-1">
              <ul className="divide-y divide-line-soft">
                {pageItems.map((d) => {
                  const on = selected?.item.no === d.item.no;
                  const imp = importLevel(d);
                  const risk = hasRisk(d);
                  // 상세 "지금 알아둘 것" 띠와 같은 기준(71단계 보완)
                  const ongoing =
                    (adLines.get(d.item.no)?.length ?? 0) > 0 || adGazette.has(d.item.no) || splitLawLines(lawLines.get(d.item.no) ?? [], today).band.length > 0;
                  return (
                    <li key={d.item.no}>
                      <Link
                        href={viewHref(view, { item: d.item.no, page })}
                        scroll={false}
                        data-row
                        aria-current={on ? "true" : undefined}
                        className={`flex items-center gap-2 px-4 py-[11px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky ${
                          on ? MD_SELECTED_BG : "hover:bg-canvas"
                        }`}
                      >
                        <span className="w-6 shrink-0 text-right text-[12.5px] text-ink tabular-nums">{d.item.no}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] leading-snug font-bold text-ink">
                            <Marked text={d.item.nameKo} terms={terms} />
                          </span>
                          {/* CAS 와 표시(추가 품목·알림 꺼짐·HS 코드 확인 필요)를 한 줄에: 줄 높이를 모두 같게 해야 한 쪽 줄 수가 상자에 맞는다 */}
                          <span className="flex min-w-0 items-center gap-1 overflow-hidden text-[12px] whitespace-nowrap text-muted tabular-nums">
                            <span className="shrink-0">
                              CAS <Marked text={d.item.cas} terms={terms} />
                            </span>
                            {d.item.custom && <SmallTag className="shrink-0 border border-brand-sky text-brand-sky">추가 품목</SmallTag>}
                            {!d.alertsEnabled && <SmallTag className="shrink-0 bg-line-soft text-ink">알림 꺼짐</SmallTag>}
                            {hsMissing(d) && <SmallTag className="shrink-0 border border-brand-navy text-brand-navy">HS 코드 확인 필요</SmallTag>}
                          </span>
                        </span>
                        {/* 점 3개(71단계): 수입요건 · 위험 · 반덤핑 등 지금 알아둘 것(상세 띠와 같은 기준) */}
                        <span className="flex shrink-0 items-center gap-1.5">
                          <Dot
                            tone={imp ?? "none"}
                            label={imp === "must" ? "수입요건: 수입할 때 꼭 필요한 요건 있음" : imp === "byUse" ? "수입요건: 용도에 따라 필요한 요건만 있음" : "수입요건: 없음"}
                          />
                          <Dot tone={risk ? "must" : "none"} label={risk ? "위험: 유해화학물질·해상 운송·소방 위험물 중 해당 있음" : "위험: 해당 없음"} />
                          <Dot tone={ongoing ? "must" : "none"} label={ongoing ? "반덤핑 등 지금 알아둘 것: 있음" : "반덤핑 등 지금 알아둘 것: 없음"} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </RowKeys>
            <div data-list-foot className="border-t border-line-soft px-4 py-3">
              {/* 점 범례(71단계) */}
              <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <Dot tone="must" label="해당" /> 해당
                </span>
                <span className="inline-flex items-center gap-1">
                  <Dot tone="byUse" label="용도에 따라" /> 용도에 따라
                </span>
                <span className="inline-flex items-center gap-1">
                  <Dot tone="none" label="없음" /> 없음
                </span>
              </p>
              {/* 쪽 링크는 고른 품목을 빼고(그 쪽 첫 품목이 골라짐) */}
              <Pager view={{ ...view, item: null, itemList: [] }} page={page} pageCount={pageCount} total={details.length} className="" />
            </div>
          </section>
          {/* 오른쪽 상세(같은 상자 모양·높이). 길면 이 상자 안에서만 스크롤, 다른 품목을 고르면 맨 위(key) */}
          {selected && (
            <div key={selected.item.no} className={`relative min-w-0 rounded-md border ${MD_BORDER} bg-white p-4 md:overflow-y-auto md:p-5 ${MD_FIT_HEIGHT}`}>
              <ItemDetailView
                d={selected}
                view={view}
                recent={recentCounts.get(selected.item.no) ?? 0}
                laws={lawCounts.get(selected.item.no) ?? 0}
                adLines={adLines.get(selected.item.no) ?? []}
                adGazette={adGazette.get(selected.item.no) ?? null}
                lawLines={lawLines.get(selected.item.no) ?? []}
                overseasCount={overseasCounts.get(selected.item.no) ?? 0}
                strategicLine={strategicItemLine(strategic, selected.item.no)}
                supplyLines={supplyItemLines(supply, selected.item.no, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()))}
              />
            </div>
          )}
        </FitFrame>
      )}
    </div>
  );
}

function SmallTag({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={`rounded-full px-1.5 py-px text-[11px] font-semibold ${className}`}>{children}</span>;
}

/** 목록 줄 오른쪽 작은 점 하나(71단계): 남색 = 해당, 하늘(#367fa1) = 용도에 따라, 회색 = 없음. 마우스를 올리면 글자 안내 */
function Dot({ tone, label }: { tone: "must" | "byUse" | "none"; label: string }) {
  const color = tone === "must" ? "bg-brand-navy" : tone === "byUse" ? "bg-[#367fa1]" : "bg-muted/30";
  return <span title={label} aria-label={label} role="img" className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${color}`} />;
}
