import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { SampleNotice } from "../_components/badges";
import { BidNav } from "../_components/bid-nav";
import { TrendChart } from "../_components/trend-chart";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatDate, formatNumber, formatWon } from "../_lib/format";
import { currentSource, listItems } from "../_lib/queries";
import { loadTrend, median, monthlyMedians } from "../_lib/trend";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default function BidTrendPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense>
      <Screen searchParams={searchParams} />
    </Suspense>
  );
}

const PERIODS = [
  { value: "1", label: "1개월", months: 1 },
  { value: "3", label: "3개월", months: 3 },
  { value: "6", label: "6개월", months: 6 },
  { value: "12", label: "1년", months: 12 },
  { value: "all", label: "전체", months: null },
] as const;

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

  const itemId = Number(one(params.item)) || items[0]?.id;
  const period = PERIODS.find((p) => p.value === one(params.period)) ?? PERIODS[4];
  const since = period.months ? new Date(now.getTime() - period.months * 30.4375 * 24 * 60 * 60 * 1000).toISOString() : "";

  const ofItem = trend.points.filter((point) => point.itemId === itemId);
  const points = ofItem.filter((point) => point.openedAt >= since);
  const prices = points.map((point) => point.tonPrice);
  const medians = monthlyMedians(points);
  const toChart = (basis: "contract" | "award") =>
    points.filter((point) => point.basis === basis).map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName }));
  const href = (change: { item?: number; period?: string }) => `/bid/trend?item=${change.item ?? itemId ?? ""}&period=${change.period ?? period.value}`;
  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[13px] ${active ? "border-brand-navy bg-brand-navy font-bold text-white" : "border-line bg-white font-semibold text-muted hover:text-brand-navy"}`;

  return (
    <>
      <BidNav current="/bid/trend" />
      <PageHead title="단가 추세" note="톤당 단가는 부가세를 뺀 값입니다" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {items.map((item) => (
            <Link key={item.id} href={href({ item: item.id })} className={tab(item.id === itemId)}>
              {item.name}
            </Link>
          ))}
          <span className="mx-1 text-line">|</span>
          {PERIODS.map((p) => (
            <Link key={p.value} href={href({ period: p.value })} className={tab(p.value === period.value)}>
              {p.label}
            </Link>
          ))}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="중앙값" value={prices.length ? formatWon(median(prices)) : "-"} sub={`공고 ${formatNumber(points.length)}건`} />
          <Stat label="가장 낮은 단가" value={prices.length ? formatWon(Math.min(...prices)) : "-"} />
          <Stat label="가장 높은 단가" value={prices.length ? formatWon(Math.max(...prices)) : "-"} />
          <Stat label="실제 공급 업체 기준" value={`${formatNumber(points.filter((p) => p.basis === "contract").length)}건`} sub={`계약 전(최종 낙찰자 기준) ${formatNumber(points.filter((p) => p.basis === "award").length)}건`} />
        </div>

        {points.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는 낙찰이 없습니다. 기간을 넓히거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : (
          <TrendChart contractPoints={toChart("contract")} awardPoints={toChart("award")} medians={medians} />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          점 하나가 공고 하나입니다. 계약정보가 있으면 계약 업체의 단가를, 없으면 최종 낙찰자의 단가를 씁니다. 톤수를 알 수 없는 공고(품목 여러 개, &lsquo;1식&rsquo; 등)는 뺐습니다:
          전체 품목 합쳐 {formatNumber(trend.excluded)}건 제외, {formatNumber(trend.points.length)}건 사용.
        </p>
      </Panel>

      {points.length > 0 && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">최근 낙찰</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[12.5px] text-faint">
                  <th className="px-2 py-2 font-semibold">개찰일</th>
                  <th className="px-2 py-2 font-semibold">공고명</th>
                  <th className="px-2 py-2 font-semibold">수요기관</th>
                  <th className="px-2 py-2 font-semibold">실제 공급 업체</th>
                  <th className="px-2 py-2 text-right font-semibold">톤수</th>
                  <th className="px-2 py-2 text-right font-semibold">톤당 단가</th>
                </tr>
              </thead>
              <tbody>
                {[...points]
                  .reverse()
                  .slice(0, 50)
                  .map((point) => (
                    <tr key={point.resultId} className="border-b border-line-soft align-top">
                      <td className="px-2 py-2 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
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
          {points.length > 50 && <p className="mt-2 text-[12.5px] text-faint">최근 50건만 보여 줍니다.</p>}
        </Panel>
      )}

      {backfill && (
        <Panel>
          <h2 className="mb-2 text-[15px] font-extrabold text-ink">과거 자료 받기</h2>
          <p className="mb-3 text-[12.5px] text-muted">
            최근 주부터 거꾸로 5년 치의 공고와 낙찰을 받습니다. 조달청 API는 하루 호출 한도가 있어 오늘 상한을 정해 나눠 받습니다. 전체 순위는 개찰 결과 화면에서 공고를 열 때 따로 받습니다.
          </p>
          <BackfillPanel initial={backfill} defaultCap={DEFAULT_DAILY_CAP} />
        </Panel>
      )}
    </>
  );
}
