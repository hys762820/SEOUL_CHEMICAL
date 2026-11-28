import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../../_components/badges";
import { formatDateTime, formatNumber, formatRate, formatWon } from "../../_lib/format";
import { getBidTonPrice } from "../../_lib/price";
import { getResult, toPriceInput } from "../../_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidResultDetailPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-line-soft bg-canvas px-4 py-3">
      <div className="text-[12.5px] text-faint">{label}</div>
      <div className="mt-0.5 text-[17px] font-extrabold text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const raw = (await searchParams).id;
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const found = await getResult(id);
  if (!found) notFound();
  const { result, notice, ranks } = found;

  const input = notice ? toPriceInput(notice) : null;
  const winnerTon = input ? getBidTonPrice(result.winner_amount, input) : null;
  const ranked = ranks.filter((rank) => rank.rank !== null).length;
  const firstRank = ranks.find((rank) => rank.rank === 1);
  const winnerIsNotFirst = !!result.winner_name && !!firstRank?.bidder_name && firstRank.bidder_name !== result.winner_name;

  return (
    <>
      <p className="mb-2 text-[13px]">
        <Link href="/bid/result" className="font-semibold text-muted hover:text-brand-navy">
          ← 개찰 결과 목록
        </Link>
      </p>
      <PageHead title={notice?.notice_name ?? result.notice_no} note={`${result.notice_no}-${result.notice_ord}`} />
      {result.source === "sample" && <SampleNotice />}

      <Panel>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="기초금액(부가세 포함)" value={formatWon(result.basis_amount)} />
          <Stat label="예정가격" value={formatWon(result.planned_price)} sub="투찰률과 낙찰률의 기준" />
          <Stat label="낙찰" value={formatWon(result.winner_amount)} sub={`${result.winner_name ?? "낙찰자 미정"} · ${formatRate(result.winner_rate)}`} />
          <Stat
            label="톤당 낙찰 단가(부가세 제외)"
            value={winnerTon?.withoutVat ? formatWon(winnerTon.withoutVat) : "-"}
            sub={notice?.quantity ? `수량 ${formatNumber(notice.quantity, 2)} ${notice.unit ?? ""}${winnerTon?.isUnitBid ? " · 단가 입찰" : ""}` : "수량 정보 없음"}
          />
        </div>
        <p className="mt-3 text-[12.5px] text-muted">
          개찰 {formatDateTime(result.opened_at)} · 참여 {formatNumber(result.bidder_count)}곳 · 순위에 든 업체 {formatNumber(ranked)}곳
          {result.final_award_date && ` · 최종 낙찰일 ${result.final_award_date}`}
          {notice && (
            <>
              {" · "}
              <Link href={`/bid/detail?id=${notice.id}`} className="font-semibold text-brand-navy hover:underline">
                공고 보기
              </Link>
            </>
          )}
        </p>
        {winnerIsNotFirst && (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">
            1순위({firstRank?.bidder_name})와 최종 낙찰자({result.winner_name})가 다릅니다. 앞 순위 업체가 포기했거나 심사에서 떨어진 공고입니다.
          </p>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">개찰 순위</h2>
        {ranks.length === 0 ? (
          <p className="py-8 text-center text-muted">개찰 결과가 없습니다(유찰 등).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">순위</th>
                  <th className="px-2 py-2 font-semibold">업체</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰금액</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰률</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가(부가세 제외)</th>
                  <th className="px-2 py-2 font-semibold">비고</th>
                </tr>
              </thead>
              <tbody>
                {ranks.map((rank) => {
                  const ton = input ? getBidTonPrice(rank.bid_amount, input) : null;
                  const isWinner = !!result.winner_name && rank.bidder_name === result.winner_name;
                  const out = rank.remark !== null && rank.remark !== "정상";
                  return (
                    <tr key={rank.seq} className={`border-b border-line-soft ${isWinner ? "bg-brand-sky-pale" : ""} ${out ? "text-faint" : "text-ink"}`}>
                      <td className="px-2 py-2 whitespace-nowrap">{rank.rank ?? "-"}</td>
                      <td className="px-2 py-2">
                        {rank.bidder_name ?? "-"}
                        {isWinner && <span className="ml-1.5 rounded bg-brand-navy px-1.5 py-0.5 text-[11.5px] font-bold text-white">낙찰</span>}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{formatWon(rank.bid_amount)}</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{formatRate(rank.bid_rate)}</td>
                      <td className="px-2 py-2 text-right whitespace-nowrap">{ton?.withoutVat ? formatWon(ton.withoutVat) : "-"}</td>
                      <td className="px-2 py-2 whitespace-nowrap">{rank.remark ?? "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {ranks.length >= 1000 && <p className="mt-2 text-[12.5px] text-faint">1,000번째 줄까지만 보여 줍니다.</p>}
      </Panel>
    </>
  );
}
