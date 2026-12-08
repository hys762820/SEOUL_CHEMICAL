import Link from "next/link";
import { MD_BORDER, MD_FIT_HEIGHT, MD_HEAD_BG, MD_SELECTED_BG } from "./master-detail";
import { FitFrame } from "./fit-frame";
import { LIST_ANCHOR, Pager } from "./pager";
import { RowKeys } from "./row-keys";
import { InfoTip } from "./info-tip";
import { UseQuestion } from "./use-question";
import { isRealSendOn } from "../_adapters/email";
import { NOT_APPLICABLE } from "../_lib/chem-baseline";
import { KTC_INVEST_LABEL, KTC_INVEST_URL } from "../_lib/antidumping-view";
import { SOURCE_INFO } from "../_lib/change-words";
import { foodSpecView, ghsView, imdgLine } from "../_lib/chem-extra-view";
import type { ItemDetail } from "../_lib/screen-data";
import { AddItemForm } from "./add-item-form";
import { AppliesBadge } from "./applies-badge";
import { ItemSelect } from "./item-select";
import { ItemsGrid } from "./items-grid";
import { AlertSwitch, ItemSettingsPanel } from "./item-settings-panel";
import { RemoveItemButton } from "./remove-item-button";
import { OverseasNameLine } from "./overseas-name-line";
import { prettyDates, seoulDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

// 현재 적용 규제 탭. 화면만 그린다(자료는 screen-data.ts loadItemDetails, 바꾸지 않음).
// 위 줄: 검색 칸(품명·CAS·HS 코드) + [찾기], 보기 전환 [목록] [한눈에 보기](?view=grid), 오른쪽 끝 [+ 품목 추가](add-item-form.tsx, 동작 그대로).
// 목록 보기: 왼쪽 품목 목록(링크, 키보드로 고름, 높이는 오른쪽 상세 아래 끝에 맞춤(최소 480px), 그 안에서만 스크롤) + 오른쪽 상세. 고른 품목은 주소 ?item=번호(없거나 검색 결과에 없으면 첫 품목,
//   검색 결과가 1개면 그 품목). 변경 내역 탭의 ?item=과 같은 값이라 탭을 오가도 유지된다(view.ts viewHref). 휴대폰 폭은 목록 대신 품목 선택 상자.
// 한눈에 보기: 품목 × 법령 표(items-grid.tsx).

/** 세관장확인 적용 여부 중 '항상' 줄 수(상세 카드 "수입 시 필수 요건 N건") */
const alwaysCount = (d: ItemDetail) => d.customs.filter((r) => r.applies === "항상").length;
/** 세관장확인 적용 여부 중 '용도에 따라' 줄 수(상세 카드 "용도별 요건 N건") */
const byUseCount = (d: ItemDetail) => d.customs.filter((r) => r.applies === "용도에 따라").length;

/** 세관장확인 표 묶음 순서: 수입 시 필수 요건(항상) → 용도별 요건(용도에 따라) → 그 밖(확인 필요·해당 없음 등) */
const CUSTOMS_GROUPS = [
  { key: "must", title: "수입 시 필수 요건", match: (a: string) => a === "항상" },
  { key: "byUse", title: "용도별 요건", match: (a: string) => a === "용도에 따라" },
  { key: "other", title: "그 밖의 요건", match: (a: string) => a !== "항상" && a !== "용도에 따라" },
] as const;
/** 위험물(소방청) '위험물안전관리법 품명' 값. 없거나 해당하지 않으면 null */
export function hazmatClass(d: ItemDetail): string | null {
  const v = d.chem.find((r) => r.source === "C" && r.category === "위험물안전관리법 품명")?.value ?? "";
  return /^제\d+류/.test(v) ? v : null;
}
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
}: {
  adGazette?: Map<number, { text: string; url: string }>; // 품목별 가장 최근 관보 무역위원회·덤핑 공고 한 줄(antidumping-screen.ts adGazetteLines, 2026-12-05)
  details: ItemDetail[];
  view: ViewState;
  uses: ("미확인" | "공업" | "식품" | "의약" | "사료")[]; // 용도 선택지(custom-items.ts ITEM_USES)
  recentCounts: Map<number, number>; // 품목별 최근 7일 변경 내역 줄 수(요약 카드와 같은 기준)
  lawLines?: Map<number, { text: string; url: string }[]>; // 품목별 해외 법령 줄(캐나다, overseas-screen.ts loadOverseasLawLines, 2026-12-04)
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

  return (
    <div>
      {/* 위 줄 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form method="get" action="/regulation" className="flex min-w-0 flex-wrap items-center gap-2">
          <input type="hidden" name="tab" value="items" />
          {view.itemsView === "grid" && <input type="hidden" name="view" value="grid" />}
          <input
            name="q"
            defaultValue={view.q}
            placeholder="품명, CAS, HS 코드로 찾기"
            aria-label="품명, CAS, HS 코드로 찾기"
            className="w-[240px] max-w-full rounded-md border border-line px-3 py-1.5 text-[14px] outline-none focus:border-brand-sky"
          />
          <button type="submit" className="rounded-md bg-brand-navy px-3 py-1.5 text-[14px] font-semibold text-white hover:bg-brand-navy-hover">
            찾기
          </button>
          {view.q && (
            <Link href={viewHref(view, { q: "" })} className="text-[13px] text-brand-sky hover:underline">
              검색 지우기
            </Link>
          )}
        </form>
        <div className="inline-flex rounded-md border border-line" role="group" aria-label="보기">
          {toggle(false, "목록")}
          {toggle(true, "한눈에 보기")}
        </div>
        <div className="ml-auto max-w-full has-[[role=region]]:w-full">
          <AddItemForm uses={uses} compact />
        </div>
      </div>

      {view.hsIssues && (
        <p className="mb-3 text-[13px] text-ink">
          <b className="text-ink">HS 코드 확인 필요</b> 품목만 보는 중 ·{" "}
          <Link href={viewHref(view, { hsIssues: false })} className="text-brand-sky hover:underline">
            모두 보기
          </Link>
        </p>
      )}

      {details.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-ink">
          {view.hsIssues ? "HS 코드 확인이 필요한 품목이 없습니다." : <>&ldquo;{view.q}&rdquo;에 맞는 품목이 없습니다.</>}
        </p>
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
            <div data-list-head className={`rounded-t-md border-b ${MD_BORDER} ${MD_HEAD_BG} px-4 py-2 text-[13px] font-bold text-ink`}>품목</div>
            <RowKeys className="flex-1">
              <ul className="divide-y divide-line-soft">
                {pageItems.map((d) => {
                  const on = selected?.item.no === d.item.no;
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
                          <span className="block truncate text-[14px] leading-snug font-bold text-ink">{d.item.nameKo}</span>
                          {/* CAS 와 표시(추가 품목·알림 꺼짐·HS 코드 확인 필요)를 한 줄에: 줄 높이를 모두 같게 해야 한 쪽 줄 수가 상자에 맞는다 */}
                          <span className="flex min-w-0 items-center gap-1 overflow-hidden text-[12px] whitespace-nowrap text-muted tabular-nums">
                            <span className="shrink-0">CAS {d.item.cas}</span>
                            {d.item.custom && <SmallTag className="shrink-0 border border-brand-sky text-brand-sky">추가 품목</SmallTag>}
                            {!d.alertsEnabled && <SmallTag className="shrink-0 bg-line-soft text-ink">알림 꺼짐</SmallTag>}
                            {hsMissing(d) && <SmallTag className="shrink-0 border border-brand-navy text-brand-navy">HS 코드 확인 필요</SmallTag>}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </RowKeys>
            <div data-list-foot className="border-t border-line-soft px-4 py-3">
              {/* 쪽 링크는 고른 품목을 빼고(그 쪽 첫 품목이 골라짐) */}
              <Pager view={{ ...view, item: null, itemList: [] }} page={page} pageCount={pageCount} total={details.length} className="" />
            </div>
          </section>
          {/* 오른쪽 상세(같은 상자 모양·높이). 길면 이 상자 안에서만 스크롤, 다른 품목을 고르면 맨 위(key) */}
          {selected && (
            <div key={selected.item.no} className={`min-w-0 rounded-md border ${MD_BORDER} bg-white p-4 md:overflow-y-auto md:p-5 ${MD_FIT_HEIGHT}`}>
              <ItemDetailView
                d={selected}
                view={view}
                recent={recentCounts.get(selected.item.no) ?? 0}
                laws={lawCounts.get(selected.item.no) ?? 0}
                adLines={adLines.get(selected.item.no) ?? []}
                adGazette={adGazette.get(selected.item.no) ?? null}
                lawLines={lawLines.get(selected.item.no) ?? []}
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

/** 구역 상자: 흰 상자 + 옅은 테두리 + 둥근 모서리, 제목 줄은 옅은 바탕 + 남색 굵은 글씨 */
function Box({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white">
      <div className="flex items-center justify-between gap-2 bg-canvas px-4 py-2.5">
        <h3 className="text-[14px] font-semibold text-brand-navy">{title}</h3>
        {right}
      </div>
      <div className="px-4 py-3 text-[14px]">{children}</div>
    </section>
  );
}

function ItemDetailView({
  d,
  view,
  recent,
  laws,
  adLines,
  adGazette,
  lawLines,
}: {
  d: ItemDetail;
  view: ViewState;
  recent: number;
  laws: number;
  adLines: string[];
  adGazette: { text: string; url: string } | null;
  lawLines: { text: string; url: string }[];
}) {
  const { item } = d;
  const codes = d.slots.filter((s) => s.enabled).map((s) => s.code);
  const hazmat = hazmatClass(d);
  const changesHref = viewHref(view, {
    tab: "changes",
    item: item.no,
    period: "all",
    from: null,
    to: null,
    kind: null,
    type: null,
    applies: null,
    sort: "new",
  });
  const recentHref = viewHref(view, { tab: "changes", item: item.no, period: 7, from: null, to: null, kind: null, type: null, applies: null, sort: "new" });
  const showHs = codes.length > 1;
  const must = alwaysCount(d);
  const byUse = byUseCount(d);
  // 세관장확인 표 묶음(필수 → 용도별 → 그 밖). 0건인 묶음은 제목째 빼고, 묶음 안에서는 원래 순서
  const customsGroups = CUSTOMS_GROUPS.map((g) => ({ key: g.key, title: g.title, rows: d.customs.filter((r) => g.match(r.applies)) })).filter(
    (g) => g.rows.length > 0,
  );
  const rowsOf = (s: "A" | "B" | "C") => d.chem.filter((r) => r.source === s);
  const ghs = ghsView(d.chem); // 유독물 GHS(D): 분류 있는 품목만
  const imdg = imdgLine(d.chem); // 해상 위험물(E): UN 번호 있는 품목만
  const food = foodSpecView(d.chem); // 식품첨가물 기준(F, 60단계): 식품첨가물공전에 있는 품목만
  const msds = rowsOf("B");
  const msdsShown = msds.filter((r) => r.value !== NOT_APPLICABLE);
  const msdsHidden = msds.filter((r) => r.value === NOT_APPLICABLE);

  return (
    <div className="min-w-0 space-y-4">
      {/* 제목 줄 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-ink">
            {item.no}. {item.nameKo}
          </h2>
          <div className="mt-1 flex flex-wrap gap-1">
            {item.custom && <SmallTag className="border border-brand-sky text-brand-sky">추가 품목</SmallTag>}
            {hsMissing(d) && <SmallTag className="border border-brand-navy text-brand-navy">HS 코드 확인 필요</SmallTag>}
            {item.custom && item.note && <span className="text-[13px] text-ink">메모: {item.note}</span>}
          </div>
          {/* 덤핑방지관세(2026-12-04, 28단계): 걸린 규칙이 있을 때만 한 줄씩. 누르면 관련 법령 탭(이 품목으로 거름) */}
          {/* 옆에 무역위원회 조사 진행 현황 바깥 링크(35단계, 조사 내용·날짜는 적지 않음) */}
          {adLines.map((line) => (
            <p key={line} className="mt-1 text-[13.5px] font-semibold text-brand-navy">
              <Link href={viewHref(view, { tab: "laws", item: item.no, page: 1, soon: false })} className="underline-offset-2 hover:underline">
                {line}
              </Link>
              <a href={KTC_INVEST_URL} target="_blank" rel="noopener noreferrer" className="ml-2 text-[12.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline">
                {KTC_INVEST_LABEL} ↗<span className="sr-only"> (새 창에서 열림)</span>
              </a>
            </p>
          ))}
          {/* 관보 무역위원회·덤핑 공고(2026-12-05, 37단계): 반덤핑 줄 아래 가장 최근 공고 한 줄 "공청회 개최 2026-10-15 · 관보 ↗" */}
          {adGazette && (
            <p className="mt-1 text-[13px] text-ink">
              {adGazette.text}
              <span aria-hidden> · </span>
              <a href={adGazette.url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline">
                관보 ↗<span className="sr-only"> (새 창에서 열림)</span>
              </a>
            </p>
          )}
          {/* 해외 법령(캐나다, 2026-12-04): 본문에 이 품목이 나온 법령. 괄호 안은 원문 조각 그대로.
              EU 수입 조치(44단계): "EU: 반덤핑 53.2% (중국산, 2023-04-14~, 회사별 5.6~27.1%)" — 근거 규정이 확인된 것만 원문 링크 */}
          {lawLines.map((l) => (
            <p key={l.text} className="mt-1 text-[13.5px] text-ink">
              <span>{l.text}</span>
              {l.url && (
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="ml-2 text-[12.5px] font-semibold whitespace-nowrap text-brand-sky hover:underline">
                  원문 ↗
                </a>
              )}
            </p>
          ))}
          {/* 추가 품목의 해외 검색 이름(2026-12-04). 근거 글자(항목 번호)는 넘기지 않는다 */}
          {item.custom && item.overseasNames && (
            <div className="mt-1">
              <OverseasNameLine
                d={{
                  en: item.overseasNames.en,
                  zh: item.overseasNames.zh,
                  ja: item.overseasNames.ja,
                  vi: item.overseasNames.vi,
                  de: item.overseasNames.de,
                  sv: item.overseasNames.sv,
                  enAlt: item.overseasNames.enAlt,
                  viAlt: item.overseasNames.viAlt,
                  status: item.overseasNames.status,
                  checkedAt: item.overseasNames.checkedAt,
                }}
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link
            href={changesHref}
            className="rounded-md border border-brand-navy px-2.5 py-1 text-[13px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
          >
            이 품목 변경 내역
          </Link>
          <AlertSwitch itemNo={item.no} alertsEnabled={d.alertsEnabled} mockSend={!isRealSendOn()} />
          {item.custom && <RemoveItemButton itemNo={item.no} nameKo={item.nameKo} />}
        </div>
      </div>

      {/* 정보 4칸 */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        <Info label="CAS">{item.cas}</Info>
        <Info label="HS 10자리">
          {codes.map((c) => (
            <span key={c} className="block">
              {c}
            </span>
          ))}
        </Info>
        <Info label="용도">{item.use}</Info>
        <Info label="마지막 확인">{d.lastSeenAt ? seoulDateTime(d.lastSeenAt) : "아직 확인 전"}</Info>
      </dl>

      {/* 관련 법령 한 줄(2026-12-04): 관련 법령 탭을 이 품목으로 거른 화면(같은 창). N = 그 화면의 묶음 수. 0개면 옅은 글씨 */}
      <p className="text-[13.5px]">
        {laws > 0 ? (
          <Link
            href={viewHref(view, { tab: "laws", itemList: [item.no], item: item.no })}
            className="font-semibold text-brand-sky underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            감시 중인 법령 {laws}건 보기 ↗
          </Link>
        ) : (
          <span className="text-muted">관련 법령 없음</span>
        )}
      </p>

      {/* 숫자 타일 4칸: 세관장확인 수입 시 필수 요건 / 용도별 요건 / 위험물 / 최근 7일. 넓은 화면 한 줄, 중간 2×2, 휴대폰 세로로 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="수입 시 필수 요건" info="용도와 상관없이 수입할 때 필요">
          <CountOrNone n={must} />
        </Tile>
        <Tile label="용도별 요건" info="쓰는 용도에 따라 필요(법령마다 다름)">
          <CountOrNone n={byUse} />
        </Tile>
        <Tile label="위험물">{hazmat ? <span className="text-[20px]">{hazmat}</span> : <span className="text-[20px]">해당 없음</span>}</Tile>
        <Tile label="최근 7일 변경 내역" href={recentHref}>
          {recent}
          <span className="ml-0.5 text-[14px] font-semibold">건</span>
        </Tile>
      </div>

      {/* 세관장확인 */}
      <Box title="세관장확인 (수입요건)">
        {d.customs.length === 0 ? (
          <p className="text-ink">요건 없음</p>
        ) : (
          <>
          {/* 휴대폰 폭: 표 대신 줄마다 세로로 쌓는다(표는 560px 이상이라 390 폭에서 잘려 보였다) */}
          <div className="space-y-3 md:hidden">
            {customsGroups.map((g) => (
              <section key={g.key}>
                <h4 className="rounded bg-canvas px-2 py-1.5 text-[12.5px] font-semibold text-brand-navy">
                  {g.title} {g.rows.length}건
                </h4>
                <ul>
                  {g.rows.map((r, i) => (
                    <li key={i} className="border-b border-line-soft py-2.5 last:border-0">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 font-semibold break-words text-ink">{r.lawName}</span>
                        <span className="shrink-0">
                          <AppliesBadge applies={r.applies} />
                        </span>
                      </div>
                      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px] text-ink">
                        {showHs && (
                          <>
                            <dt className="text-ink/70">HS 코드</dt>
                            <dd className="tabular-nums">{r.hsCode}</dd>
                          </>
                        )}
                        <dt className="text-ink/70">기관</dt>
                        <dd className="break-words">{r.agencyName}</dd>
                        <dt className="text-ink/70">서류</dt>
                        <dd className="break-words">{r.documentName}</dd>
                        <dt className="text-ink/70">적용 시작</dt>
                        <dd className="tabular-nums">{prettyDates(r.startDate)}</dd>
                      </dl>
                      {r.applies === "용도에 따라" && (
                        <div className="mt-1">
                          <UseQuestion lawName={r.lawName} items={[{ no: item.no, nameKo: item.nameKo, use: item.use }]} showLink={false} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="-mx-4 hidden overflow-x-auto px-4 md:block">
            <table className={`w-full border-collapse ${showHs ? "min-w-[680px]" : "min-w-[560px]"}`}>
              <thead>
                <tr className="border-b border-line text-left text-[13px] text-ink">
                  {showHs && <th className="py-1.5 pr-3 font-semibold">HS 코드</th>}
                  <th className="py-1.5 pr-3 font-semibold">법령</th>
                  <th className="py-1.5 pr-3 font-semibold">기관</th>
                  <th className="py-1.5 pr-3 font-semibold">서류</th>
                  <th className="py-1.5 pr-3 font-semibold">적용 시작</th>
                  <th className="py-1.5 font-semibold">적용 여부</th>
                </tr>
              </thead>
              {customsGroups.map((g) => (
              <tbody key={g.key}>
                <tr className="border-b border-line bg-canvas">
                  <th colSpan={showHs ? 6 : 5} scope="colgroup" className="px-2 py-1.5 text-left text-[12.5px] font-semibold text-brand-navy">
                    {g.title} {g.rows.length}건
                  </th>
                </tr>
                {g.rows.map((r, i) => (
                  <tr key={i} className="border-b border-line-soft align-top last:border-0">
                    {showHs && <td className="py-2.5 pr-3 text-ink tabular-nums">{r.hsCode}</td>}
                    <td className="py-2.5 pr-3 font-semibold text-ink">
                      {r.lawName}
                      {/* 용도에 따라: 법령마다 맞는 질문 + 등록된 용도(이미 이 품목 화면이라 링크 없음) */}
                      {r.applies === "용도에 따라" && (
                        <div className="font-normal">
                          <UseQuestion lawName={r.lawName} items={[{ no: item.no, nameKo: item.nameKo, use: item.use }]} showLink={false} />
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-ink">{r.agencyName}</td>
                    <td className="py-2.5 pr-3 text-ink">{r.documentName}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-ink tabular-nums">{prettyDates(r.startDate)}</td>
                    <td className="py-2.5">
                      <AppliesBadge applies={r.applies} />
                    </td>
                  </tr>
                ))}
              </tbody>
              ))}
            </table>
          </div>
          </>
        )}
      </Box>

      {/* 화학물질 정보 · 위험물 나란히. 아래에 유독물 GHS 2줄(분류 있는 품목만)·해상 운송 1줄(UN 번호 있는 품목만), 2026-12-05 42단계 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Box title={SOURCE_INFO.A.label}>
          <Pairs rows={rowsOf("A")} />
          {ghs && (
            <div className="mt-3 border-t border-line-soft pt-2.5 text-[13.5px] text-ink">
              <p>
                <span className="mr-1.5 font-semibold">{SOURCE_INFO.D.label}</span>
                {ghs.headline}
              </p>
              <details className="group mt-1">
                <summary className="cursor-pointer list-none text-[13px] font-semibold text-brand-sky hover:underline">
                  <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">
                    ›
                  </span>
                  공식 분류 {ghs.hazards.length}개
                </summary>
                <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  {ghs.hazards.map(([name, value]) => (
                    <div key={name} className="contents">
                      <dt>{name}</dt>
                      <dd className="font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </div>
          )}
        </Box>
        <Box title={SOURCE_INFO.C.label}>
          <Pairs rows={rowsOf("C")} />
          {imdg && <p className="mt-3 border-t border-line-soft pt-2.5 text-[13.5px] text-ink">{imdg}</p>}
        </Box>
      </div>

      {/* 식품첨가물 기준(60단계): 식품첨가물로 쓸 때의 기준규격. 처음 6줄, 나머지는 펼침. 공전에 없는 품목은 칸 없음 */}
      {food && (
        <Box title="식품첨가물 기준">
          <p className="mb-2 text-[13px] text-muted">식품첨가물로 쓸 때의 기준입니다(공전 이름: {food.names}).</p>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-[13.5px] text-ink sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {food.rows.slice(0, 6).map(([name, value]) => (
              <div key={name} className="contents">
                <dt>{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {food.rows.length > 6 && (
            <details className="group mt-1">
              <summary className="cursor-pointer list-none text-[13px] font-semibold text-brand-sky hover:underline">
                <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">
                  ›
                </span>
                기준 {food.rows.length - 6}개 더 보기
              </summary>
              <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 text-[13.5px] text-ink sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {food.rows.slice(6).map(([name, value]) => (
                  <div key={name} className="contents">
                    <dt>{name}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          <p className="mt-2 text-[12px] text-muted">출처: {SOURCE_INFO.F.name}</p>
        </Box>
      )}

      {/* MSDS 법적 규제: 해당하는 것만, 해당 없음은 누르면 펼침 */}
      <Box title={`${SOURCE_INFO.B.short} 법적 규제 (안전보건공단)`}>
        {msds.length === 0 ? (
          <p className="text-ink">저장된 값 없음</p>
        ) : (
          <>
            <Pairs rows={msdsShown} />
            {msdsHidden.length > 0 && (
              <details className="group mt-2">
                <summary className="cursor-pointer list-none text-[13px] font-semibold text-brand-sky hover:underline">
                  <span aria-hidden className="mr-1 inline-block transition-transform group-open:rotate-90">
                    ›
                  </span>
                  해당 없음 {msdsHidden.length}개 항목
                </summary>
                <div className="mt-1.5">
                  <Pairs rows={msdsHidden} />
                </div>
              </details>
            )}
          </>
        )}
      </Box>

      <ItemSettingsPanel slots={d.slots} log={d.log} />
    </div>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="bg-canvas px-4 py-2.5">
      <dt className="text-[12.5px] text-ink">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * 요약 카드 한 칸: 이름(+ 설명이 있으면 옆에 (i)) / 건수나 "없음"만.
 * 설명 줄을 본문 아래에 두면 "없음"과 붙어 "없음인데 필요"로 읽혀(2026-12-03 피드백) 이름 옆 (i)(info-tip.tsx)로 옮겼다.
 */
function Tile({ label, info, children, href }: { label: string; info?: string; children: React.ReactNode; href?: string }) {
  const body = (
    <>
      <p className="flex items-center text-[13px] font-semibold text-ink">
        {label}
        {info && <InfoTip label={label} text={info} />}
      </p>
      <p className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em] text-ink">{children}</p>
    </>
  );
  const cls = "block rounded-xl border border-line bg-white px-4 py-3";
  return href ? (
    <Link href={href} className={`${cls} hover:border-brand-sky`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** 숫자 타일 값: N건, 0이면 "없음"(위험물 "해당 없음"과 같은 크기) */
function CountOrNone({ n }: { n: number }) {
  return n > 0 ? (
    <>
      {n}
      <span className="ml-0.5 text-[14px] font-semibold">건</span>
    </>
  ) : (
    <span className="text-[20px]">없음</span>
  );
}

/** 왼쪽 항목 이름(보통 굵기) / 오른쪽 값(굵게) 두 칸 */
function Pairs({ rows }: { rows: ItemDetail["chem"] }) {
  if (rows.length === 0) return <p className="text-ink">저장된 값 없음</p>;
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {rows.map((r, i) => (
        <div key={i} className="contents">
          <dt className="text-ink">{r.category || "-"}</dt>
          <dd className="font-semibold text-ink">
            {r.value}
            {r.noticeInfo && <span className="block text-[13px] font-normal text-ink">{r.noticeInfo}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
