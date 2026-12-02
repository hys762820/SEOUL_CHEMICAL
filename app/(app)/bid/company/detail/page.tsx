import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../../_components/badges";
import { CompanyChart } from "../../_components/company-chart";
import { getCompanyStats, loadCompanyBids, yearlySummary } from "../../_lib/company";
import { formatDate, formatNumber, formatRate, formatWon } from "../../_lib/format";
import { currentSource, listItems } from "../../_lib/queries";
import { median } from "../../_lib/trend";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const LIST_LIMIT = 100;

export default function BidCompanyDetailPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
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

const signed = (value: number, digits = 1) => `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const bizNo = one(params.biz);
  if (!/^\d{10}$/.test(bizNo)) notFound();

  const [stats, allBids, items] = await Promise.all([getCompanyStats(bizNo), loadCompanyBids(bizNo), listItems()]);
  if (stats.length === 0 && allBids.length === 0) notFound();

  const total = stats.find((row) => row.item_id === 0);
  const name = total?.name ?? stats[0]?.name ?? bizNo;
  // 이 업체가 투찰한 품목만 고르게 한다.
  const myItems = items.filter((item) => allBids.some((bid) => bid.itemId === item.id));
  const itemId = myItems.find((item) => item.id === Number(one(params.item)))?.id ?? 0;
  const bids = itemId ? allBids.filter((bid) => bid.itemId === itemId) : allBids;

  const valid = bids.filter((bid) => bid.rank !== null);
  const priced = valid.filter((bid) => bid.tonPrice !== null);
  const wins = bids.filter((bid) => bid.won);
  const years = yearlySummary(bids);
  const point = (bid: (typeof priced)[number]) => ({ t: new Date(bid.openedAt as string).getTime(), price: bid.tonPrice as number, label: bid.noticeName });
  const charted = priced.filter((bid) => bid.openedAt);
  // 같은 개찰의 낙찰 단가를 월별로 모은다.
  const byMonth = new Map<string, number[]>();
  for (const bid of charted) {
    if (!bid.winnerTonPrice) continue;
    const month = formatDate(bid.openedAt).slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), bid.winnerTonPrice]);
  }
  const winnerMedians = [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, values]) => ({ t: new Date(`${month}-15T00:00:00+09:00`).getTime(), median: median(values) as number, count: values.length }));

  const href = (item: number) => `/bid/company/detail?biz=${bizNo}${item ? `&item=${item}` : ""}`;
  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[13px] ${active ? "border-brand-navy bg-brand-navy font-bold text-white" : "border-line bg-white font-semibold text-muted hover:text-brand-navy"}`;

  return (
    <>
      <p className="mb-2 text-[13px]">
        <Link href="/bid/company" className="font-semibold text-muted hover:text-brand-navy">
          ← 업체 목록
        </Link>
      </p>
      <PageHead title={name} note={`사업자번호 ${bizNo} · 톤당 단가는 부가세를 뺀 값입니다`} />
      {currentSource() === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Link href={href(0)} className={tab(itemId === 0)}>
            전체 품목
          </Link>
          {myItems.map((item) => (
            <Link key={item.id} href={href(item.id)} className={tab(item.id === itemId)}>
              {item.name}
            </Link>
          ))}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="투찰" value={`${formatNumber(bids.length)}건`} sub={`유효 ${formatNumber(valid.length)}건 · 무효 ${formatNumber(bids.length - valid.length)}건`} />
          <Stat label="낙찰" value={`${formatNumber(wins.length)}건`} sub={valid.length > 0 ? `유효 투찰의 ${((wins.length / valid.length) * 100).toFixed(1)}%` : undefined} />
          <Stat label="투찰 단가 중앙값(톤당)" value={priced.length ? formatWon(median(priced.map((bid) => bid.tonPrice as number))) : "-"} sub={`단가를 계산한 유효 투찰 ${formatNumber(priced.length)}건`} />
          <Stat
            label="낙찰받은 단가 중앙값(톤당)"
            value={wins.some((bid) => bid.tonPrice) ? formatWon(median(wins.filter((bid) => bid.tonPrice).map((bid) => bid.tonPrice as number))) : "-"}
            sub={itemId === 0 && myItems.length > 1 ? "여러 품목이 섞인 값입니다. 품목을 골라 보세요." : undefined}
          />
        </div>

        {charted.length === 0 ? (
          <p className="py-10 text-center text-muted">톤당 단가를 계산할 수 있는 유효 투찰이 없습니다.</p>
        ) : (
          <CompanyChart wonPoints={charted.filter((bid) => bid.won).map(point)} lostPoints={charted.filter((bid) => !bid.won).map(point)} winnerMedians={winnerMedians} />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          점 하나가 이 업체의 유효 투찰 하나입니다. 선은 이 업체가 참여한 개찰들의 낙찰 단가입니다. 무효 투찰(낙찰하한선 미달 등)과 톤수를 알 수 없는 공고는 뺐습니다.
        </p>
      </Panel>

      {years.length > 0 && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">연도별</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">연도</th>
                  <th className="px-2 py-2 text-right font-semibold">유효 투찰</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰 단가 중앙값</th>
                  <th className="px-2 py-2 text-right font-semibold">같은 개찰의 낙찰 단가</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰 단가 대비</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰률 중앙값</th>
                </tr>
              </thead>
              <tbody>
                {years.map((row) => (
                  <tr key={row.year} className="border-b border-line-soft">
                    <td className="px-2 py-2 text-ink">{row.year}</td>
                    <td className="px-2 py-2 text-right text-ink">{formatNumber(row.valid)}</td>
                    <td className="px-2 py-2 text-right text-ink">{formatNumber(row.wins)}</td>
                    <td className="px-2 py-2 text-right font-semibold whitespace-nowrap text-ink">
                      {row.median !== null ? formatWon(row.median) : "-"}
                      {row.priced < row.valid && <span className="ml-1 text-[12px] font-normal text-faint">({row.priced}건)</span>}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{row.winnerMedian !== null ? formatWon(row.winnerMedian) : "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{row.gapPercent !== null ? signed(row.gapPercent) : "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{formatRate(row.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            &lsquo;낙찰 단가 대비&rsquo;는 이 업체가 같은 개찰의 낙찰 단가보다 몇 % 높게 썼는지의 중앙값입니다. 낙찰받은 건은 0%입니다. 투찰률은 예정가격 대비입니다.
          </p>
        </Panel>
      )}

      <Panel>
        <h2 className="mb-2 text-[15px] font-extrabold text-ink">투찰 내역</h2>
        {bids.length === 0 ? (
          <p className="py-8 text-center text-muted">이 품목에 투찰한 내역이 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 text-right font-semibold">순위 / 참여</th>
                  <th className="px-2 py-2 text-right font-semibold">투찰률</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 투찰 단가</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰 단가</th>
                  <th className="px-2 py-2 font-semibold">결과</th>
                </tr>
              </thead>
              <tbody>
                {bids.slice(0, LIST_LIMIT).map((bid) => (
                  <tr key={bid.resultId} className={`border-b border-line-soft align-top ${bid.won ? "bg-brand-sky-pale" : ""} ${bid.rank === null ? "text-faint" : "text-ink"}`}>
                    <td className="px-2 py-2 whitespace-nowrap">{formatDate(bid.openedAt)}</td>
                    <td className="px-2 py-2">
                      <Link href={`/bid/result/detail?id=${bid.resultId}`} className="font-semibold text-brand-navy hover:underline">
                        {bid.noticeName}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-muted">{bid.instName ?? "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {bid.rank ?? "-"} / {formatNumber(bid.bidderCount)}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{formatRate(bid.bidRate)}</td>
                    <td className="px-2 py-2 text-right font-semibold whitespace-nowrap">{bid.tonPrice !== null ? formatWon(bid.tonPrice) : "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{bid.winnerTonPrice !== null ? formatWon(bid.winnerTonPrice) : "-"}</td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {bid.won ? <span className="rounded bg-brand-navy px-1.5 py-0.5 text-[11.5px] font-bold text-white">낙찰</span> : bid.rank === null ? (bid.remark ?? "무효") : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {bids.length > LIST_LIMIT && <p className="mt-2 text-[12.5px] text-faint">최근 {LIST_LIMIT}건만 보여 줍니다. 통계와 그래프에는 전체가 들어 있습니다.</p>}
      </Panel>
    </>
  );
}
