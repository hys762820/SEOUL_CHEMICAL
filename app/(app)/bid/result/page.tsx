import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../_components/badges";
import { formatDate, formatDateTime, formatNumber, formatRate, formatWon } from "../_lib/format";
import { bidPriceInput } from "../_lib/notice-items";
import { getBidTonPrice } from "../_lib/price";
import { countResultsByItem, currentSource, getLastRuns, listItems, listResults, RESULT_LIST_LIMIT, toPriceInput } from "../_lib/queries";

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

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const items = await listItems();
  const itemId = items.find((item) => item.id === Number(one(params.item)))?.id ?? 0;
  const keyword = one(params.q).slice(0, 40);
  const [{ rows, keywordCut }, runs, counts] = await Promise.all([
    listResults({ itemId: itemId || undefined, keyword: keyword || undefined }),
    getLastRuns(),
    countResultsByItem(items.map((item) => item.id)),
  ]);

  const href = (item: number) => {
    const query = new URLSearchParams();
    if (item) query.set("item", String(item));
    if (keyword) query.set("q", keyword);
    const text = query.toString();
    return text ? `/bid/result?${text}` : "/bid/result";
  };
  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[13px] ${active ? "border-brand-navy bg-brand-navy font-bold text-white" : "border-line bg-white font-semibold text-muted hover:text-brand-navy"}`;
  const filtered = itemId > 0 || keyword !== "";

  return (
    <>
      <PageHead title="개찰 결과" note={runs.lastSuccessAt ? `마지막 수집 ${formatDateTime(runs.lastSuccessAt)}` : "아직 수집한 적이 없습니다"} />
      {currentSource() === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link href={href(0)} className={tab(itemId === 0)}>
            전체 {formatNumber(counts.total)}
          </Link>
          {items.map((item) => (
            <Link key={item.id} href={href(item.id)} className={tab(item.id === itemId)}>
              {item.name} {formatNumber(counts.byItem.get(item.id) ?? 0)}
            </Link>
          ))}
          <form action="/bid/result" className="ml-auto flex items-center gap-2">
            {itemId > 0 && <input type="hidden" name="item" value={itemId} />}
            <input type="search" name="q" defaultValue={keyword} placeholder="공고명 또는 수요기관" aria-label="공고명 또는 수요기관" className="h-8 w-56 rounded-md border border-line bg-white px-2 text-[13px] text-ink" />
            <button type="submit" className="h-8 rounded-md border border-line bg-white px-3 text-[13px] font-bold text-brand-navy hover:bg-brand-sky-pale">
              찾기
            </button>
          </form>
        </div>
        <p className="mb-3 text-[12.5px] text-muted">
          수집한 공고 중 개찰이 끝난 것입니다. 낙찰률은 예정가격 대비이고, 톤당 낙찰 단가는 부가세를 뺀 값입니다. 공고명을 누르면 전체 순위를 봅니다.
        </p>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-muted">
            {filtered ? "조건에 맞는 개찰 결과가 없습니다." : "아직 개찰 결과가 없습니다. 입찰 공고 화면에서 ‘지금 수집’을 누르면 개찰이 끝난 공고의 결과를 함께 받습니다."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 text-right font-semibold">참여</th>
                  <th className="px-2 py-2 font-semibold">낙찰자</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰금액</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰률</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 낙찰 단가</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ result, notice, items }) => {
                  const priced = notice ? bidPriceInput(toPriceInput(notice), items, result.bid_class_no) : null;
                  const lot = priced?.lot ?? null;
                  const ton = priced ? getBidTonPrice(result.winner_amount, priced.input) : null;
                  const empty = !result.bidder_count;
                  return (
                    <tr key={result.id} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2.5 whitespace-nowrap text-ink">{formatDate(result.opened_at)}</td>
                      <td className="px-2 py-2.5">
                        <Link href={`/bid/result/detail?id=${result.id}`} className="font-semibold text-brand-navy hover:underline">
                          {notice?.notice_name ?? result.notice_no}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-faint">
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
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatWon(result.winner_amount)}</td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink">{formatRate(result.winner_rate)}</td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap">
                            {ton?.withoutVat ? <span className="font-semibold text-ink">{formatWon(ton.withoutVat)}</span> : <span className="text-faint">-</span>}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length >= RESULT_LIST_LIMIT && (
          <p className="mt-2 text-[12.5px] text-faint">최근 {RESULT_LIST_LIMIT}건만 보여 줍니다. 더 예전 것은 품목을 고르거나 공고명·수요기관으로 찾아 주세요.</p>
        )}
        {keywordCut && <p className="mt-2 text-[12.5px] text-faint">찾는 말에 맞는 공고가 많아 최근 공고부터 일부만 봤습니다. 더 구체적으로 적어 주세요.</p>}
        {itemId > 0 && <p className="mt-2 text-[12.5px] text-faint">품목별 목록은 집계해 둔 값을 씁니다. 방금 받은 개찰이 안 보이면 업체 분석 화면에서 &lsquo;지금 집계&rsquo;를 눌러 주세요.</p>}
      </Panel>
    </>
  );
}
