import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { NOT_APPLICABLE } from "../_lib/chem-baseline";
import { SOURCE_INFO } from "../_lib/change-words";
import type { ItemDetail } from "../_lib/screen-data";
import { AddItemForm } from "./add-item-form";
import { AppliesBadge } from "./applies-badge";
import { ItemSelect } from "./item-select";
import { ItemsGrid } from "./items-grid";
import { AlertSwitch, ItemSettingsPanel } from "./item-settings-panel";
import { RemoveItemButton } from "./remove-item-button";
import { prettyDates, seoulDateTime, viewHref } from "./view";
import type { ViewState } from "./view";

// 품목별 현재 규제 탭. 화면만 그린다(자료는 screen-data.ts loadItemDetails, 바꾸지 않음).
// 위 줄: 검색 칸(품명·CAS·HS 코드) + [찾기], 보기 전환 [목록] [한눈에 보기](?view=grid), 오른쪽 끝 [+ 품목 추가](add-item-form.tsx, 동작 그대로).
// 목록 보기: 왼쪽 품목 목록(링크, 키보드로 고름, 높이는 오른쪽 상세 아래 끝에 맞춤(최소 480px), 그 안에서만 스크롤) + 오른쪽 상세. 고른 품목은 주소 ?item=번호(없거나 검색 결과에 없으면 첫 품목,
//   검색 결과가 1개면 그 품목). 바뀐 내역 탭의 ?item=과 같은 값이라 탭을 오가도 유지된다(view.ts viewHref). 휴대폰 폭은 목록 대신 품목 선택 상자.
// 한눈에 보기: 품목 × 법령 표(items-grid.tsx).

/** 세관장확인 적용 여부 중 '항상' 줄 수(목록 오른쪽 "필수 요건 N건" 배지) */
const alwaysCount = (d: ItemDetail) => d.customs.filter((r) => r.applies === "항상").length;
/** 세관장확인 적용 여부 중 '용도에 따라' 줄 수(필수 요건이 없을 때 "용도별 요건 N건" 배지) */
const byUseCount = (d: ItemDetail) => d.customs.filter((r) => r.applies === "용도에 따라").length;

