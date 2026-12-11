import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../_components/badges";
import { ItemPicker } from "../_components/item-picker";
import { formatNumber, formatRate, formatWon } from "../_lib/format";
import { formatCollectedAt, formatDate } from "@/lib/shared/date-format";
import { parseItemIds } from "../_lib/item-param";
import { bidPriceInput } from "../_lib/notice-items";
import { ownBizNo } from "../_lib/own-company";
import { getBidTonPrice, isUnitAmount } from "../_lib/price";
import { countResultsByItem, currentSource, getLastRuns, listBidsOfCompany, listItems, listResults, recentResultIds, RESULT_LIST_LIMIT, toPriceInput, type RankRow, type ResultWithNotice } from "../_lib/queries";
import { PAGER_CURRENT, PAGER_DISABLED, PAGER_IDLE, PAGER_ROW } from "@/lib/shared/pager";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidResultPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** 넘겨 볼 수 있는 쪽 수. 품목을 여러 개 고르면 품목마다 앞에서부터 읽어 합치므로 더 적다(한 번에 1,000줄까지 읽는다). */
const MAX_PAGE = 50;
const MAX_PAGE_MULTI = 4;

/**
 * 품목을 여러 개 골랐으면 품목마다 읽어 한 목록으로 합친다. 하나 이하면 그대로 읽는다(0개는 전체).
 * 정렬은 listResults 와 같다(최근에 개찰한 순). page 는 1부터 세고, more 는 다음 쪽이 있는지다.
 */
async function listResultsOfItems(
  itemIds: number[],
  keyword: string,
  awardedOnly: boolean,
  page: number,
  resultIds?: number[],
): Promise<{ rows: ResultWithNotice[]; keywordCut: boolean; more: boolean }> {
  const base = { keyword: keyword || undefined, resultIds, awardedOnly };
  const start = (page - 1) * RESULT_LIST_LIMIT;
  if (itemIds.length <= 1) {
    // 다음 쪽이 있는지 보려고 한 줄 더 읽는다.
    const { rows, keywordCut } = await listResults({ ...base, itemId: itemIds[0], offset: start, limit: RESULT_LIST_LIMIT + 1 });
    return { rows: rows.slice(0, RESULT_LIST_LIMIT), keywordCut, more: rows.length > RESULT_LIST_LIMIT };
  }
  const lists = await Promise.all(itemIds.map((itemId) => listResults({ ...base, itemId, limit: start + RESULT_LIST_LIMIT + 1 })));
  const opened = (row: ResultWithNotice) => (row.result.opened_at ? Date.parse(row.result.opened_at) : -Infinity);
  const seen = new Set<number>();
  const merged = lists
    .flatMap((list) => list.rows)
    .filter((row) => (seen.has(row.result.id) ? false : (seen.add(row.result.id), true)))
    .sort((a, b) => opened(b) - opened(a) || b.result.id - a.result.id);
  return { rows: merged.slice(start, start + RESULT_LIST_LIMIT), keywordCut: lists.some((list) => list.keywordCut), more: merged.length > start + RESULT_LIST_LIMIT };
}

