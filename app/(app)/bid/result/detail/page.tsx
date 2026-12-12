import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { ActionButton } from "../../_components/action-button";
import { SampleNotice } from "../../_components/badges";
import { fetchRanksAction, findContractAction } from "../../_lib/actions";
import { gapPercent, getGap, isOddGap } from "../../_lib/company";
import { formatNumber, formatRate, formatWon } from "../../_lib/format";
import { formatDate, formatDateTime } from "@/lib/shared/date-format";
import { hasAwardFloor, isOddLowest, pickLowestBid } from "../../_lib/lowest-bid";
import { bidPriceInput } from "../../_lib/notice-items";
import { bidValue, compareOwnBid, type CompareBasis } from "../../_lib/own-compare";
import { ownBizNo } from "../../_lib/own-company";
import { getBasisTonPrice, getBidTonPrice } from "../../_lib/price";
import { getBidAtRank, getBidOfCompany, getResult, listContractsForNotice, listLowestBids, toPriceInput } from "../../_lib/queries";
import { summarizeContracts } from "../../_lib/trend";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidResultDetailPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

const BASIS_LABEL: Record<CompareBasis, string> = { ton: "톤당, 부가세 제외", unit: "단가", amount: "투찰금액" };
const BASIS_PREFIX: Record<CompareBasis, string> = { ton: "톤당", unit: "단가", amount: "투찰금액" };

