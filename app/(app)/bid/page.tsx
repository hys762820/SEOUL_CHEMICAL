import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { AlertPanel } from "./_components/alert-panel";
import { KindBadge, SampleNotice } from "./_components/badges";
import { ItemPicker } from "./_components/item-picker";
import { NoticeSidePanel, SIDE_TABS, type SideTab } from "./_components/notice-side-panel";
import { lastPageOf, PAGE_SIZE, Pager, parsePage } from "./_components/pager";
import { ReviewSelect } from "./_components/review-controls";
import { listUnreadAlerts } from "./_lib/alerts";
import { daysUntil, formatDday, formatNumber, formatWon, isReviewStatus, REVIEW_STATUSES } from "./_lib/format";
import { formatCollectedAt, formatDate, formatDateTime } from "@/lib/shared/date-format";
import { getNoticeTonPrice } from "./_lib/price";
import { countByStatus, currentSource, getLastRuns, listItems, listNotices, toPriceInput, type NoticeFilter, type NoticeRow } from "./_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** 한 번에 고를 수 있는 품목 수와 목록에 받아 오는 공고 수(이것을 PAGE_SIZE 씩 나눠 쪽으로 보여 준다) */
const MAX_ITEMS = 20;
const LIST_LIMIT = 300;

/**
 * 품목을 여러 개 골랐으면 품목마다 읽어 한 목록으로 합친다. 하나 이하면 그대로 읽는다.
 * 정렬은 listNotices 와 같다(마감순: 마감 전만 볼 때는 가까운 순, 마감된 것도 볼 때는 늦은 순 / 게시순: 최근에 게시된 순).
 */
async function listNoticesOfItems(filter: Omit<NoticeFilter, "itemId">, itemIds: number[], now: Date): Promise<NoticeRow[]> {
  if (itemIds.length <= 1) return listNotices({ ...filter, itemId: itemIds[0] }, now);
  const lists = await Promise.all(itemIds.map((itemId) => listNotices({ ...filter, itemId }, now)));
  if (filter.sort === "posted") {
    const posted = (row: NoticeRow) => (row.notice_at ? Date.parse(row.notice_at) : -Infinity);
    return lists
      .flat()
      .sort((a, b) => posted(b) - posted(a))
      .slice(0, LIST_LIMIT);
  }
  const time = (row: NoticeRow) => (row.bid_close_at ? Date.parse(row.bid_close_at) : Infinity);
  const rows = lists.flat().sort((a, b) => time(a) - time(b));
  return (filter.includeClosed ? rows.reverse() : rows).slice(0, LIST_LIMIT);
}

/** "3시간 전", "2일 전". 게시순으로 볼 때 게시 시각 옆에 붙인다. */
function ago(at: string, now: Date): string {
  const hours = Math.max(0, Math.round((now.getTime() - Date.parse(at)) / 3_600_000));
  if (hours < 1) return "방금";
  return hours < 24 ? `${hours}시간 전` : `${Math.round(hours / 24)}일 전`;
}

