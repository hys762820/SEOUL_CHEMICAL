import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../../_components/badges";
import type { ChartShow } from "../../_components/company-compare-chart";
import { CompanyDetailView, type CompanySide } from "../../_components/company-detail-view";
import { getCompanyStats, loadCompanyBids, yearlySummary, type CompanyBid, type CompanyStat } from "../../_lib/company";
import { pickByMethod, METHOD_GROUPS, parseMethodGroup } from "../../_lib/contract-method";
import { COMPANY_DEFAULT_PERIOD, COMPANY_PERIODS, periodSince } from "../../_lib/estimate";
import { ownBizNo } from "../../_lib/own-company";
import { currentSource, listItems } from "../../_lib/queries";
import { loadTrend } from "../../_lib/trend";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;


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

/**
 * 한 업체가 한 품목에 투찰한 것을 화면에 넘길 모양으로 모은다.
 * 묶음 공고(bundles: 개찰 번호 → 이유)는 톤당 값이 이 품목의 단가가 아니라 그래프와 연도별 비교에서 빼고, 투찰 내역에는 표시해 남긴다.
 * 카드의 투찰·낙찰 건수와 그래프의 점은 since 이후 투찰만 쓴다(기간 단추). 연도별 표와 투찰 내역은 기간과 상관없이 모두 보인다.
 * 여러 투찰의 단가를 묶은 중앙값은 내지 않는다(2026-12-11 결정).
 * 계약방법으로 거르는 일은 부르는 쪽이 allBids 를 넘기기 전에 한다.
 */
function sideOf(name: string, allBids: CompanyBid[], itemId: number, since: string, bundles: Map<number, string>): CompanySide {
  const bids = allBids.filter((bid) => bid.itemId === itemId);
  const clean = bids.map((bid) => (bundles.has(bid.resultId) ? { ...bid, tonPrice: null, winnerTonPrice: null } : bid));
  const valid = clean.filter((bid) => bid.rank !== null);
  const priced = valid.filter((bid) => bid.tonPrice !== null);
  const inPeriod = priced.filter((bid) => (bid.openedAt ?? "") >= since);
  // 카드 건수는 고른 기간(개찰일 기준) 안의 투찰만 센다. '전체'면 since 가 비어 모두 센다.
  const recent = since ? bids.filter((bid) => (bid.openedAt ?? "") >= since) : bids;
  const recentValid = recent.filter((bid) => bid.rank !== null);
  const charted = inPeriod.filter((bid) => bid.openedAt);
  return {
    name,
    bidCount: recent.length,
    validCount: recentValid.length,
    winCount: recent.filter((bid) => bid.won).length,
    years: yearlySummary(clean),
    points: charted.map((bid) => ({ t: new Date(bid.openedAt as string).getTime(), price: bid.tonPrice as number, label: bid.noticeName, won: bid.won, tons: bid.tons, resultId: bid.resultId })),
    rows: bids.map((bid) => ({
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
      bundle: bundles.get(bid.resultId) ?? null,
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

  // 카드와 그래프의 기간. 기본은 최근 3년이다.
  // 예전에 있던 '전체'(period=all)는 지금의 5년으로 읽는다.
  const periodParam = one(params.period) === "all" ? "60" : one(params.period);
  const period = COMPANY_PERIODS.find((p) => p.value === periodParam) ?? COMPANY_DEFAULT_PERIOD;
  const since = periodSince(period, new Date());
  // 수의계약과 경쟁입찰은 단가 수준이 달라 갈라 본다. 낙찰 단가 화면와 같게 기본은 경쟁입찰이고, 계약방법이 빈 공고는 '전체'에서만 보인다.
  const methodParam = one(params.method);
  const method = methodParam ? parseMethodGroup(methodParam) : METHOD_GROUPS[2];
  const itemBids = item ? allBids.filter((bid) => bid.itemId === item.id) : [];
  const methodCounts = { all: itemBids.length, private: pickByMethod(itemBids, "private").length, open: pickByMethod(itemBids, "open").length };
  const bundles = new Map(trend.setAside.filter((point) => point.kind === "bundle").map((point) => [point.resultId, point.reason]));

  const shown = one(params.show);
  const picked = shown ? shown.split(",") : ["them", "us"];
  const initialShow: ChartShow = { them: picked.includes("them"), us: picked.includes("us"), both: picked.includes("both") };

  return (
    <>
      <p className="mb-2 text-body">
        <Link href="/bid/company" className="font-semibold text-muted hover:text-brand-navy">
          ← 업체 목록
        </Link>
      </p>
      <PageHead title={name} />
      {currentSource() === "sample" && <SampleNotice />}

      {item ? (
        <CompanyDetailView
          // 품목·계약방법·기간을 바꾸면 화면 안의 상태(그래프 단추, 투찰 내역의 쪽)를 처음으로 돌린다.
          key={`${item.id}-${method.value}-${period.value}`}
          bizNo={bizNo}
          items={myItems}
          item={item}
          them={sideOf(name, pickByMethod(allBids, method.value), item.id, since, bundles)}
          us={ownNo ? sideOf(nameOf(ownStats, "우리 회사"), pickByMethod(ownBids, method.value), item.id, since, bundles) : null}
          periodValue={period.value}
          methodValue={method.value}
          methodCounts={methodCounts}
          initialShow={initialShow}
        />
      ) : (
        <Panel>
          <p className="py-10 text-center text-muted">수집 품목에 해당하는 투찰이 없습니다.</p>
        </Panel>
      )}
    </>
  );
}