/** 목록 위 한 줄 설명과 배지 마우스 올림 글(같은 말을 쓴다) */
const MUST_HINT = "용도와 상관없이 수입할 때 꼭 필요한 요건입니다";
const BY_USE_HINT = "식품·의약품 등으로 쓸 때만 필요한 요건입니다";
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
}: {
  details: ItemDetail[];
  view: ViewState;
  uses: ("미확인" | "공업" | "식품" | "의약" | "사료")[]; // 용도 선택지(custom-items.ts ITEM_USES)
  recentCounts: Map<number, number>; // 품목별 최근 7일 바뀐 내역 줄 수(요약 카드와 같은 기준)
}) {
  const selected = details.find((d) => d.item.no === view.item) ?? details[0] ?? null;
  const toggle = (grid: boolean, label: string) => {
    const on = (view.itemsView === "grid") === grid;
    return (
      <Link
        href={viewHref(view, { itemsView: grid ? "grid" : "list" })}
        aria-current={on ? "true" : undefined}
        className={`px-3 py-1.5 text-[13.5px] font-semibold ${grid ? "border-l border-line" : ""} ${
          on ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-ink"
        } ${grid ? "rounded-r-md" : "rounded-l-md"}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <Panel>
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
        <p className="mb-3 text-[13px] text-muted">
          <b className="text-ink">HS 코드 확인 필요</b> 품목만 보는 중 ·{" "}
          <Link href={viewHref(view, { hsIssues: false })} className="text-brand-sky hover:underline">
            모두 보기
          </Link>
        </p>
      )}

      {details.length === 0 ? (
        <p className="py-10 text-center text-[14px] text-muted">
          {view.hsIssues ? "HS 코드 확인이 필요한 품목이 없습니다." : <>&ldquo;{view.q}&rdquo;에 맞는 품목이 없습니다.</>}
        </p>
      ) : view.itemsView === "grid" ? (
        <ItemsGrid details={details} view={view} recentCounts={recentCounts} />
      ) : (
        <div className="grid gap-4 md:grid-cols-[330px_minmax(0,1fr)]">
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
          {/* 왼쪽 품목 목록: 높이는 오른쪽 상세(접힌 "조회 설정·기록" 상자까지)의 아래 끝에 맞춘다(같은 grid 줄로 늘어나는 겉 상자 + 안쪽 absolute).
              상세가 짧아도 최소 480px. 목록은 그 높이 안에서만 스크롤 */}
          <div className="relative hidden md:block md:min-h-[480px]">
          <nav aria-label="품목 목록" className="absolute inset-0 overflow-y-auto rounded-xl border border-line">
            {/* 배지 뜻 한 줄(목록을 내려도 보이게 위에 붙여 둔다) */}
            <p className="sticky top-0 z-10 border-b border-line bg-canvas px-3 py-1.5 text-[12px] leading-snug text-ink">
              <b>필수 요건</b> = 용도와 상관없이 필요 / <b>용도별 요건</b> = 식품·의약품 등으로 쓸 때만 필요
            </p>
            <ul className="divide-y divide-line-soft">
              {details.map((d) => {
                const on = selected?.item.no === d.item.no;
                const always = alwaysCount(d);
                const byUse = byUseCount(d);
                return (
                  <li key={d.item.no}>
                    <Link
                      href={viewHref(view, { item: d.item.no })}
                      scroll={false}
                      aria-current={on ? "true" : undefined}
                      className={`flex items-start gap-2 border-l-4 px-3 py-2.5 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand-sky ${
                        on ? "border-brand-navy bg-brand-sky-pale" : "border-transparent"
                      }`}
                    >
                      <span className="w-6 shrink-0 pt-0.5 text-right text-[12.5px] text-muted tabular-nums">{d.item.no}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] leading-snug font-bold text-ink">{d.item.nameKo}</span>
                        <span className="block text-[13px] text-muted tabular-nums">CAS {d.item.cas}</span>
                        <span className="mt-0.5 flex flex-wrap gap-1">
                          {d.item.custom && <SmallTag className="border border-brand-sky text-brand-sky">추가 품목</SmallTag>}
                          {!d.alertsEnabled && <SmallTag className="bg-line-soft text-muted">알림 꺼짐</SmallTag>}
                          {hsMissing(d) && <SmallTag className="border border-brand-navy text-brand-navy">HS 코드 확인 필요</SmallTag>}
                        </span>
                      </span>
                      {/* 필수 요건(세관장확인 '항상')은 채운 남색, 용도별 요건('용도에 따라')은 옅은 테두리. 둘 다 있으면 둘 다(오른쪽에 위아래로), 둘 다 없으면 배지 없음 */}
                      {(always > 0 || byUse > 0) && (
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          {always > 0 && (
                            <span className="rounded-full bg-brand-navy px-2 py-0.5 text-[11.5px] font-bold whitespace-nowrap text-white" title={MUST_HINT}>
                              필수 요건 {always}건
                            </span>
                          )}
                          {byUse > 0 && (
                            <span
                              className="rounded-full border border-brand-navy/30 bg-white px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap text-ink"
                              title={BY_USE_HINT}
                            >
                              용도별 요건 {byUse}건
                            </span>
                          )}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          </div>
          {/* 오른쪽 상세 */}
          {selected && <ItemDetailView d={selected} view={view} recent={recentCounts.get(selected.item.no) ?? 0} />}
        </div>
      )}
    </Panel>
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
        <h3 className="text-[14px] font-bold text-brand-navy">{title}</h3>
        {right}
      </div>
      <div className="px-4 py-3 text-[14px]">{children}</div>
    </section>
  );
}

function ItemDetailView({ d, view, recent }: { d: ItemDetail; view: ViewState; recent: number }) {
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
  const rowsOf = (s: "A" | "B" | "C") => d.chem.filter((r) => r.source === s);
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
            {item.custom && item.note && <span className="text-[13px] text-muted">메모: {item.note}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link
            href={changesHref}
            className="rounded-md border border-brand-navy px-2.5 py-1 text-[13px] font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
          >
            이 품목 바뀐 내역
          </Link>
          <AlertSwitch itemNo={item.no} alertsEnabled={d.alertsEnabled} />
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

      {/* 숫자 타일 3칸 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile label="세관장확인 수입요건">
          {d.customs.length}
          <span className="ml-0.5 text-[14px] font-semibold text-muted">건</span>
        </Tile>
        <Tile label="위험물">
          {hazmat ? <span className="text-[20px]">{hazmat}</span> : <span className="text-[20px] text-muted">해당 없음</span>}
        </Tile>
        <Tile label="최근 7일 바뀐 내역" href={recentHref}>
          {recent}
          <span className="ml-0.5 text-[14px] font-semibold text-muted">건</span>
        </Tile>
      </div>

      {/* 세관장확인 */}
      <Box title="세관장확인 (수입요건)">
        {d.customs.length === 0 ? (
          <p className="text-muted">요건 없음</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className={`w-full border-collapse ${showHs ? "min-w-[680px]" : "min-w-[560px]"}`}>
              <thead>
                <tr className="border-b border-line text-left text-[13px] text-muted">
                  {showHs && <th className="py-1.5 pr-3 font-semibold">HS 코드</th>}
                  <th className="py-1.5 pr-3 font-semibold">법령</th>
                  <th className="py-1.5 pr-3 font-semibold">기관</th>
                  <th className="py-1.5 pr-3 font-semibold">서류</th>
                  <th className="py-1.5 pr-3 font-semibold">적용 시작</th>
                  <th className="py-1.5 font-semibold">적용 여부</th>
                </tr>
              </thead>
              <tbody>
                {d.customs.map((r, i) => (
                  <tr key={i} className="border-b border-line-soft align-top last:border-0">
                    {showHs && <td className="py-2.5 pr-3 text-ink tabular-nums">{r.hsCode}</td>}
                    <td className="py-2.5 pr-3 font-bold text-ink">{r.lawName}</td>
                    <td className="py-2.5 pr-3 text-ink">{r.agencyName}</td>
                    <td className="py-2.5 pr-3 text-ink">{r.documentName}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-ink tabular-nums">{prettyDates(r.startDate)}</td>
                    <td className="py-2.5">
                      <AppliesBadge applies={r.applies} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>

      {/* 화학물질 정보 · 위험물 나란히 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Box title={SOURCE_INFO.A.label}>
          <Pairs rows={rowsOf("A")} />
        </Box>
        <Box title={SOURCE_INFO.C.label}>
          <Pairs rows={rowsOf("C")} />
        </Box>
      </div>

      {/* MSDS 법적 규제: 해당하는 것만, 해당 없음은 누르면 펼침 */}
      <Box title={`${SOURCE_INFO.B.short} 법적 규제 (안전보건공단)`}>
        {msds.length === 0 ? (
          <p className="text-muted">저장된 값 없음</p>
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
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-bold text-ink tabular-nums">{children}</dd>
    </div>
  );
}

function Tile({ label, children, href }: { label: string; children: React.ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-[13px] font-semibold text-muted">{label}</p>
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

/** 왼쪽 항목 이름(muted) / 오른쪽 값(굵게) 두 칸 */
function Pairs({ rows }: { rows: ItemDetail["chem"] }) {
  if (rows.length === 0) return <p className="text-muted">저장된 값 없음</p>;
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {rows.map((r, i) => (
        <div key={i} className="contents">
          <dt className="text-muted">{r.category || "-"}</dt>
          <dd className="font-bold text-ink">
            {r.value}
            {r.noticeInfo && <span className="block text-[13px] font-normal text-muted">{r.noticeInfo}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