export default function BidPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const now = new Date();

  const status = one(params.status);
  // 품목은 "3,5"처럼 쉼표로 여러 개를 받는다.
  const itemIds = [...new Set(one(params.item).split(",").map(Number))].filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_ITEMS);
  const itemText = itemIds.join(",");
  const keyword = one(params.q);
  const includeClosed = one(params.closed) === "1";
  const sort = one(params.sort) === "posted" ? ("posted" as const) : ("close" as const);
  const filter = { status: isReviewStatus(status) ? status : undefined, keyword: keyword || undefined, includeClosed, sort };
  const sideTab: SideTab = SIDE_TABS.find((t) => t.value === one(params.tab))?.value ?? "info";

  const [items, notices, counts, runs, alerts] = await Promise.all([listItems(), listNoticesOfItems(filter, itemIds, now), countByStatus(now), getLastRuns(), listUnreadAlerts()]);
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  // 받아 온 공고를 PAGE_SIZE 씩 나눠 지금 쪽만 보여 준다.
  const page = parsePage(one(params.p), lastPageOf(notices.length));
  const pageRows = notices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // 옆 패널에 보여 줄 공고. 고른 것이 이 쪽에 없으면 이 쪽 첫 줄을 보여 준다.
  const selected = pageRows.find((notice) => notice.id === Number(one(params.sel))) ?? pageRows[0] ?? null;

  // 지금 걸린 조건을 유지한 채 하나만 바꾼 주소. 쪽 번호는 공고를 고르거나 옆 패널 탭을 바꿀 때만 유지하고, 조건을 바꾸면 첫 쪽으로 돌아간다.
  const href = (change: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const keepPage = Object.keys(change).every((key) => key === "sel" || key === "tab" || key === "p");
    const merged = {
      p: keepPage && page > 1 ? String(page) : undefined,
      status: filter.status,
      item: itemText || undefined,
      q: keyword || undefined,
      closed: includeClosed ? "1" : undefined,
      sort: sort === "posted" ? sort : undefined,
      sel: selected ? String(selected.id) : undefined,
      tab: sideTab === "info" ? undefined : sideTab,
      ...change,
    };
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    const query = next.toString();
    return query ? `/bid?${query}` : "/bid";
  };
  const sortTab = (active: boolean) => `flex h-full items-center px-2.5 text-body whitespace-nowrap ${active ? "bg-brand-sky-pale font-bold text-brand-navy" : "bg-white font-semibold text-muted hover:text-brand-navy"}`;
  // 마감·취소된 공고까지 볼 때는 건수를 세지 않으므로 보여 주지 않는다.
  const statusOptions = [
    { value: "", label: "전체", count: includeClosed ? null : total },
    ...REVIEW_STATUSES.map((s) => ({ value: s.value, label: s.label, count: includeClosed ? null : (counts[s.value] ?? 0) })),
  ];

  // 거르기 줄. 좁은 화면에서는 목록 상자 윗줄에, 넓은 화면에서는 표 머리 안에 넣어 표 머리와 함께 위에 붙인다.
  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <ItemPicker
        key={`${itemText}-${filter.status ?? "all"}-${includeClosed}`}
        items={items.map((item) => ({ id: item.id, name: item.name }))} selected={itemIds} includeClosed={includeClosed} baseQuery={href({ item: undefined, closed: undefined, status: undefined }).replace(/^\/bid\??/, "")}
        statuses={{ options: statusOptions, selected: filter.status ?? "" }}
      />
      <form action="/bid" className="flex items-center gap-2">
        {filter.status && <input type="hidden" name="status" value={filter.status} />}
        {includeClosed && <input type="hidden" name="closed" value="1" />}
        {itemText && <input type="hidden" name="item" value={itemText} />}
        {sort === "posted" && <input type="hidden" name="sort" value="posted" />}
        <input type="search" name="q" defaultValue={keyword} placeholder="공고명 검색" aria-label="공고명 검색" className="h-8 w-44 rounded-md border border-line bg-white px-2 text-body text-ink" />
        <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-body font-bold text-brand-navy hover:bg-brand-sky-pale">
          찾기
        </button>
      </form>
      <div className="ml-auto flex items-center gap-2">
        <span className="text-sub font-semibold text-faint">정렬</span>
        <div role="group" aria-label="정렬" className="flex h-8 divide-x divide-line overflow-hidden rounded-md border border-line">
          <Link href={href({ sort: undefined })} scroll={false} prefetch={false} aria-current={sort === "close" ? "true" : undefined} className={sortTab(sort === "close")}>
            마감 임박순
          </Link>
          <Link href={href({ sort: "posted" })} scroll={false} prefetch={false} aria-current={sort === "posted" ? "true" : undefined} className={sortTab(sort === "posted")}>
            최근 게시순
          </Link>
        </div>
      </div>
    </div>
  );

  // 넓은 화면(1500px 이상): 왼쪽 목록은 창 스크롤을 따르고, 거르기 줄과 표 머리는 위 메뉴(4rem)에서 12px 떨어져 붙는다(오른쪽 상세와 같은 높이).
  // 오른쪽 상세는 창에 붙어서 따로 스크롤된다.
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-title leading-tight font-extrabold tracking-[-0.035em] text-ink">입찰 공고</h1>
        {/* '지금 수집' 단추는 2026-12-12 없앴다. 매시 정각 자동 수집이 매번 지난 7일 치를 다시 훑는다 */}
        <p className="text-sub text-faint" title={`수집 품목: ${items.length ? items.map((item) => item.name).join(", ") : "없음"}`}>
          {runs.lastSuccessAt ? formatCollectedAt(runs.lastSuccessAt) : "아직 수집한 적이 없습니다"} · 매시 정각 자동 수집
        </p>
        {runs.last && !runs.last.success && <p className="w-full text-body font-semibold text-red-700">마지막 수집이 실패했습니다: {runs.last.error}</p>}
      </div>
      {currentSource() === "sample" && <SampleNotice />}
      <AlertPanel rows={alerts.rows} total={alerts.total} />

      <div className="items-start gap-4 min-[1500px]:grid min-[1500px]:grid-cols-[minmax(0,1fr)_400px] min-[1700px]:grid-cols-[minmax(0,1fr)_460px]">
        <section aria-label="공고 목록" className="mb-4 min-w-0 rounded-card shadow-card border border-line bg-white min-[1500px]:mb-0">
          <div className={`border-b border-line px-4 py-2.5 ${notices.length > 0 ? "min-[1500px]:hidden" : ""}`}>{filters}</div>

        {notices.length === 0 ? (
          <p className="px-5 py-10 text-center text-muted">조건에 맞는 공고가 없습니다. 조건을 바꿔 보세요. 새 공고는 매시 정각에 들어옵니다.</p>
        ) : (
          <div className="overflow-x-auto rounded-b-xl px-3 pb-2 min-[1500px]:overflow-visible min-[1500px]:px-0">
            <table className="w-full min-w-[900px] border-collapse text-body min-[1500px]:min-w-0 min-[1500px]:[&_tr>*:first-child]:pl-4 min-[1500px]:[&_tr>*:last-child]:pr-4">
              <thead className="min-[1500px]:sticky min-[1500px]:top-[76px] min-[1500px]:z-[3]">
                <tr className="hidden min-[1500px]:table-row">
                  {/* before: 위 메뉴와의 12px 사이와 둥근 귀퉁이 뒤를 바탕색으로 가려, 뒤로 지나가는 공고 줄이 비치지 않게 한다.
                      after: 가린 자리에 상자의 윗선과 둥근 모서리를 다시 그린다. */}
                  <th
                    colSpan={7}
                    className="relative rounded-t-[11px] bg-white px-4 py-2.5 text-left font-normal shadow-[inset_0_-1px_0_var(--color-line)] before:absolute before:-inset-x-px before:-top-[13px] before:-z-10 before:h-[25px] before:bg-canvas before:content-[''] after:absolute after:-inset-x-px after:-top-px after:-z-10 after:h-[13px] after:rounded-t-xl after:border after:border-b-0 after:border-line after:bg-white after:content-['']"
                  >
                    {filters}
                  </th>
                </tr>
                <tr className="text-left text-sub text-faint [&>th]:bg-white [&>th]:shadow-[inset_0_-1px_0_var(--color-line)]">
                  {/* 지금 정렬 기준인 열에 화살표를 붙인다. */}
                  <th className="px-2 py-2 font-semibold whitespace-nowrap" aria-sort={sort === "close" ? (includeClosed ? "descending" : "ascending") : undefined}>
                    마감{sort === "close" && <span className="ml-1 font-bold text-brand-navy">{includeClosed ? "▼" : "▲"}</span>}
                  </th>
                  <th className="px-2 py-2 font-semibold">
                    공고명{sort === "posted" && <span className="ml-1.5 font-bold text-brand-navy">게시 ▼</span>}
                  </th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 text-right font-semibold">수량</th>
                  <th className="px-2 py-2 text-right font-semibold">배정예산</th>
                  <th className="px-2 py-2 text-right font-semibold">
                    {/* 칸이 좁으면 두 덩어리가 한 줄씩 나뉜다. */}
                    <span className="inline-block">추정 톤당 단가</span>
                    <span className="inline-block">(부가세 제외)</span>
                  </th>
                  <th className="px-2 py-2 font-semibold">검토 상태</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((notice) => {
                  const price = getNoticeTonPrice(toPriceInput(notice));
                  const days = daysUntil(notice.bid_close_at, now);
                  const closing = days !== null && days >= 0 && days <= 2;
                  return (
                    <tr key={notice.id} className={`border-b border-line-soft align-top ${notice.id === selected?.id ? "min-[1500px]:bg-brand-sky-pale" : ""}`}>
                      <td className={`px-2 py-2.5 whitespace-nowrap ${notice.id === selected?.id ? "min-[1500px]:shadow-[inset_3px_0_0_var(--color-brand-navy)]" : ""}`}>
                        <div className={closing ? "font-bold text-red-700" : "font-semibold text-ink"}>{formatDday(days)}</div>
                        <div className="text-sub text-faint">{formatDate(notice.bid_close_at)}</div>
                      </td>
                      <td className="px-2 py-2.5 [overflow-wrap:anywhere]">
                        {/* 표시(변경, 취소 등)는 제목과 같은 줄에 붙이고, 제목이 길면 표시 옆에서부터 줄이 넘어간다. */}
                        <div className="[&>span]:mr-1.5 [&>span]:align-[1px]">
                          <KindBadge kind={notice.notice_kind} />
                          {/* 넓은 화면에서는 옆 패널에 띄우고, 좁은 화면에서는 상세 화면으로 간다. */}
                          <Link href={href({ sel: String(notice.id) })} scroll={false} prefetch={false} aria-current={notice.id === selected?.id ? "true" : undefined} className="hidden font-semibold text-brand-navy hover:underline min-[1500px]:inline">
                            {notice.notice_name}
                          </Link>
                          <Link href={`/bid/detail?id=${notice.id}`} className="font-semibold text-brand-navy hover:underline min-[1500px]:hidden">
                            {notice.notice_name}
                          </Link>
                        </div>
                        <div className="mt-0.5 text-sub text-faint">
                          {notice.notice_no}-{notice.notice_ord} · {notice.item_name ?? "품목 없음"} · {notice.contract_method ?? "-"}
                          {/* 게시순으로 볼 때만 게시 시각을 붙이고, 24시간 안에 올라온 공고는 진하게 보여 준다. */}
                          {sort === "posted" && notice.notice_at && (
                            <>
                              {" · "}
                              <span className={now.getTime() - Date.parse(notice.notice_at) < 86_400_000 ? "font-bold text-brand-navy" : undefined}>
                                게시 {formatDateTime(notice.notice_at)} ({ago(notice.notice_at, now)})
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-muted [overflow-wrap:anywhere]">{notice.demand_inst_name ?? "-"}</td>
                      {/* 단위가 "1,000kg/포대(시방서 참조)"처럼 길면 단위만 줄을 바꿔, 이 칸이 다른 칸을 밀어내지 않게 한다. 짧은 단위는 숫자와 한 줄에 둔다. */}
                      <td className={`px-2 py-2.5 text-right text-ink ${(notice.unit ?? "").length <= 8 ? "whitespace-nowrap" : ""}`}>
                        <span className="whitespace-nowrap">{formatNumber(notice.quantity, 2)}</span> <span className="inline-block max-w-[120px] align-top break-words">{notice.unit ?? ""}</span>
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatWon(notice.budget_amount)}</td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        {notice.item_count > 1 ? (
                          <span className="text-faint">품목 {notice.item_count}개</span>
                        ) : price.withoutVat === null ? (
                          <span className="text-faint">공고서 확인</span>
                        ) : (
                          <span className="font-semibold text-ink">{formatWon(price.withoutVat)}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <ReviewSelect key={`${notice.id}-${notice.review_status}`} id={notice.id} status={notice.review_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-1 pb-1 min-[1500px]:px-4">
              <Pager
                page={page}
                total={notices.length}
                shown={pageRows.length}
                href={(to) => href({ p: to > 1 ? String(to) : undefined, sel: undefined })}
                cap={notices.length >= LIST_LIMIT ? `앞 ${LIST_LIMIT}건까지만 넘겨 볼 수 있습니다. 품목이나 공고명으로 좁혀 주세요.` : undefined}
              />
            </div>
          </div>
        )}
        </section>

        {selected && (
          <Suspense fallback={<aside className="sticky top-[76px] hidden h-[calc(100vh-100px)] rounded-card shadow-card border border-line bg-white px-[18px] py-10 text-center text-body text-faint min-[1500px]:block">불러오는 중…</aside>}>
            <NoticeSidePanel
              notice={selected}
              tab={sideTab}
              now={now}
              tabHref={(value) => href({ tab: value === "info" ? undefined : value })}
            />
          </Suspense>
        )}
      </div>
    </>
  );
}
