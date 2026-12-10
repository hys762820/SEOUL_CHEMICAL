import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { mixedGradeNote } from "../_lib/bundle";
import { SampleNotice } from "../_components/badges";
import { ItemSelect } from "../_components/item-select";
import { Segmented } from "../_components/segmented";
import { TrendChart } from "../_components/trend-chart";
import { METHOD_GROUPS, parseMethodGroup, pickByMethod } from "../_lib/contract-method";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatDate, formatNumber, formatWon } from "../_lib/format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";
import { MIN_ESTIMATE_COUNT, PERIODS, periodSince, pickPoints, priceStats } from "../_lib/estimate";
import { FLOOR_FILTERS, parseFloorFilter, pickByFloor, ROLLING_COUNT, rollingMedian, seasonLabel, seasonSummaries, seasonToDate, seasonYear } from "../_lib/season";
import { loadTrend } from "../_lib/trend";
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
  const period = PERIODS.find((p) => p.value === one(params.period)) ?? PERIODS[3];
  const since = periodSince(period, now);
  // 이 품목의 모든 점. 철별 표와 이동 중앙값은 기간과 상관없이 쌓인 자료 전체로 낸다.
  const itemPoints = pickPoints(trend.points, { itemId: item?.id, since: "" });
  const periodPoints = itemPoints.filter((point) => point.openedAt >= since);
  // 수의계약과 경쟁입찰은 단가 수준이 달라 갈라 본다. 기본은 경쟁입찰이고, 전체는 주소에 method=all 로 적는다.
  // 계약방법이 빈 공고는 '전체'에서만 보인다.
  const methodParam = one(params.method);
  const method = methodParam ? parseMethodGroup(methodParam) : METHOD_GROUPS[2];
  // 하한율이 있는 공고와 없는 공고(희망수량경쟁 등)는 낙찰 단가가 정해지는 방식이 달라 갈라 볼 수 있게 한다.
  const floor = parseFloorFilter(one(params.floor));
  const filtered = pickByFloor(pickByMethod(itemPoints, method.value), floor.value);
  const points = filtered.filter((point) => point.openedAt >= since);
  const methodCount = (value: "private" | "open") => pickByMethod(periodPoints, value).length;
  // 묶음 공고와 값을 믿기 어려운 점은 통계에서 빼고 따로 보여 준다.
  const setAside = pickPoints(trend.setAside, { itemId: item?.id, since });
  const href = (next: { item?: number; period?: string; method?: string; floor?: string }) => {
    const query = new URLSearchParams();
    const itemId = next.item ?? item?.id;
    if (itemId) query.set("item", String(itemId));
    query.set("period", next.period ?? period.value);
    query.set("method", next.method ?? method.value);
    const floorValue = next.floor ?? floor.value;
    if (floorValue !== "all") query.set("floor", floorValue);
    return `/bid/trend?${query}`;
  };
  const stats = priceStats(points);
  // 화면 위 큰 숫자: 이번 겨울철 지금까지의 중앙값과, 지난 철 같은 시점까지의 중앙값 대비 변화.
  const toDate = seasonToDate(filtered, now);
  const seasons = seasonSummaries(filtered);
  const sinceTime = since ? Date.parse(since) : -Infinity;
  const line = rollingMedian(filtered).filter((row) => row.t >= sinceTime);
  const recent = [...points].reverse();
  const itemName = item?.name ?? "이 품목";
  const conditionText = [method.value === "all" ? "" : method.label, floor.value === "all" ? "" : floor.label].filter(Boolean).join(", ");
  const conditionSuffix = conditionText ? `(${conditionText})` : "";
  const toChart = (list: typeof points) => list.map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName }));

  return (
    <>
      <PageHead title="단가 추세" note="톤당 단가는 부가세를 뺀 값입니다" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemSelect items={items.map((one) => ({ id: one.id, name: one.name, href: href({ item: one.id }) }))} selectedId={item?.id} />
          <Segmented label="계약방법" options={METHOD_GROUPS.map((group) => ({ label: group.label, href: href({ method: group.value }), active: group.value === method.value }))} />
          <Segmented label="낙찰방식" options={FLOOR_FILTERS.map((one) => ({ label: one.label, href: href({ floor: one.value }), active: one.value === floor.value }))} />
          <Segmented label="기간" options={PERIODS.map((p) => ({ label: p.label, href: href({ period: p.value }), active: p.value === period.value }))} />
        </div>

        {toDate ? (
          <div className="mb-4">
            <p className="text-[14px] text-ink">
              {itemName}{conditionSuffix}의 이번 {seasonLabel(toDate.year)} 기준 단가 중앙값은 <b>{formatWon(toDate.median)}</b>
              {toDate.change === null || !toDate.last
                ? "입니다. 지난 철 같은 시점의 자료가 없어 견주지 않았습니다."
                : Math.abs(toDate.change) < 0.05
                  ? `이고, 지난 철 같은 시점(${formatNumber(toDate.last.count)}건, ${formatWon(toDate.last.median)})과 같습니다.`
                  : `이고, 지난 철 같은 시점(${formatNumber(toDate.last.count)}건, ${formatWon(toDate.last.median)})보다 ${Math.abs(toDate.change).toFixed(1)}% ${toDate.change > 0 ? "높습니다" : "낮습니다"}.`}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[34px] leading-none font-extrabold tracking-[-0.02em] text-ink">{formatWon(toDate.median)}</span>
              <span className="text-[13px] text-muted">
                이번 철 중앙값 · 톤당, 부가세 제외 · 공고 {formatNumber(toDate.count)}건
              </span>
              {toDate.change !== null && (
                <span className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${toDate.change > 0 ? "bg-red-50 text-red-700" : toDate.change < 0 ? "bg-brand-sky-pale text-brand-navy" : "bg-line-soft text-muted"}`}>
                  {toDate.change > 0 ? "▲" : toDate.change < 0 ? "▼" : ""} {Math.abs(toDate.change).toFixed(1)}% <span className="font-semibold">지난 철 같은 시점 대비</span>
                </span>
              )}
            </div>
            {toDate.count < MIN_ESTIMATE_COUNT && <p className="mt-1.5 text-[12.5px] font-semibold text-amber-800">이번 철 공고가 {toDate.count}건뿐이라 값이 크게 흔들릴 수 있습니다. 아래 철별 표와 함께 보세요.</p>}
            <p className="mt-1 text-[12px] text-faint">겨울철은 7월부터 이듬해 6월까지입니다. 철 안에서도 시기마다 단가가 달라, 지난 철은 오늘 날짜까지의 공고만 견줍니다. 이 값은 품목 전체의 수준이고 공고 하나의 낙찰을 맞히는 값이 아닙니다.</p>
          </div>
        ) : (
          <p className="mb-4 text-[14px] text-muted">
            이번 {seasonLabel(seasonYear(now.toISOString()))}에는 아직 {itemName}{conditionSuffix}의 낙찰이 없습니다.
          </p>
        )}

        {mixedGradeNote(itemName) && <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-800">{mixedGradeNote(itemName)}</p>}

        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Stat label={`${period.months ? `최근 ${period.label}` : "전체 기간"} 중앙값`} value={stats ? formatWon(stats.median) : "-"} sub={`공고 ${formatNumber(points.length)}건 · 계약 ${formatNumber(stats?.contractCount ?? 0)}건, 계약 전 ${formatNumber(stats?.awardCount ?? 0)}건`} />
          <Stat label="보통 범위(가운데 절반)" value={stats ? `${formatWon(stats.low)} ~ ${formatWon(stats.high)}` : "-"} sub={stats ? `최저 ${formatWon(stats.min)} · 최고 ${formatWon(stats.max)} (묶음 공고 뺀 값)` : undefined} />
        </div>

        {recent.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는 낙찰{conditionSuffix}이 없습니다. 기간이나 단추를 바꾸거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : (
          <TrendChart
            contractPoints={toChart(points.filter((point) => point.hasFloor && point.basis === "contract"))}
            awardPoints={toChart(points.filter((point) => point.hasFloor && point.basis === "award"))}
            noFloorPoints={toChart(points.filter((point) => !point.hasFloor))}
            line={line}
            lineCount={ROLLING_COUNT}
          />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          점 하나가 공고 하나이고, 선은 각 공고까지 최근 {ROLLING_COUNT}건의 중앙값입니다(달마다 공고 수가 들쭉날쭉해 월 중앙값 대신 씁니다). 선 끝 숫자가 지금 수준입니다.
          {line.length === 0 && recent.length > 0 && ` 공고가 ${ROLLING_COUNT}건보다 적어 선을 긋지 않았습니다.`} 회색 네모는 하한율이 없는 공고(희망수량경쟁 등)로, 낙찰 단가가 공고마다 크게 다릅니다. 계약정보가 있으면 계약 업체의 단가를, 없으면 최종 낙찰자의
          단가를 씁니다. 톤수를 알 수 없는 공고(품목 여러 개, &lsquo;1식&rsquo; 등)는 뺐습니다: 전체 품목 합쳐 {formatNumber(trend.excluded)}건 제외, {formatNumber(trend.points.length)}건 사용.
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
        {seasons.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-1.5 text-[13.5px] font-extrabold text-ink">겨울철별 기준 단가{conditionSuffix}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12.5px] text-faint">
                    <th className="px-2 py-1.5 font-semibold">겨울철(7월~이듬해 6월)</th>
                    <th className="px-2 py-1.5 text-right font-semibold">중앙값(톤당, 부가세 제외)</th>
                    <th className="px-2 py-1.5 text-right font-semibold">앞 철 대비</th>
                    <th className="px-2 py-1.5 text-right font-semibold">공고</th>
                    {method.value === "all" && <th className="px-2 py-1.5 text-right font-semibold">수의계약</th>}
                    {method.value === "all" && <th className="px-2 py-1.5 text-right font-semibold">경쟁입찰</th>}
                  </tr>
                </thead>
                <tbody>
                  {[...seasons].reverse().map((row) => (
                    <tr key={row.year} className="border-b border-line-soft last:border-b-0">
                      <td className="px-2 py-1.5 text-ink">
                        {row.label}
                        {row.year === toDate?.year && <span className="ml-1.5 text-[12px] text-faint">진행 중</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold text-ink">{formatWon(row.median)}</td>
                      <td className="px-2 py-1.5 text-right text-muted">{row.change === null || row.year === toDate?.year ? "-" : `${row.change > 0 ? "+" : ""}${row.change.toFixed(1)}%`}</td>
                      <td className="px-2 py-1.5 text-right text-muted">{formatNumber(row.count)}건</td>
                      {method.value === "all" && <td className="px-2 py-1.5 text-right text-muted">{formatNumber(row.privateCount)}</td>}
                      {method.value === "all" && <td className="px-2 py-1.5 text-right text-muted">{formatNumber(row.openCount)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1 text-[12px] text-faint">기간 단추와 상관없이 받은 자료 전체로 냅니다. 진행 중인 철은 지금까지의 값이라 앞 철 전체와 견주지 않습니다. 위의 &lsquo;지난 철 같은 시점 대비&rsquo;를 보세요.</p>
          </div>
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
                  <th className="px-2 py-2 text-right font-semibold whitespace-nowrap">기준 단가(톤당)</th>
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
                      <td className="px-2 py-2 whitespace-nowrap text-muted">
                        {point.contractMethod ?? "-"}
                        {!point.hasFloor && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11.5px] font-bold text-faint whitespace-nowrap">하한율 없음</span>}
                      </td>
                      <td className="px-2 py-2 text-ink">
                        {point.suppliers.join(", ") || "-"}
                        {point.basis === "award" && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11.5px] font-bold text-faint whitespace-nowrap">계약 전</span>}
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
