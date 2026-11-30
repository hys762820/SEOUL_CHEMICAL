import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ActionButton } from "../../_components/action-button";
import { SampleNotice } from "../../_components/badges";
import { fetchRanksAction, findContractAction } from "../../_lib/actions";
import { formatDateTime, formatNumber, formatRate, formatWon } from "../../_lib/format";
import { bidPriceInput } from "../../_lib/notice-items";
import { getBasisTonPrice, getBidTonPrice } from "../../_lib/price";
import { getResult, listContractsForNotice, toPriceInput } from "../../_lib/queries";
import { summarizeContracts } from "../../_lib/trend";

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
  const { result, notice, ranks, items } = found;

  // 품목을 나눠 입찰한 공고면 이 입찰 분류의 품목 기준으로 톤당 단가를 낸다.
  const priced = notice ? bidPriceInput(toPriceInput(notice), items, result.bid_class_no) : null;
  const input = priced?.input ?? null;
  const lot = priced?.lot ?? null;
  const winnerTon = input ? getBidTonPrice(result.winner_amount, input) : null;
  const ranked = ranks.filter((rank) => rank.rank !== null).length;
  const firstRank = ranks.find((rank) => rank.rank === 1);
  const contracts = await listContractsForNotice(result.source, result.notice_no);
  const contract = summarizeContracts(contracts);
  const basisTon = input && contract.amount ? getBasisTonPrice(result.winner_amount, contract.amount, input) : null;
  const ranksPending = result.ranks_collected_at === null && !!result.bidder_count;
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
            sub={
              lot
                ? `${lot.item_name ?? "품목"} ${formatNumber(lot.quantity, 2)} ${lot.unit ?? ""} · 나눠 입찰 ${result.bid_class_no}번${winnerTon?.isUnitBid ? " · 단가 입찰" : ""}`
                : notice?.quantity
                  ? `수량 ${formatNumber(notice.quantity, 2)} ${notice.unit ?? ""}${winnerTon?.isUnitBid ? " · 단가 입찰" : ""}`
                  : "수량 정보 없음"
            }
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
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">실제 공급 업체</h2>
        {contract.amount ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                label="계약 업체"
                value={contract.suppliers.join(", ") || result.winner_name || "-"}
                sub={
                  contract.suppliers.length === 0
                    ? "계약 업체 이름을 아직 받지 않아 최종 낙찰자를 보여 줌"
                    : contracts.length > 1
                      ? `계약 ${contract.count}건, 변경 계약 ${contracts.length - contract.count}건`
                      : (contracts[0]?.contract_method ?? undefined)
                }
              />
              <Stat
                label="계약금액(부가세 포함)"
                value={formatWon(contract.amount)}
                sub={[contracts[0]?.contract_date ? `계약일 ${contracts[0].contract_date}` : null, contracts.length > contract.count ? "처음 계약 기준" : null].filter(Boolean).join(" · ") || undefined}
              />
              <Stat
                label="기준 단가(톤당, 부가세 제외)"
                value={basisTon?.withoutVat ? formatWon(basisTon.withoutVat) : "-"}
                sub={
                  !basisTon?.withoutVat
                    ? "계산하지 못함"
                    : basisTon.priceFrom === "contract"
                      ? "계약 금액 기준. 단가 추세에 쓰는 값"
                      : basisTon.isUnitBid
                        ? "단가계약이라 낙찰 단가 기준. 계약 금액은 공고 수량과 맞지 않음"
                        : "계약 금액이 낙찰 금액과 크게 달라 낙찰 금액 기준"
                }
              />
            </div>
            {!!result.winner_name && contract.suppliers.length > 0 && !contract.suppliers.includes(result.winner_name) && (
              <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">최종 낙찰자({result.winner_name})와 계약 업체가 다릅니다.</p>
            )}
            {contract.suppliers.length === 0 && result.source === "g2b" && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-muted">
                <span>계약 업체 이름은 따로 받아야 합니다.</span>
                <ActionButton action={findContractAction} fields={{ id: result.id }} label="계약 업체 받기" pendingLabel="받는 중…" />
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-[13.5px] text-muted">
            <span>
              계약 전이거나 계약정보를 아직 받지 않았습니다. 지금은 최종 낙찰자 <b className="text-ink">{result.winner_name ?? "미정"}</b>를 대신 보여 줍니다.
            </span>
            {result.source === "g2b" && !!result.winner_name && <ActionButton action={findContractAction} fields={{ id: result.id }} label="계약 찾기" pendingLabel="찾는 중…" />}
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">개찰 순위</h2>
        {ranksPending ? (
          <div className="flex flex-wrap items-center gap-3 py-4 text-[13.5px] text-muted">
            <span>과거 자료로 받은 낙찰이라 전체 순위와 예정가격은 아직 받지 않았습니다.</span>
            <ActionButton action={fetchRanksAction} fields={{ id: result.id }} label="전체 순위 받기" pendingLabel="받는 중…" primary />
          </div>
        ) : ranks.length === 0 ? (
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