function Stat({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={`rounded-card border px-4 py-3 ${strong ? "border-brand-navy/30 bg-brand-sky-pale" : "border-line-soft bg-canvas"}`}>
      <div className="text-sub text-faint">{label}</div>
      <div className="mt-0.5 text-card font-bold text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-sub text-muted">{sub}</div>}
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
  const [contracts, gap] = await Promise.all([listContractsForNotice(result.source, result.notice_no), getGap(result.id)]);
  // 같은 업체인지는 사업자번호로 본다. 사업자번호가 없는 자료(샘플 등)만 이름으로 본다.
  const isWinnerRow = (rank: (typeof ranks)[number]) =>
    result.winner_biz_no ? rank.bidder_biz_no === result.winner_biz_no : !!result.winner_name && rank.bidder_name === result.winner_name;
  // 화면에 읽어 온 순위(앞 1,000줄)에서 먼저 찾고, 거기 없으면 미리 모아 둔 집계를 쓴다.
  const firstRow = ranks.find((rank) => rank.rank === 1);
  const winnerRow = ranks.find(isWinnerRow);
  const first = firstRow
    ? { name: firstRow.bidder_name, amount: firstRow.bid_amount, rate: firstRow.bid_rate }
    : gap && gap.first_count > 0
      ? { name: gap.first_name, amount: gap.first_amount, rate: gap.first_rate }
      : null;
  const winnerBid = winnerRow
    ? { rank: winnerRow.rank, amount: winnerRow.bid_amount, rate: winnerRow.bid_rate }
    : gap && gap.winner_bid_amount !== null
      ? { rank: gap.winner_rank, amount: gap.winner_bid_amount, rate: gap.winner_bid_rate }
      : null;
  const winnerIsNotFirst = !!first && !!winnerBid && winnerBid.rank !== 1;
  const gapAmounts = { first_amount: first?.amount ?? null, first_rate: first?.rate ?? null, winner_bid_amount: winnerBid?.amount ?? null };
  const gapRate = gapPercent(gapAmounts);
  const gapOdd = isOddGap(gapAmounts);
  const firstTon = input && first && !gapOdd ? getBidTonPrice(first.amount, input).withoutVat : null;
  const winnerBidTon = input && winnerBid && !gapOdd ? getBidTonPrice(winnerBid.amount, input).withoutVat : null;
  const signedWon = (value: number) => `${value > 0 ? "+" : ""}${formatWon(value)}`;
  const contract = summarizeContracts(contracts);
  const basisTon = input && contract.amount ? getBasisTonPrice(result.winner_amount, contract.amount, input) : null;
  const ranksPending = result.ranks_collected_at === null && !!result.bidder_count;
  // 가장 낮게 쓴 업체. 개찰 1순위와 다를 때만 보여 준다. 순위표를 다 읽지 못한 개찰(1,000줄 이상)은 따로 조회한다.
  const lowest = pickLowestBid(ranks.length >= 1000 ? await listLowestBids(result.id) : ranks);
  const lowestTon = lowest && input ? getBidTonPrice(lowest.bid.bid_amount, input).withoutVat : null;
  const lowestOut = !!lowest?.bid.remark && lowest.bid.remark !== "정상";
  const lowestStatus = lowest?.bid.rank ? `개찰 ${formatNumber(lowest.bid.rank)}순위` : lowestOut ? `${lowest?.bid.remark}, 순위 없음` : "순위 없음";
  const lowestOdd = !!lowest && isOddLowest(lowest.bid.bid_amount, first?.amount);
  const floored = hasAwardFloor(notice?.award_floor_rate);

  // 우리 회사를 지정했고(BID_OWN_BIZ_NO) 이 개찰에 투찰했으면 낙찰 업체와 견준다. 우리가 낙찰했으면 다음 순위와 견준다.
  const own = ownBizNo();
  const mine = own ? await getBidOfCompany(result.id, own) : null;
  const mineWon = !!mine && !!result.winner_biz_no && result.winner_biz_no === own;
  const mineInvalid = !!mine?.remark && mine.remark !== "정상";
  const nextRank = mineWon && mine?.rank ? mine.rank + 1 : null;
  const nextRow = nextRank ? (ranks.find((rank) => rank.rank === nextRank) ?? (await getBidAtRank(result.id, nextRank))) : null;
  const compare = mine
    ? compareOwnBid({
        mine: { amount: mine.bid_amount, rate: mine.bid_rate },
        hasWinner: !!result.winner_name,
        won: mineWon,
        other: mineWon
          ? nextRow && { rank: nextRow.rank, amount: nextRow.bid_amount, rate: nextRow.bid_rate, name: nextRow.bidder_name }
          : result.winner_name
            ? // 순위표에서 낙찰 업체의 투찰을 못 찾으면 낙찰금액과 낙찰률을 쓴다.
              { rank: winnerBid?.rank ?? null, amount: winnerBid?.amount ?? result.winner_amount, rate: winnerBid?.rate ?? result.winner_rate, name: result.winner_name }
            : null,
        input,
      })
    : null;
  const mineValue = mine ? bidValue(mine.bid_amount, input) : null;
  const mineOutsideTable = !!mine && !ranks.some((rank) => rank.seq === mine.seq);
  // 단가 투찰은 소수점이 있는 금액이 있다. 반올림하면 '164원과 165원의 차이가 -2원'처럼 보여서 소수 둘째 자리까지 적는다.
  const won2 = (value: number | null) => (value === null || Number.isInteger(value) ? formatWon(value) : `${formatNumber(value, 2)}원`);
  const signedWon2 = (value: number) => `${value > 0 ? "+" : ""}${won2(Math.round(value * 100) / 100)}`;
  // 톤당 단가는 원 단위로 보여 주므로, 차이도 화면에 보이는 두 값의 차이와 같게 반올림한 값끼리 뺀다.
  const shown = (basis: CompareBasis, value: number) => (basis === "ton" ? formatWon(value) : won2(value));
  const signedRate = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(3)}%p`;
  const otherLabel = compare && compare.kind === "won" ? `${compare.other.rank ?? "다음 "}위` : "최종 낙찰자";

  return (
    <>
      <p className="mb-2 text-body">
        <Link href="/bid/result" className="font-semibold text-muted hover:text-brand-navy">
          ← 개찰 결과 목록
        </Link>
      </p>
      <PageHead title={notice?.notice_name ?? result.notice_no} note={`${result.notice_no}-${result.notice_ord}`} />
      {result.source === "sample" && <SampleNotice />}

      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        <p className="mt-3 text-sub text-muted">
          개찰 {formatDateTime(result.opened_at)} · 참여 {formatNumber(result.bidder_count)}곳 · 순위에 든 업체 {formatNumber(ranked)}곳
          {result.final_award_date && ` · 최종 낙찰일 ${formatDate(result.final_award_date)}`}
          {notice && (
            <>
              {" · "}
              <Link href={`/bid/detail?id=${notice.id}`} className="font-semibold text-brand-navy hover:underline">
                공고 보기
              </Link>
            </>
          )}
        </p>
        {lowest && !lowest.isFirst && (
          <p className="mt-2 rounded-md bg-canvas px-3 py-2 text-body text-ink">
            <b>가장 낮게 쓴 업체</b> {lowest.bid.bidder_name ?? "-"}
            {lowest.tied > 1 && ` 외 ${formatNumber(lowest.tied - 1)}곳(같은 금액)`} · 투찰금액 {won2(lowest.bid.bid_amount)} · 투찰률 {formatRate(lowest.bid.bid_rate)}
            {lowestTon ? ` · 톤당 ${formatWon(lowestTon)}` : ""} ·{" "}
            <b>{lowestStatus}</b>
            <span className="mt-0.5 block text-sub text-muted">개찰 1순위는 유효한 투찰 가운데 가장 낮게 쓴 업체라, 전체에서 가장 낮게 쓴 업체와 다를 수 있습니다.
              {lowestOdd && " 이 금액은 개찰 1순위의 절반에도 못 미쳐, 잘못 적은 투찰일 수 있습니다."}
            </span>
          </p>
        )}
        {winnerIsNotFirst && (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-body font-semibold text-amber-900">
            1순위 {first?.name ?? "-"}(투찰률 {formatRate(first?.rate)})가 아니라 {winnerBid?.rank ? `${winnerBid.rank}순위` : "순위 밖"} {result.winner_name}(투찰률 {formatRate(winnerBid?.rate)})가
            낙찰받았습니다.
            {first?.amount && winnerBid?.amount && gapRate !== null && (
              <>
                {" "}
                투찰금액 차이 {signedWon(winnerBid.amount - first.amount)}({gapRate > 0 ? "+" : ""}
                {gapRate.toFixed(2)}%){firstTon && winnerBidTon ? `, 톤당 ${signedWon(Math.round(winnerBidTon - firstTon))}` : ""}.
              </>
            )}
            {gapOdd && " 차이가 지나치게 커서 1순위 금액이 잘못 적혔을 수 있습니다."}
            <span className="mt-0.5 block font-normal">
              {winnerBid?.rank
                ? "1순위가 적격심사에서 떨어졌거나 포기한 경우입니다. 이유는 조달청 자료에 나오지 않습니다."
                : "낙찰자가 순위표에 순위 없이 올라 있습니다. 조달청의 순위 자료와 낙찰 자료가 서로 맞지 않는 개찰입니다."}
            </span>
          </p>
        )}
      </Panel>

      {mine && compare && (
        <Panel>
          <h2 className="mb-2 flex flex-wrap items-center gap-2 text-body font-bold text-ink">
            우리 투찰과 낙찰 비교
            {mineWon && <span className="rounded bg-brand-navy px-1.5 py-0.5 text-sub font-bold text-white whitespace-nowrap">우리 낙찰</span>}
            {mineInvalid && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-sub font-bold text-amber-900">{mine.remark}</span>}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="우리 순위"
              value={`${mine.rank ? `${formatNumber(mine.rank)}위` : "순위 없음"} / ${formatNumber(result.bidder_count)}곳`}
              sub={mineInvalid ? (mine.remark ?? undefined) : mineWon ? "우리가 낙찰" : "정상 투찰"}
            />
            <Stat
              label={`우리 투찰${mineValue ? ` (${BASIS_LABEL[mineValue.basis]})` : ""}`}
              value={mineValue ? shown(mineValue.basis, mineValue.value) : "-"}
              sub={[
                mineValue?.basis === "ton" ? `${mineValue.amountIsUnit ? "단가" : "투찰금액"} ${won2(mine.bid_amount)}` : null,
                `투찰률 ${formatRate(mine.bid_rate)}`,
                mineValue?.basis === "amount" ? "톤수를 몰라 톤당 단가 없음" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
            {compare.kind === "none" ? (
              <>
                {mineWon ? (
                  <Stat label="다음 순위 투찰" value="-" sub="견줄 다음 순위 업체가 없음" />
                ) : (
                  <Stat label="최종 낙찰자 투찰" value={result.winner_name ? "-" : "낙찰자 없음"} sub={result.winner_name ?? "유찰이거나 낙찰자가 아직 정해지지 않음"} />
                )}
                <Stat label={mineWon ? "다음 순위와의 차이" : "낙찰가와의 차이"} value="비교하지 않음" sub={compare.reason} strong />
              </>
            ) : (
              <>
                <Stat
                  label={`${otherLabel} 투찰 (${BASIS_LABEL[compare.basis]})`}
                  value={shown(compare.basis, compare.otherValue)}
                  sub={[
                    compare.other.name,
                    compare.kind === "lost" ? (compare.other.rank ? `개찰 ${formatNumber(compare.other.rank)}순위${compare.other.rank > 1 ? " (앞 순위 탈락)" : ""}` : "순위표에 순위 없음") : null,
                    `투찰률 ${formatRate(compare.other.rate)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
                <Stat
                  label={compare.kind === "won" ? `${otherLabel}와의 차이` : "낙찰가와의 차이"}
                  value={`${BASIS_PREFIX[compare.basis]} ${compare.basis === "ton" ? signedWon(Math.round(compare.mineValue) - Math.round(compare.otherValue)) : signedWon2(compare.diff)}`}
                  sub={[
                    compare.basis === "ton" ? `${compare.amountIsUnit ? "단가" : "투찰금액"} ${signedWon2(compare.amountDiff)}` : null,
                    compare.rateDiff !== null ? `투찰률 ${signedRate(compare.rateDiff)}` : null,
                    compare.kind === "lost" && mineInvalid && compare.diff < 0 ? `낙찰가보다 낮았지만 ${mine.remark}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  strong
                />
              </>
            )}
          </div>
          {compare.kind !== "none" && compare.odd && (
            <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-body font-semibold text-amber-900">두 금액의 차이가 지나치게 큽니다. 한쪽 금액이 잘못 적혔을 수 있습니다.</p>
          )}
          {floored && (
            <p className="mt-3 text-sub text-muted">
              낙찰하한율({formatRate(notice?.award_floor_rate)})이 있는 입찰입니다. 하한율이 있는 입찰은 예정가격을 맞히는 방식이라, 작은 차이는 가격 경쟁력이 아니라 추첨 결과일 수 있습니다.
            </p>
          )}
        </Panel>
      )}

      <Panel>
        <h2 className="mb-2 text-body font-bold text-ink">실제 공급 업체</h2>
        {contract.amount ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                sub={[contracts[0]?.contract_date ? `계약일 ${formatDate(contracts[0].contract_date)}` : null, contracts.length > contract.count ? "처음 계약 기준" : null].filter(Boolean).join(" · ") || undefined}
              />
              <Stat
                label="기준 단가(톤당, 부가세 제외)"
                value={basisTon?.withoutVat ? formatWon(basisTon.withoutVat) : "-"}
                sub={
                  !basisTon?.withoutVat
                    ? "계산하지 못함"
                    : basisTon.priceFrom === "contract"
                      ? "계약 금액 기준. 낙찰 단가 화면에 쓰는 값"
                      : basisTon.isUnitBid
                        ? "단가계약이라 낙찰 단가 기준. 계약 금액은 공고 수량과 맞지 않음"
                        : "계약 금액이 낙찰 금액과 크게 달라 낙찰 금액 기준"
                }
              />
            </div>
            {!!result.winner_name && contract.suppliers.length > 0 && !contract.suppliers.includes(result.winner_name) && (
              <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-body font-semibold text-amber-900">최종 낙찰자({result.winner_name})와 계약 업체가 다릅니다.</p>
            )}
            {contract.suppliers.length === 0 && result.source === "g2b" && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-body text-muted">
                <span>계약 업체 이름은 따로 받아야 합니다.</span>
                <ActionButton action={findContractAction} fields={{ id: result.id }} label="계약 업체 받기" pendingLabel="받는 중…" />
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-body text-muted">
            <span>
              계약 전이거나 계약정보를 아직 받지 않았습니다. 지금은 최종 낙찰자 <b className="text-ink">{result.winner_name ?? "미정"}</b>를 대신 보여 줍니다.
            </span>
            {result.source === "g2b" && !!result.winner_name && <ActionButton action={findContractAction} fields={{ id: result.id }} label="계약 찾기" pendingLabel="찾는 중…" />}
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-1 text-body font-bold text-ink">개찰 순위</h2>
        <p className="mb-2 text-sub text-muted">순위는 유효한 투찰 가운데 낮게 쓴 순서입니다. 낙찰하한선 미달 같은 무효 투찰은 순위에 들지 않아 순위 칸이 비어 있습니다.</p>
        {ranksPending ? (
          <div className="flex flex-wrap items-center gap-3 py-4 text-body text-muted">
            <span>과거 자료로 받은 낙찰이라 전체 순위와 예정가격은 아직 받지 않았습니다.</span>
            <ActionButton action={fetchRanksAction} fields={{ id: result.id }} label="전체 순위 받기" pendingLabel="받는 중…" primary />
          </div>
        ) : ranks.length === 0 ? (
          <p className="py-8 text-center text-muted">개찰 결과가 없습니다(유찰 등).</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-body">
              <thead>
                <tr className="border-b border-line text-left text-sub text-faint">
                  <th className="px-2 py-2 font-semibold">순위</th>
                  <th className="px-2 py-2 font-semibold">업체</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰금액</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰률</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가(부가세 제외)</th>
                  <th className="px-2 py-2 font-semibold">비고</th>
                </tr>
              </thead>
              <tbody>
                {/* 우리 줄이 표(앞 1,000줄) 밖이면 맨 위에 따로 보여 준다. */}
                {[...(mineOutsideTable && mine ? [mine] : []), ...ranks].map((rank) => {
                  const ton = input ? getBidTonPrice(rank.bid_amount, input) : null;
                  const isWinner = isWinnerRow(rank);
                  const isMine = !!mine && rank.seq === mine.seq;
                  const out = rank.remark !== null && rank.remark !== "정상";
                  return (
                    <tr key={rank.seq} className={`border-b border-line-soft ${isMine ? "bg-amber-50 font-semibold" : isWinner ? "bg-brand-sky-pale" : ""} ${out ? "text-faint" : "text-ink"}`}>
                      <td className="px-2 py-2 whitespace-nowrap">{rank.rank ?? "-"}</td>
                      <td className="px-2 py-2">
                        {rank.bidder_biz_no ? (
                          <Link href={`/bid/company/detail?biz=${rank.bidder_biz_no}`} className="hover:underline">
                            {rank.bidder_name ?? rank.bidder_biz_no}
                          </Link>
                        ) : (
                          (rank.bidder_name ?? "-")
                        )}
                        {isWinner && <span className="ml-1.5 rounded bg-brand-navy px-1.5 py-0.5 text-sub font-bold text-white whitespace-nowrap">낙찰</span>}
                        {isMine && <span className="ml-1.5 rounded border border-brand-navy bg-white px-1.5 py-0.5 text-sub font-bold text-brand-navy whitespace-nowrap">우리</span>}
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
        {ranks.length >= 1000 && <p className="mt-2 text-sub text-faint">1,000번째 줄까지만 보여 줍니다.</p>}
      </Panel>
    </>
  );
}
