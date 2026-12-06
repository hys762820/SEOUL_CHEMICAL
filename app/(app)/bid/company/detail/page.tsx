import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../../_components/badges";
import type { ChartShow } from "../../_components/company-compare-chart";
import { CompanyDetailView, type CompanySide } from "../../_components/company-detail-view";
import { getCompanyStats, loadCompanyBids, yearlySummary, type CompanyBid, type CompanyStat } from "../../_lib/company";
import { formatDate } from "../../_lib/format";
import { ownBizNo } from "../../_lib/own-company";
import { currentSource, listItems } from "../../_lib/queries";
import { loadTrend, median, monthlyMedians } from "../../_lib/trend";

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

const nameOf = (stats: CompanyStat[], fallback: string) => stats.find((row) => row.item_id === 0)?.name ?? stats[0]?.name ?? fallback;

/** 한 업체가 한 품목에 투찰한 것을 화면에 넘길 모양으로 모은다. */
function sideOf(name: string, allBids: CompanyBid[], itemId: number): CompanySide {
  const bids = allBids.filter((bid) => bid.itemId === itemId);
  const valid = bids.filter((bid) => bid.rank !== null);
  const priced = valid.filter((bid) => bid.tonPrice !== null);
  const wins = bids.filter((bid) => bid.won);
  const charted = priced.filter((bid) => bid.openedAt);
  // 이 업체가 쓴 톤당 단가를 서울 날짜 기준 월별로 모은다.
  const byMonth = new Map<string, number[]>();
  for (const bid of charted) {
    const month = formatDate(bid.openedAt).slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), bid.tonPrice as number]);
  }
  return {
    name,
    bidCount: bids.length,
    validCount: valid.length,
    winCount: wins.length,
    pricedCount: priced.length,
    median: median(priced.map((bid) => bid.tonPrice as number)),
    winMedian: median(wins.filter((bid) => bid.tonPrice !== null).map((bid) => bid.tonPrice as number)),
    years: yearlySummary(bids),
    points: charted.map((bid) => ({ t: new Date(bid.openedAt as string).getTime(), price: bid.tonPrice as number, label: bid.noticeName, won: bid.won })),
    medians: [...byMonth.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([month, values]) => ({ month, t: new Date(`${month}-15T00:00:00+09:00`).getTime(), median: median(values) as number, count: values.length })),
    rows: bids.slice(0, LIST_LIMIT).map((bid) => ({
      resultId: bid.resultId,
      openedAt: bid.openedAt,
      noticeName: bid.noticeName,
      instName: bid.instName,
      rank: bid.rank,
      bidderCount: bid.bidderCount,
      bidRate: bid.bidRate,
      tonPrice: bid.tonPrice,
      winnerTonPrice: bid.winnerTonPrice,
      won: bid.won,
      remark: bid.remark,
    })),
  };
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const bizNo = one(params.biz);
  if (!/^\d{10}$/.test(bizNo)) notFound();

  // 우리 회사를 지정했고 이 화면이 우리 회사 자신이 아니면 나란히 볼 수 있게 우리 회사 투찰도 읽는다.
  const own = ownBizNo();
  const ownNo = own !== null && own !== bizNo ? own : null;
  const [stats, allBids, items, trend, ownStats, ownBids] = await Promise.all([
    getCompanyStats(bizNo),
    loadCompanyBids(bizNo),
    listItems(),
    loadTrend(),
    ownNo ? getCompanyStats(ownNo) : Promise.resolve([]),
    ownNo ? loadCompanyBids(ownNo) : Promise.resolve([]),
  ]);
  if (stats.length === 0 && allBids.length === 0) notFound();

  const name = nameOf(stats, bizNo);
  // 이 업체가 투찰한 품목만 고르게 한다. 품목마다 단가 수준이 달라 섞어 보지 않고, 처음에는 가장 많이 투찰한 품목을 보여 준다.
  const myItems = items.map((item) => ({ id: item.id, name: item.name, count: allBids.filter((bid) => bid.itemId === item.id).length })).filter((item) => item.count > 0);
  const item = myItems.find((row) => row.id === Number(one(params.item))) ?? [...myItems].sort((a, b) => b.count - a.count)[0];

  const shown = one(params.show);
  const picked = shown ? shown.split(",") : ["them", "us", "mkt"];
  const initialShow: ChartShow = { them: picked.includes("them"), us: picked.includes("us"), mkt: picked.includes("mkt") };

  return (
    <>
      <p className="mb-2 text-[13px]">
        <Link href="/bid/company" className="font-semibold text-muted hover:text-brand-navy">
          ← 업체 목록
        </Link>
      </p>
      <PageHead title={name} note={`사업자번호 ${bizNo} · 톤당 단가는 부가세를 뺀 값입니다`} />
      {currentSource() === "sample" && <SampleNotice />}

      {item ? (
        <CompanyDetailView
          bizNo={bizNo}
          items={myItems}
          item={item}
          them={sideOf(name, allBids, item.id)}
          us={ownNo ? sideOf(nameOf(ownStats, "우리 회사"), ownBids, item.id) : null}
          market={monthlyMedians(trend.points.filter((point) => point.itemId === item.id))}
          initialShow={initialShow}
          rowLimit={LIST_LIMIT}
        />
      ) : (
        <Panel>
          <p className="py-10 text-center text-muted">수집 품목에 해당하는 투찰이 없습니다.</p>
        </Panel>
      )}
    </>
  );
}
