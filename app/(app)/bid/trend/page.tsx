import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { SampleNotice } from "../_components/badges";
import { ItemSelect } from "../_components/item-select";
import { Segmented } from "../_components/segmented";
import { TrendChart } from "../_components/trend-chart";
import { METHOD_GROUPS, parseMethodGroup, pickByMethod } from "../_lib/contract-method";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatDate, formatNumber, formatWon } from "../_lib/format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";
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
  // 이 화면은 품목을 하나만 본다. 단가 수준이 품목마다 달라 겹쳐 보거나 섞어 계산하지 않는다. 고르지 않았으면 첫 품목이다.
  const item = items.find((one) => one.id === itemIds[0]) ?? items[0];
  const period = PERIODS.find((p) => p.value === one(params.period)) ?? PERIODS[4];
  const since = periodSince(period, now);
  // 공고 상세의 예상 낙찰 단가와 같은 함수로 계산한다.
  const periodPoints = pickPoints(trend.points, { itemId: item?.id, since });
  // 수의계약과 경쟁입찰은 단가 수준이 달라 갈라 볼 수 있게 한다. 계약방법이 빈 공고는 '전체'에서만 보인다.
  const method = parseMethodGroup(one(params.method));
  const points = pickByMethod(periodPoints, method.value);
  const methodCount = (value: "private" | "open") => pickByMethod(periodPoints, value).length;
  // 묶음 공고와 값을 믿기 어려운 점은 통계에서 빼고 따로 보여 준다.
  const setAside = pickPoints(trend.setAside, { itemId: item?.id, since });
  const href = (next: { item?: number; period?: string; method?: string }) => {
    const query = new URLSearchParams();
    const itemId = next.item ?? item?.id;
    if (itemId) query.set("item", String(itemId));
    query.set("period", next.period ?? period.value);
    const methodValue = next.method ?? method.value;
    if (methodValue !== "all") query.set("method", methodValue);
    return `/bid/trend?${query}`;
  };
  const stats = priceStats(points);
  const medians = monthlyMedians(points);
  // 화면 위 큰 숫자: 가장 최근 달의 중앙값과, 기간 첫 달에서 얼마나 달라졌는지.
  const lastMonth = medians.at(-1) ?? null;
  const firstMonth = medians.length > 1 ? medians[0] : null;
  const change = lastMonth && firstMonth ? ((lastMonth.median - firstMonth.median) / firstMonth.median) * 100 : null;
  const recent = [...points].reverse();
  const highMonth = medians.length ? medians.reduce((a, b) => (b.median > a.median ? b : a)) : null;
  const lowMonth = medians.length ? medians.reduce((a, b) => (b.median < a.median ? b : a)) : null;
  const itemName = item?.name ?? "이 품목";
  const periodText = period.months ? `최근 ${period.label}` : "받은 자료 전체";
  const methodText = method.value === "all" ? "" : ` ${method.label}`;
  const toChart = (basis: "contract" | "award") =>
    points.filter((point) => point.basis === basis).map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName }));

  return (
    <>
      <PageHead title="단가 추세" note="톤당 단가는 부가세를 뺀 값입니다" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemSelect items={items.map((one) => ({ id: one.id, name: one.name, href: href({ item: one.id }) }))} selectedId={item?.id} />
          <Segmented label="계약방법" options={METHOD_GROUPS.map((group) => ({ label: group.label, href: href({ method: group.value }), active: group.value === method.value }))} />
          <Segmented label="기간" options={PERIODS.map((p) => ({ label: p.label, href: href({ period: p.value }), active: p.value === period.value }))} />
        </div>

        {lastMonth && (
          <div className="mb-4">
            <p className="text-[14px] text-ink">
              {itemName}의 {periodText}{methodText} 낙찰 단가는 {lastMonth.month} 중앙값이 <b>{formatWon(lastMonth.median)}</b>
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

        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="기간 전체 중앙값" value={stats ? formatWon(stats.median) : "-"} sub={`공고 ${formatNumber(points.length)}건 · 계약 ${formatNumber(stats?.contractCount ?? 0)}건, 계약 전 ${formatNumber(stats?.awardCount ?? 0)}건`} />
          <Stat label="보통 범위(가운데 절반)" value={stats ? `${formatWon(stats.low)} ~ ${formatWon(stats.high)}` : "-"} sub={stats ? `최저 ${formatWon(stats.min)} · 최고 ${formatWon(stats.max)}` : undefined} />
          <Stat label="가장 높은 달" value={highMonth ? formatWon(highMonth.median) : "-"} sub={highMonth ? `${highMonth.month} · 공고 ${formatNumber(highMonth.count)}건` : undefined} />
          <Stat label="가장 낮은 달" value={lowMonth ? formatWon(lowMonth.median) : "-"} sub={lowMonth ? `${lowMonth.month} · 공고 ${formatNumber(lowMonth.count)}건` : undefined} />
        </div>

        {recent.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는{methodText} 낙찰이 없습니다. 기간을 넓히거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : (
          <TrendChart contractPoints={toChart("contract")} awardPoints={toChart("award")} medians={medians} />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          선은 달마다의 중앙값이고, 흐린 점 하나가 공고 하나입니다. 선 위 숫자는 가장 높은 달, 가장 낮은 달, 마지막 달의 값입니다. 계약정보가 있으면 계약 업체의 단가를, 없으면 최종 낙찰자의 단가를 씁니다. 톤수를 알 수 없는 공고(품목 여러 개, &lsquo;1식&rsquo; 등)는 뺐습니다:
          전체 품목 합쳐 {formatNumber(trend.excluded)}건 제외, {formatNumber(trend.points.length)}건 사용.
        </p>
        <p className="mt-1 text-[12.5px] text-muted">
          이 품목, 이 기간의 공고 {formatNumber(periodPoints.length)}건 가운데 수의계약 {formatNumber(methodCount("private"))}건, 경쟁입찰(제한·일반·지명경쟁) {formatNumber(methodCount("open"))}건입니다. 수의계약은 대체로 물량이 작아 두 쪽의 단가를 그대로 견주기는 어렵습니다.
        </p>
        {setAside.length > 0 && (
          <details className="mt-2">
            <summary className="cursor-pointer text-[12.5px] font-semibold text-brand-navy">
              이 품목, 이 기간에서 뺀 공고 {formatNumber(setAside.length)}건 보기(묶음 공고 {formatNumber(setAside.filter((point) => point.kind === "bundle").length)}건, 확인 필요 {formatNumber(setAside.filter((point) => point.kind === "check").length)}건)
            </summary>
            <p className="mt-1 text-[12.5px] text-muted">
              묶음 공고는 여러 물건을 한 금액으로 산 공고라 톤으로 나눈 값이 이 품목의 단가가 아닙니다. 공고명으로 가려서 놓치거나 잘못 걸린 공고가 있을 수 있습니다. 확인 필요는 수량이 아주 작거나 값이 품목 중앙값보다 지나치게 큰 공고입니다.
            </p>
            <div className="mt-1 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12px] text-faint">
                    <th className="px-2 py-1.5 font-semibold">개찰일</th>
                    <th className="px-2 py-1.5 font-semibold">공고명</th>
                    <th className="px-2 py-1.5 font-semibold">뺀 이유</th>
                    <th className="px-2 py-1.5 text-right font-semibold">톤수</th>
                    <th className="px-2 py-1.5 text-right font-semibold">톤당 값</th>
                  </tr>
                </thead>
                <tbody>
                  {[...setAside].reverse().map((point) => (
                    <tr key={point.resultId} className="border-b border-line-soft align-top">
                      <td className="px-2 py-1.5 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
                      <td className="px-2 py-1.5">
                        <Link href={`/bid/result/detail?id=${point.resultId}`} className="font-semibold text-brand-navy hover:underline">
                          {point.noticeName}
                        </Link>
                      </td>
                      <td className="px-2 py-1.5 text-muted">{point.reason}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap text-ink">{point.tons ? formatNumber(point.tons, 1) : "-"}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap text-muted">{formatWon(point.tonPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        <p className="mt-1 text-[12px] text-faint">출처: 조달청 나라장터 개찰 결과와 계약 정보 · 톤당 단가, 부가세 제외 · {formatDate(now.toISOString())} 기준</p>
      </Panel>

      {recent.length > 0 && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">최근 낙찰</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 font-semibold">계약방법</th>
                  <th className="px-2 py-2 font-semibold">실제 공급 업체</th>
                  <th className="px-2 py-2 text-right font-semibold">톤수</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가</th>
                </tr>
              </thead>
              <tbody>
                {recent.slice(0, 50).map((point) => (
                    <tr key={point.resultId} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
                      <td className="px-2 py-2">
                        <Link href={`/bid/result/detail?id=${point.resultId}`} className="font-semibold text-brand-navy hover:underline">
                          {point.noticeName}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-muted">{point.instName ?? "-"}</td>
                      <td className="px-2 py-2 whitespace-nowrap text-muted">{point.contractMethod ?? "-"}</td>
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
