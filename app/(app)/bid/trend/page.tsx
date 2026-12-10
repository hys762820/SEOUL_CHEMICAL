import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { SampleNotice } from "../_components/badges";
import { ChoicePicker } from "../_components/choice-picker";
import { Segmented } from "../_components/segmented";
import { TrendChart } from "../_components/trend-chart";
import { METHOD_GROUPS, parseMethodGroup, pickByMethod } from "../_lib/contract-method";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatDate, formatNumber, formatWon } from "../_lib/format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";
import { MIN_ESTIMATE_COUNT, PERIODS, periodSince, pickPoints } from "../_lib/estimate";
import { FLOOR_FILTERS, parseFloorFilter, pickByFloor, seasonLabel, seasonSummaries, seasonToDate, seasonYear } from "../_lib/season";
import { GRADES, isGradedItem, parseGrade } from "../_lib/grade";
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
  // 가성소다는 농도에 따라 값이 세 배 가까이 달라 농도 구간 하나씩만 본다. 고르지 않았으면 공고가 가장 많은 구간이다.
  const allItemPoints = pickPoints(trend.points, { itemId: item?.id, since: "" });
  const graded = isGradedItem(item?.name);
  const gradeCounts = new Map(GRADES.map((one) => [one.value, allItemPoints.filter((point) => point.grade === one.value).length]));
  const busiestGrade = GRADES.filter((one) => one.value !== "unknown").reduce((best, one) => ((gradeCounts.get(one.value) ?? 0) > (gradeCounts.get(best.value) ?? 0) ? one : best), GRADES[0]);
  const grade = graded ? (parseGrade(one(params.grade)) ?? busiestGrade) : null;
  const itemPoints = grade ? allItemPoints.filter((point) => point.grade === grade.value) : allItemPoints;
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
  const setAside = pickPoints(trend.setAside, { itemId: item?.id, since }).filter((point) => !grade || point.grade === grade.value);
  const href = (next: { item?: number; period?: string; method?: string; grade?: string; floor?: string }) => {
    const query = new URLSearchParams();
    const itemId = next.item ?? item?.id;
    if (itemId) query.set("item", String(itemId));
    query.set("period", next.period ?? period.value);
    query.set("method", next.method ?? method.value);
    const floorValue = next.floor ?? floor.value;
    if (floorValue !== "all") query.set("floor", floorValue);
    // 품목을 바꾸면 농도는 그 품목의 기본값으로 돌아간다.
    const gradeValue = next.item ? next.grade : (next.grade ?? grade?.value);
    if (gradeValue) query.set("grade", gradeValue);
    return `/bid/trend?${query}`;
  };
  // 화면 위 큰 숫자: 이번 겨울철 지금까지의 중앙값과, 지난 철 같은 시점까지의 중앙값 대비 변화.
  const toDate = seasonToDate(filtered, now);
  const seasons = seasonSummaries(filtered);
  const sinceTime = since ? Date.parse(since) : -Infinity;
  const recent = [...points].reverse();
  const itemName = item?.name ?? "이 품목";
  const conditionText = [grade?.label ?? "", method.value === "all" ? "" : method.label, floor.value === "all" ? "" : floor.label].filter(Boolean).join(", ");
  const conditionSuffix = conditionText ? `(${conditionText})` : "";
  const toChart = (list: typeof points) => list.map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName, tons: point.tons, href: `/bid/result/detail?id=${point.resultId}` }));

  return (
    <>
      <PageHead title="단가 추세" note="톤당 단가는 부가세를 뺀 값입니다" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ChoicePicker
            path="/bid/trend"
            baseQuery={new URLSearchParams({ period: period.value }).toString()}
            firstBoundQuery={grade ? new URLSearchParams({ grade: grade.value }).toString() : undefined}
            groups={[
              { key: "item", title: "품목", options: items.map((one) => ({ value: String(one.id), label: one.name })), selected: String(item?.id ?? "") },
              { key: "method", title: "계약방법", options: METHOD_GROUPS.map((group) => ({ value: group.value, label: group.label })), selected: method.value, hideInLabel: "all" },
              { key: "floor", title: "하한율", options: FLOOR_FILTERS.map((one) => ({ value: one.value, label: one.label })), selected: floor.value, omitValue: "all" },
            ]}
          />
          {grade && <Segmented label="농도" options={GRADES.map((one) => ({ label: `${one.label} ${formatNumber(gradeCounts.get(one.value) ?? 0)}`, href: href({ grade: one.value }), active: one.value === grade.value }))} />}
          <Segmented label="기간" options={PERIODS.map((p) => ({ label: p.label, href: href({ period: p.value }), active: p.value === period.value }))} />
        </div>

        {toDate ? (
          <div className="mb-4">
            <p className="text-[14px] text-ink">
              {itemName}{conditionSuffix}의 이번 {seasonLabel(toDate.year)} 낙찰 단가 중앙값은 <b>{formatWon(toDate.median)}</b>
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

        {grade && (
          <p className="mb-3 text-[12.5px] text-muted">
            {itemName}는 농도(4.5%~50%)에 따라 낙찰 단가가 세 배 가까이 달라 농도 구간별로 나눠 봅니다. 농도는 공고명과 규격에 적힌 %로 읽고, 적혀 있지 않은 공고는 &lsquo;농도 모름&rsquo;에 둡니다.
          </p>
        )}


        {recent.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는 낙찰{conditionSuffix}이 없습니다. 기간이나 단추를 바꾸거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : (
          <TrendChart
            floorPoints={toChart(points.filter((point) => point.hasFloor))}
            noFloorPoints={toChart(points.filter((point) => !point.hasFloor))}
            from={since ? sinceTime : null}
            to={now.getTime()}
          />
        )}
        <p className="mt-3 text-[12.5px] text-muted">
          그래프에는 고른 기간에 낙찰된 공고를 모두 점으로 찍고, 달마다 낙찰 단가의 가운데 값(중앙값)을 선으로 이었습니다. 공고가 3건보다 적은 달은 값이 크게 흔들려 값을 내지 않고, 그 구간은 흐린 점선으로 건너뜁니다. 회색 네모는 하한율이 없는 공고(희망수량경쟁 등)입니다. 낙찰 단가는 최종 낙찰자의 낙찰 금액을 톤으로 나눈 값이며, 계약 금액은 쓰지 않습니다. 톤수를 알 수 없는 공고(품목 여러 개, &lsquo;1식&rsquo; 등)는 점을 찍지 못해 뺐습니다(모든 품목·모든 기간을 합쳐 {formatNumber(trend.excluded)}건).
        </p>
        <p className="mt-1 text-[12.5px] text-muted">
          이 품목, 이 기간의 공고 {formatNumber(periodPoints.length)}건 가운데 수의계약 {formatNumber(methodCount("private"))}건, 경쟁입찰(제한·일반·지명경쟁) {formatNumber(methodCount("open"))}건입니다. 수의계약은 같은 수량에서도 경쟁입찰보다 낙찰 단가가 대체로 높아 나눠 봅니다.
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
            <h3 className="mb-1.5 text-[13.5px] font-extrabold text-ink">겨울철별 낙찰 단가{conditionSuffix}</h3>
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
        <p className="mt-1 text-[12px] text-faint">출처: 조달청 나라장터 개찰 결과 · 톤당 단가, 부가세 제외 · {formatDate(now.toISOString())} 기준</p>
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
                  <th className="px-2 py-2 font-semibold">낙찰 업체</th>
                  <th className="px-2 py-2 text-right font-semibold">톤수</th>
                  <th className="px-2 py-2 text-right font-semibold whitespace-nowrap">낙찰 단가(톤당)</th>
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
                        {point.winner ?? "-"}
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
