import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { SampleNotice } from "../_components/badges";
import { ItemPicker } from "../_components/item-picker";
import { Segmented } from "../_components/segmented";
import { TrendChart } from "../_components/trend-chart";
import { TrendCompareChart } from "../_components/trend-compare-chart";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatDate, formatNumber, formatWon } from "../_lib/format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";
import { SERIES_COLORS } from "../_lib/series-colors";
import { PERIODS, periodSince, pickPoints, priceStats } from "../_lib/estimate";
import { loadTrend, monthlyMedians } from "../_lib/trend";
import { G2B_DAILY_LIMIT } from "../_lib/usage";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidTrendPage({ searchParams }: { searchParams: SearchParams }) {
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

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const now = new Date();
  const source = currentSource();

  const [items, trend, backfill] = await Promise.all([listItems(), loadTrend(), source === "g2b" ? getBackfillState(now) : Promise.resolve(null)]);

  const itemIds = parseItemIds(
    one(params.item),
    items.map((item) => item.id),
  );
  // 이 화면에는 '전체 품목'이 없다. 고르지 않았으면 첫 품목을 본다.
  const picked = items.filter((item) => (itemIds.length > 0 ? itemIds.includes(item.id) : item.id === items[0]?.id));
  const itemText = picked.map((item) => item.id).join(",");
  const period = PERIODS.find((p) => p.value === one(params.period)) ?? PERIODS[4];
  const since = periodSince(period, now);
  const summarize = (itemId: number | undefined) => {
    // 공고 상세의 예상 낙찰 단가와 같은 함수로 계산한다.
    const points = pickPoints(trend.points, { itemId, since });
    const medians = monthlyMedians(points);
    // 화면 위 큰 숫자: 가장 최근 달의 중앙값과, 기간 첫 달에서 얼마나 달라졌는지.
    const lastMonth = medians.at(-1) ?? null;
    const firstMonth = medians.length > 1 ? medians[0] : null;
    const change = lastMonth && firstMonth ? ((lastMonth.median - firstMonth.median) / firstMonth.median) * 100 : null;
    return { points, stats: priceStats(points), medians, lastMonth, firstMonth, change };
  };
  // 품목마다 따로 계산한다. 단가 수준이 품목마다 달라 섞어서 중앙값을 내지 않는다. 색은 품목 목록의 순서를 따른다.
  const summaries = picked.map((item) => {
    const order = items.findIndex((one) => one.id === item.id);
    return { item, color: SERIES_COLORS[order % SERIES_COLORS.length], dashed: order >= SERIES_COLORS.length, ...summarize(item.id) };
  });
  const compare = summaries.length > 1;
  // 품목 하나만 볼 때 쓰는 값
  const { points, stats, medians, lastMonth, firstMonth, change } = summaries[0] ?? summarize(undefined);
  const recent = compare ? summaries.flatMap((summary) => summary.points).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1)) : [...points].reverse();
  const nameOf = new Map(items.map((item) => [item.id, item.name]));
  const highMonth = medians.length ? medians.reduce((a, b) => (b.median > a.median ? b : a)) : null;
  const lowMonth = medians.length ? medians.reduce((a, b) => (b.median < a.median ? b : a)) : null;
  const itemName = picked[0]?.name ?? "이 품목";
  const periodText = period.months ? `최근 ${period.label}` : "받은 자료 전체";
  const toChart = (basis: "contract" | "award") =>
    points.filter((point) => point.basis === basis).map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName }));

  return (
    <>
      <PageHead title="단가 추세" note="톤당 단가는 부가세를 뺀 값입니다" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemPicker
            key={itemText}
            path="/bid/trend"
            required
            items={items.map((item) => ({ id: item.id, name: item.name }))}
            selected={picked.map((item) => item.id)}
            baseQuery={`period=${period.value}`}
          />
          <Segmented label="기간" options={PERIODS.map((p) => ({ label: p.label, href: `/bid/trend?item=${itemText}&period=${p.value}`, active: p.value === period.value }))} />
        </div>

        {compare && (
          <div className="mb-4 overflow-x-auto">
            <p className="mb-2 text-[14px] text-ink">
              고른 품목 {summaries.length}개의 {periodText} 낙찰 단가입니다. 품목마다 단가 수준이 달라 따로 계산했습니다.
            </p>
            <table className="w-full min-w-[760px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">품목</th>
                  <th className="px-2 py-2 text-right font-semibold">최근 달 중앙값</th>
                  <th className="px-2 py-2 text-right font-semibold">기간 첫 달 대비</th>
                  <th className="px-2 py-2 text-right font-semibold">기간 전체 중앙값</th>
                  <th className="px-2 py-2 text-right font-semibold">보통 범위(가운데 절반)</th>
                  <th className="px-2 py-2 text-right font-semibold">공고</th>
                </tr>
              </thead>
              <tbody>
                {summaries.map((summary) => (
                  <tr key={summary.item.id} className="border-b border-line-soft">
                    <td className="px-2 py-2 font-semibold whitespace-nowrap text-ink">
                      <span aria-hidden className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-[0px]" style={{ backgroundColor: summary.color }} />
                      {summary.item.name}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {summary.lastMonth ? (
                        <>
                          <b className="text-[15px] text-ink">{formatWon(summary.lastMonth.median)}</b>
                          <span className="ml-1.5 text-[12px] text-faint">
                            {summary.lastMonth.month} · {formatNumber(summary.lastMonth.count)}건
                          </span>
                        </>
                      ) : (
                        <span className="text-faint">-</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-ink">
                      {summary.change === null ? <span className="text-faint">-</span> : `${summary.change > 0 ? "▲" : summary.change < 0 ? "▼" : ""} ${Math.abs(summary.change).toFixed(1)}%`}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-ink">{summary.stats ? formatWon(summary.stats.median) : "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{summary.stats ? `${formatWon(summary.stats.low)} ~ ${formatWon(summary.stats.high)}` : "-"}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap text-muted">{formatNumber(summary.points.length)}건</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!compare && lastMonth && (
          <div className="mb-4">
            <p className="text-[14px] text-ink">
              {itemName}의 {periodText} 낙찰 단가는 {lastMonth.month} 중앙값이 <b>{formatWon(lastMonth.median)}</b>
              {change === null ? "입니다." : Math.abs(change) < 0.05 ? `이고, 기간 첫 달(${firstMonth!.month})과 같습니다.` : `이고, 기간 첫 달(${firstMonth!.month})보다 ${Math.abs(change).toFixed(1)}% ${change > 0 ? "올랐습니다" : "내렸습니다"}.`}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[34px] leading-none font-extrabold tracking-[-0.02em] text-ink">{formatWon(lastMonth.median)}</span>
              <span className="text-[13px] text-muted">
                {lastMonth.month} 중앙값 · 톤당 · 공고 {formatNumber(lastMonth.count)}건
              </span>
              {change !== null && (
                <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${change > 0 ? "bg-red-50 text-red-700" : change < 0 ? "bg-brand-sky-pale text-brand-navy" : "bg-line-soft text-muted"}`}>
                  {change > 0 ? "▲" : change < 0 ? "▼" : ""} {Math.abs(change).toFixed(1)}% <span className="font-semibold">기간 첫 달 대비</span>
                </span>
              )}
            </div>
            {lastMonth.count < 3 && <p className="mt-1.5 text-[12.5px] font-semibold text-amber-800">{lastMonth.month}은 공고가 {lastMonth.count}건뿐이라 값이 크게 흔들릴 수 있습니다. 아래 기간 전체 중앙값과 함께 보세요.</p>}
          </div>
        )}

        {!compare && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="기간 전체 중앙값" value={stats ? formatWon(stats.median) : "-"} sub={`공고 ${formatNumber(points.length)}건 · 계약 ${formatNumber(stats?.contractCount ?? 0)}건, 계약 전 ${formatNumber(stats?.awardCount ?? 0)}건`} />
          <Stat label="보통 범위(가운데 절반)" value={stats ? `${formatWon(stats.low)} ~ ${formatWon(stats.high)}` : "-"} sub={stats ? `최저 ${formatWon(stats.min)} · 최고 ${formatWon(stats.max)}` : undefined} />
          <Stat label="가장 높은 달" value={highMonth ? formatWon(highMonth.median) : "-"} sub={highMonth ? `${highMonth.month} · 공고 ${formatNumber(highMonth.count)}건` : undefined} />
          <Stat label="가장 낮은 달" value={lowMonth ? formatWon(lowMonth.median) : "-"} sub={lowMonth ? `${lowMonth.month} · 공고 ${formatNumber(lowMonth.count)}건` : undefined} />
        </div>
        )}

        {recent.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는 낙찰이 없습니다. 기간을 넓히거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : compare ? (
          <TrendCompareChart series={summaries.filter((summary) => summary.medians.length > 0).map((summary) => ({ name: summary.item.name, color: summary.color, dashed: summary.dashed, medians: summary.medians }))} />
        ) : (
          <TrendChart contractPoints={toChart("contract")} awardPoints={toChart("award")} medians={medians} />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          {compare ? "선 하나가 품목 하나의 달마다 중앙값이고, 선 끝 숫자는 마지막 달의 값입니다. 공고마다의 점은 품목을 하나만 골랐을 때 보입니다." : "선은 달마다의 중앙값이고, 흐린 점 하나가 공고 하나입니다. 선 위 숫자는 가장 높은 달, 가장 낮은 달, 마지막 달의 값입니다."} 계약정보가 있으면 계약 업체의 단가를, 없으면 최종 낙찰자의 단가를 씁니다. 톤수를 알 수 없는 공고(품목 여러 개, &lsquo;1식&rsquo; 등)는 뺐습니다:
          전체 품목 합쳐 {formatNumber(trend.excluded)}건 제외, {formatNumber(trend.points.length)}건 사용.
        </p>
        <p className="mt-1 text-[12px] text-faint">출처: 조달청 나라장터 개찰 결과와 계약 정보 · 톤당 단가, 부가세 제외 · {formatDate(now.toISOString())} 기준</p>
      </Panel>

      {recent.length > 0 && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">최근 낙찰</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  {compare && <th className="px-2 py-2 font-semibold">품목</th>}
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 font-semibold">실제 공급 업체</th>
                  <th className="px-2 py-2 text-right font-semibold">톤수</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가</th>
                </tr>
              </thead>
              <tbody>
                {recent.slice(0, 50).map((point) => (
                    <tr key={point.resultId} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
                      {compare && <td className="px-2 py-2 whitespace-nowrap text-muted">{(point.itemId && nameOf.get(point.itemId)) || "-"}</td>}
                      <td className="px-2 py-2">
                        <Link href={`/bid/result/detail?id=${point.resultId}`} className="font-semibold text-brand-navy hover:underline">
                          {point.noticeName}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-muted">{point.instName ?? "-"}</td>
                      <td className="px-2 py-2 text-ink">
                        {point.suppliers.join(", ") || "-"}
                        {point.basis === "award" && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11.5px] font-bold text-faint">계약 전</span>}
                      </td>
                      <td className="px-2 py-2 text-right whitespace-nowrap text-ink">{point.tons ? formatNumber(point.tons, 1) : "-"}</td>
                      <td className="px-2 py-2 text-right font-semibold whitespace-nowrap text-ink">{formatWon(point.tonPrice)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {recent.length > 50 && <p className="mt-2 text-[12.5px] text-faint">최근 50건만 보여 줍니다.</p>}
        </Panel>
      )}

      {backfill && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">과거 자료 받기</h2>
          <p className="mb-3 text-[12.5px] text-muted">
            최근 주부터 거꾸로 5년 치의 공고와 낙찰을 받습니다. 조달청 API는 하루 호출 한도가 있어 오늘 상한을 정해 나눠 받습니다. 전체 순위는 개찰 결과 화면에서 공고를 열 때 따로 받습니다.
          </p>
          <BackfillPanel initial={backfill} defaultCap={DEFAULT_DAILY_CAP} maxCap={G2B_DAILY_LIMIT} />
        </Panel>
      )}
    </>
  );
}