/** 총액이 아니라 단가로 낸 금액에 다는 딱지 */
function UnitTag() {
  return <span title="총액이 아니라 단가로 낸 금액입니다" className="ml-1 rounded border border-line bg-canvas px-1 py-px text-sub font-bold text-muted whitespace-nowrap">단가 투찰</span>;
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const items = await listItems();
  const itemIds = parseItemIds(
    one(params.item),
    items.map((item) => item.id),
  );
  const itemText = itemIds.join(",");
  const keyword = one(params.q).slice(0, 40);
  // 우리 회사를 지정했으면(BID_OWN_BIZ_NO) 우리 투찰을 줄마다 보여 주고, 참여한 개찰만 골라 볼 수 있다.
  const own = ownBizNo();
  const ownBids: Map<number, RankRow> = own ? await listBidsOfCompany(own) : new Map();
  const mineOnly = own !== null && one(params.mine) === "1";
  // 낙찰자가 정해진 개찰만 본다(유찰과 낙찰자 미정을 뺀다).
  const awardedOnly = one(params.won) === "1";
  const maxPage = itemIds.length > 1 ? MAX_PAGE_MULTI : MAX_PAGE;
  const page = Math.min(Math.max(Math.floor(Number(one(params.p))) || 1, 1), maxPage);
  const [{ rows, keywordCut, more }, runs, counts] = await Promise.all([
    listResultsOfItems(itemIds, keyword, awardedOnly, page, mineOnly ? recentResultIds(ownBids.keys()) : undefined),
    getLastRuns(),
    countResultsByItem(items.map((item) => item.id)),
  ]);

  const filtered = itemIds.length > 0 || keyword !== "" || mineOnly || awardedOnly;
  // 거르는 조건을 바꾸면 첫 쪽으로 돌아간다.
  const query = (mine: boolean, won: boolean, toPage = 1) => {
    const next = new URLSearchParams();
    if (itemText) next.set("item", itemText);
    if (keyword) next.set("q", keyword);
    if (mine) next.set("mine", "1");
    if (won) next.set("won", "1");
    if (toPage > 1) next.set("p", String(toPage));
    const text = next.toString();
    return text ? `/bid/result?${text}` : "/bid/result";
  };

  return (
    <>
      <PageHead title="개찰 결과" note={runs.lastSuccessAt ? formatCollectedAt(runs.lastSuccessAt) : "아직 수집한 적이 없습니다"} />
      {currentSource() === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemPicker
            key={`${itemText}-${awardedOnly}-${mineOnly}`}
            path="/bid/result"
            items={items.map((item) => ({ id: item.id, name: item.name }))}
            selected={itemIds}
            counts={Object.fromEntries(counts.byItem)}
            baseQuery={new URLSearchParams(keyword ? { q: keyword } : {}).toString()}
            toggles={{
              title: "조건",
              options: [
                { key: "won", label: "낙찰된 공고", checked: awardedOnly },
                // 우리 사업자번호가 설정돼 있을 때만 고를 수 있다.
                ...(own ? [{ key: "mine", label: "우리가 참여한 공고", checked: mineOnly }] : []),
              ],
            }}
          />
          <form action="/bid/result" className="flex items-center gap-2">
            {itemText && <input type="hidden" name="item" value={itemText} />}
            {mineOnly && <input type="hidden" name="mine" value="1" />}
            {awardedOnly && <input type="hidden" name="won" value="1" />}
            <input type="search" name="q" defaultValue={keyword} placeholder="공고명 또는 수요기관" aria-label="공고명 또는 수요기관" className="h-8 w-56 rounded-md border border-line bg-white px-2 text-body text-ink" />
            <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-body font-bold text-brand-navy hover:bg-brand-sky-pale">
              찾기
            </button>
          </form>
          <span className="ml-auto text-sub text-faint">개찰 전체 {formatNumber(counts.total)}건 · 낙찰 {formatNumber(counts.awarded)}건</span>
        </div>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-muted">
            {mineOnly && ownBids.size === 0 ? "우리 회사가 참여한 개찰이 없습니다." : filtered ? page > 1 ? "이 쪽에는 개찰 결과가 없습니다." : "조건에 맞는 개찰 결과가 없습니다." : "아직 개찰 결과가 없습니다. 입찰 공고 화면에서 ‘지금 수집’을 누르면 개찰이 끝난 공고의 결과를 함께 받습니다."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`w-full ${own ? "min-w-[1100px]" : "min-w-[960px]"} border-collapse text-body`}>
              <thead>
                <tr className="border-b border-line text-left text-sub text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 text-right font-semibold">참여</th>
                  <th className="px-2 py-2 font-semibold">낙찰자</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰금액</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰률</th>
                  <th className="px-2 py-2 text-right font-semibold whitespace-nowrap">
                    톤당 낙찰 단가
                    <span className="block text-sub font-normal">(부가세 제외)</span>
                  </th>
                  {own && <th className="border-l border-line-soft px-2 py-2 text-right font-semibold">우리 투찰</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ result, notice, items }) => {
                  const priced = notice ? bidPriceInput(toPriceInput(notice), items, result.bid_class_no) : null;
                  const lot = priced?.lot ?? null;
                  const ton = priced ? getBidTonPrice(result.winner_amount, priced.input) : null;
                  const empty = !result.bidder_count;
                  const unitBid = priced ? isUnitAmount(result.winner_amount, priced.input) === true : false;
                  const mine = ownBids.get(result.id) ?? null;
                  const mineTon = mine && priced ? getBidTonPrice(mine.bid_amount, priced.input) : null;
                  const mineUnit = mine && priced ? isUnitAmount(mine.bid_amount, priced.input) === true : false;
                  const mineWon = !!mine && !!result.winner_biz_no && result.winner_biz_no === own;
                  const mineInvalid = !!mine?.remark && mine.remark !== "정상";
                  return (
                    <tr key={result.id} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2.5 whitespace-nowrap text-ink">{formatDate(result.opened_at)}</td>
                      <td className="px-2 py-2.5">
                        <Link href={`/bid/result/detail?id=${result.id}`} className="font-semibold text-brand-navy hover:underline">
                          {notice?.notice_name ?? result.notice_no}
                        </Link>
                        <div className="mt-0.5 text-sub text-faint">
                          {result.notice_no}-{result.notice_ord} · {lot ? (lot.item_name ?? "품목 없음") : (notice?.item_name ?? "품목 없음")}
                          {lot
                            ? `${lot.quantity ? ` · ${formatNumber(lot.quantity, 2)} ${lot.unit ?? ""}` : ""} · 나눠 입찰 ${result.bid_class_no}번`
                            : `${notice?.quantity ? ` · ${formatNumber(notice.quantity, 2)} ${notice.unit ?? ""}` : ""}${notice && notice.item_count > 1 ? ` 외 ${notice.item_count - 1}개 품목` : ""}`}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-muted">{notice?.demand_inst_name ?? "-"}</td>
                      {empty ? (
                        <td colSpan={5} className="px-2 py-2.5 text-faint">
                          개찰 결과 없음(유찰 등)
                        </td>
                      ) : (
                        <>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatNumber(result.bidder_count)}</td>
                          <td className="px-2 py-2.5 text-ink">{result.winner_name ?? <span className="text-faint">미정</span>}</td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">
                            {formatWon(result.winner_amount)}
                            {unitBid && <UnitTag />}
                          </td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatRate(result.winner_rate)}</td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap">
                            {ton?.withoutVat ? <span className="font-semibold text-ink">{formatWon(ton.withoutVat)}</span> : <span className="text-faint">-</span>}
                          </td>
                        </>
                      )}
                      {own && (
                        <td className={`border-l border-line-soft px-2 py-2.5 text-right whitespace-nowrap ${mine ? "bg-brand-sky-pale/40" : ""}`}>
                          {!mine ? (
                            <span className="text-faint">-</span>
                          ) : (
                            <>
                              <div className="font-semibold text-ink">
                                {mineWon && <span className="mr-1 rounded bg-emerald-50 px-1.5 py-0.5 text-sub font-bold text-emerald-800 whitespace-nowrap">낙찰</span>}
                                {mine.rank ? `${formatNumber(mine.rank)}위` : "순위 없음"}
                              </div>
                              <div className="text-sub text-muted">
                                {mineTon?.withoutVat ? (
                                  `톤당 ${formatWon(mineTon.withoutVat)}`
                                ) : (
                                  <>
                                    {formatWon(mine.bid_amount)}
                                    {mineUnit && <UnitTag />}
                                  </>
                                )}
                              </div>
                              {mineInvalid && <div className="text-body text-amber-800">{mine.remark}</div>}
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {mineOnly && ownBids.size > rows.length && itemIds.length === 0 && keyword === "" && rows.length > 0 && (
          <p className="mt-2 text-sub text-faint">우리 투찰 {formatNumber(ownBids.size)}건 가운데 최근 {formatNumber(rows.length)}건을 보여 줍니다.</p>
        )}
        {(page > 1 || more) && (
          // 쪽 넘김 모양은 공용(lib/shared/pager, 2026-12-11 UI 통일 7단계). 이 화면은 전체 건수를 모르고 다음 쪽이 있는지(more)만 알아서
          // « »(첫·끝 쪽)와 번호 줄 없이 ‹ 지금 쪽 › 만 둔다. 조회 방식(한 줄 더 읽기)은 그대로.
          <nav aria-label="쪽 넘기기" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-body">
            <span className={PAGER_ROW}>
              {page > 1 ? (
                <Link href={query(mineOnly, awardedOnly, page - 1)} aria-label="이전 쪽" title="이전 쪽" className={PAGER_IDLE}>
                  ‹
                </Link>
              ) : (
                <span aria-disabled="true" aria-label="이전 쪽" title="이전 쪽" className={PAGER_DISABLED}>
                  ‹
                </span>
              )}
              <span aria-current="page" aria-label={`${page}쪽`} className={PAGER_CURRENT}>
                {page}
              </span>
              {more && page < maxPage ? (
                <Link href={query(mineOnly, awardedOnly, page + 1)} aria-label="다음 쪽" title="다음 쪽" className={PAGER_IDLE}>
                  ›
                </Link>
              ) : (
                <span aria-disabled="true" aria-label="다음 쪽" title="다음 쪽" className={PAGER_DISABLED}>
                  ›
                </span>
              )}
            </span>
            {rows.length > 0 && (
              <span className="text-muted">
                {formatNumber((page - 1) * RESULT_LIST_LIMIT + 1)}~{formatNumber((page - 1) * RESULT_LIST_LIMIT + rows.length)}번째 (최근 개찰 순)
              </span>
            )}
            {more && page >= maxPage && <span className="text-faint">더 예전 것은 품목을 하나만 고르거나 공고명·수요기관으로 찾아 주세요.</span>}
          </nav>
        )}
        {keywordCut && <p className="mt-2 text-sub text-faint">찾는 말에 맞는 공고가 많아 최근 공고부터 일부만 봤습니다. 더 구체적으로 적어 주세요.</p>}
        {itemIds.length > 0 && <p className="mt-2 text-sub text-faint">품목별 목록은 집계해 둔 값을 씁니다. 방금 받은 개찰이 안 보이면 업체 분석 화면에서 &lsquo;지금 집계&rsquo;를 눌러 주세요.</p>}
      </Panel>
    </>
  );
}
