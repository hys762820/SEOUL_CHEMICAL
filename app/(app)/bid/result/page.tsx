import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../_components/badges";
import { formatDate, formatDateTime, formatNumber, formatRate, formatWon } from "../_lib/format";
import { bidPriceInput } from "../_lib/notice-items";
import { getBidTonPrice } from "../_lib/price";
import { currentSource, getLastRuns, listResults, toPriceInput } from "../_lib/queries";

export default function BidResultPage() {
  return (
    <Suspense>
      <Screen />
    </Suspense>
  );
}

async function Screen() {
  await requireAllowedUser();
  const [rows, runs] = await Promise.all([listResults(), getLastRuns()]);

  return (
    <>
      <PageHead title="개찰 결과" note={runs.lastSuccessAt ? `마지막 수집 ${formatDateTime(runs.lastSuccessAt)}` : "아직 수집한 적이 없습니다"} />
      {currentSource() === "sample" && <SampleNotice />}

      <Panel>
        <p className="mb-3 text-[12.5px] text-muted">
          수집한 공고 중 개찰이 끝난 것입니다. 낙찰률은 예정가격 대비이고, 톤당 낙찰 단가는 부가세를 뺀 값입니다. 공고명을 누르면 전체 순위를 봅니다.
        </p>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-muted">아직 개찰 결과가 없습니다. 입찰 공고 화면에서 &lsquo;지금 수집&rsquo;을 누르면 개찰이 끝난 공고의 결과를 함께 받습니다.</p>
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
      </Panel>
    </>
  );
}
