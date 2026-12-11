import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { BackfillPanel } from "../_components/backfill-panel";
import { SampleNotice } from "../_components/badges";
import { ChoicePicker } from "../_components/choice-picker";
import { HelpTip } from "../_components/help-tip";
import { Segmented } from "../_components/segmented";
import { TrendChart } from "../_components/trend-chart";
import { METHOD_GROUPS, parseMethodGroup, pickByMethod } from "../_lib/contract-method";
import { DEFAULT_DAILY_CAP, getBackfillState } from "../_lib/backfill";
import { formatNumber, formatWon } from "../_lib/format";
import { formatDate } from "@/lib/shared/date-format";
import { parseItemIds } from "../_lib/item-param";
import { currentSource, listItems } from "../_lib/queries";
import { PERIODS, periodSince, pickPoints } from "../_lib/estimate";
import { FLOOR_FILTERS, parseFloorFilter, pickByFloor, seasonCounts, seasonYear } from "../_lib/season";
import { GRADES, isGradedItem, parseGrade } from "../_lib/grade";
import { loadTrend } from "../_lib/trend";
import { G2B_DAILY_LIMIT } from "../_lib/usage";
import { lastPageOf, PAGE_SIZE, Pager, parsePage } from "../_components/pager";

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
  // 기간은 단추(1개월~전체)로 고르거나 날짜 두 개(?from=2026-01-01&to=2026-06-30, 서울 날짜, 끝 날짜 포함)로 직접 정한다.
  // 날짜를 하나라도 적으면 단추보다 날짜를 따른다. 시작이 끝보다 늦으면 둘을 바꾼다.
  const dateParam = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");
  const [fromDate, toDate] = [dateParam(one(params.from)), dateParam(one(params.to))].sort((a, b) => (a && b ? a.localeCompare(b) : 0));
  const custom = fromDate !== "" || toDate !== "";
  const since = custom ? (fromDate ? new Date(`${fromDate}T00:00:00+09:00`).toISOString() : "") : periodSince(period, now);
  const untilTime = custom && toDate ? Date.parse(`${toDate}T23:59:59.999+09:00`) : now.getTime();
  /** 고른 기간 안인지. 단추로 고른 기간은 오늘까지다. */
  const inRange = (openedAt: string) => openedAt >= since && Date.parse(openedAt) <= untilTime;
  // 이 품목의 모든 점. 철별 공고 수는 기간과 상관없이 쌓인 자료 전체로 센다.
  // 가성소다는 농도에 따라 값이 세 배 가까이 달라 농도 구간 하나씩만 본다. 고르지 않았으면 공고가 가장 많은 구간이다.
  const allItemPoints = pickPoints(trend.points, { itemId: item?.id, since: "" });
  const graded = isGradedItem(item?.name);
  const gradeCounts = new Map(GRADES.map((one) => [one.value, allItemPoints.filter((point) => point.grade === one.value).length]));
  const busiestGrade = GRADES.filter((one) => one.value !== "unknown").reduce((best, one) => ((gradeCounts.get(one.value) ?? 0) > (gradeCounts.get(best.value) ?? 0) ? one : best), GRADES[0]);
  const grade = graded ? (parseGrade(one(params.grade)) ?? busiestGrade) : null;
  const itemPoints = grade ? allItemPoints.filter((point) => point.grade === grade.value) : allItemPoints;
  const periodPoints = itemPoints.filter((point) => inRange(point.openedAt));
  // 수의계약과 경쟁입찰은 단가 수준이 달라 갈라 본다. 기본은 경쟁입찰이고, 전체는 주소에 method=all 로 적는다.
  // 계약방법이 빈 공고는 '전체'에서만 보인다.
  const methodParam = one(params.method);
  const method = methodParam ? parseMethodGroup(methodParam) : METHOD_GROUPS[2];
  // 하한율이 있는 공고와 없는 공고(희망수량경쟁 등)는 낙찰 단가가 정해지는 방식이 달라 갈라 볼 수 있게 한다.
  const floor = parseFloorFilter(one(params.floor));
  const filtered = pickByFloor(pickByMethod(itemPoints, method.value), floor.value);
  const points = filtered.filter((point) => inRange(point.openedAt));
  // 이 품목, 이 기간의 계약방법별 공고 수. 계약방법 드롭다운에 보인다.
  const methodCount = (value: (typeof METHOD_GROUPS)[number]["value"]) => pickByMethod(periodPoints, value).length;
  // 묶음 공고와 값을 믿기 어려운 점은 통계에서 빼고 따로 보여 준다.
  const setAside = pickPoints(trend.setAside, { itemId: item?.id, since }).filter((point) => (!grade || point.grade === grade.value) && Date.parse(point.openedAt) <= untilTime);
  const href = (next: { item?: number; period?: string; method?: string; grade?: string; floor?: string; p?: number }) => {
    const query = new URLSearchParams();
    const itemId = next.item ?? item?.id;
    if (itemId) query.set("item", String(itemId));
    query.set("period", next.period ?? period.value);
    // 직접 정한 날짜는 기간 단추를 누를 때만 지운다.
    if (!next.period) {
      if (fromDate) query.set("from", fromDate);
      if (toDate) query.set("to", toDate);
    }
    query.set("method", next.method ?? method.value);
    const floorValue = next.floor ?? floor.value;
    if (floorValue !== "all") query.set("floor", floorValue);
    // 품목을 바꾸면 농도는 그 품목의 기본값으로 돌아간다.
    const gradeValue = next.item ? next.grade : (next.grade ?? grade?.value);
    if (gradeValue) query.set("grade", gradeValue);
    // 최근 낙찰의 쪽 번호. 조건을 바꾸면 첫 쪽으로 돌아간다.
    if (next.p && next.p > 1) query.set("p", String(next.p));
    return `/bid/trend?${query}`;
  };
  // 여러 공고의 단가를 묶은 중앙값·평균은 보여 주지 않는다. 공고마다 물량·지역·조건이 달라 한 숫자로 묶으면 부정확하다(2026-12-11 결정).
  // 화면 위에는 고른 기간의 낙찰 공고 수와 가장 최근 낙찰일만 적는다.
  const thisSeason = seasonYear(now);
  // 위 요약 문장은 그래프와 같은 범위(고른 기간)로 센다. points 는 개찰일 순이라 끝이 가장 최근 낙찰이다.
  // 그래프에 찍지 못한 낙찰(묶음 공고, 확인 필요, 톤수를 몰라 단가를 못 낸 공고)도 점과 같은 조건으로 걸러 함께 센다.
  // 그래야 '낙찰 공고 N건 중 그래프에 찍은 M건'이 맞는다. 재입찰은 점과 같이 마지막 개찰 하나만 센다(loadTrend).
  const sameFilter = <T extends { itemId: number | null; openedAt: string; contractMethod: string | null; hasFloor: boolean; grade: string | null }>(list: T[]) =>
    pickByFloor(pickByMethod(list.filter((one) => one.itemId === item?.id && (!grade || one.grade === grade.value) && inRange(one.openedAt)), method.value), floor.value);
  const notGraphed = [...sameFilter(trend.setAside), ...sameFilter(trend.unpriced)];
  const allCount = points.length + notGraphed.length;
  const lastWin = [...points, ...notGraphed].reduce<{ openedAt: string } | undefined>((last, one) => (!last || one.openedAt > last.openedAt ? one : last), undefined);
  const periodText = custom ? `${fromDate || "처음"} ~ ${toDate || "오늘"}` : period.months ? `최근 ${period.label}` : "받아 둔 전체 기간";
  const seasons = seasonCounts(filtered);
  const sinceTime = since ? Date.parse(since) : -Infinity;
  const recent = [...points].reverse();
  const recentPage = parsePage(one(params.p), lastPageOf(recent.length));
  const recentRows = recent.slice((recentPage - 1) * PAGE_SIZE, recentPage * PAGE_SIZE);
  const itemName = item?.name ?? "이 품목";
  const conditionText = [grade?.label ?? "", method.value === "all" ? "" : method.label, floor.value === "all" ? "" : floor.label].filter(Boolean).join(", ");
  const conditionSuffix = conditionText ? `(${conditionText})` : "";
  const toChart = (list: typeof points) => list.map((point) => ({ t: new Date(point.openedAt).getTime(), price: point.tonPrice, label: point.noticeName, tons: point.tons, href: `/bid/result/detail?id=${point.resultId}` }));

  return (
    <>
      <PageHead title="단가 추세" />
      {source === "sample" && <SampleNotice />}

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ChoicePicker
            path="/bid/trend"
            baseQuery={new URLSearchParams({ period: period.value, ...(fromDate ? { from: fromDate } : {}), ...(toDate ? { to: toDate } : {}) }).toString()}
            firstBoundQuery={grade ? new URLSearchParams({ grade: grade.value }).toString() : undefined}
            groups={[
              { key: "item", title: "품목", options: items.map((one) => ({ value: String(one.id), label: one.name })), selected: String(item?.id ?? "") },
              { key: "method", title: "계약방법", options: METHOD_GROUPS.map((group) => ({ value: group.value, label: group.label, count: methodCount(group.value) })), selected: method.value, hideInLabel: "all" },
              { key: "floor", title: "하한율", options: FLOOR_FILTERS.map((one) => ({ value: one.value, label: one.label })), selected: floor.value, omitValue: "all" },
            ]}
          />
          {grade && (
            <span className="flex items-center">
              <Segmented label="농도" options={GRADES.map((one) => ({ label: `${one.label} ${formatNumber(gradeCounts.get(one.value) ?? 0)}`, href: href({ grade: one.value }), active: one.value === grade.value }))} />
              <HelpTip label="농도">
                <span className="block md:whitespace-nowrap">농도(4.5%~50%)에 따라 낙찰 단가가 세 배 가까이 달라 농도 구간별로 나눠 봅니다.</span>
                <span className="block md:whitespace-nowrap">농도는 공고명과 규격에 적힌 %로 읽고, 적혀 있지 않으면 &lsquo;농도 모름&rsquo;에 둡니다.</span>
              </HelpTip>
            </span>
          )}
          {/* 기간 단추와 날짜 고르기는 한 묶음으로 오른쪽에 붙인다. */}
          <div className="ml-auto flex flex-wrap items-center gap-2">
          <Segmented label="기간" options={PERIODS.map((p) => ({ label: p.label, href: href({ period: p.value }), active: !custom && p.value === period.value }))} />
          {/* 날짜로 직접 고르기. 지금 거른 조건은 숨은 칸으로 그대로 넘긴다. */}
          <form action="/bid/trend" className={`flex h-8 items-center gap-1 rounded-md border px-1.5 ${custom ? "border-brand-navy bg-brand-sky-pale" : "border-line bg-white"}`}>
            {item && <input type="hidden" name="item" value={item.id} />}
            <input type="hidden" name="method" value={method.value} />
            {floor.value !== "all" && <input type="hidden" name="floor" value={floor.value} />}
            {grade && <input type="hidden" name="grade" value={grade.value} />}
            <input type="date" name="from" defaultValue={fromDate} aria-label="시작 날짜" className="h-6 rounded border-0 bg-transparent px-1 text-body text-ink" />
            <span className="text-sub text-faint">~</span>
            <input type="date" name="to" defaultValue={toDate} aria-label="끝 날짜" className="h-6 rounded border-0 bg-transparent px-1 text-body text-ink" />
            <button type="submit" className="h-6 rounded bg-brand-navy px-2 text-sub font-bold text-white hover:opacity-90">
              적용
            </button>
          </form>
          </div>
        </div>

        <p className="mb-4 text-body text-ink">
          {lastWin ? (
            <>
              {periodText} 동안 낙찰된 {itemName}{conditionSuffix} 공고는 <b>{formatNumber(allCount)}건</b>이고,{" "}
              {notGraphed.length === 0 ? "모두 그래프에 찍었습니다" : <>그중 톤당 단가를 알 수 있는 <b>{formatNumber(points.length)}건</b>을 그래프에 찍었습니다</>}. 가장 최근 낙찰일은 {formatDate(lastWin.openedAt)}입니다.
            </>
          ) : (
            <>
              {periodText} 동안 낙찰된 {itemName}{conditionSuffix} 공고가 없습니다.
            </>
          )}
          <HelpTip label="요약">
            <span className="block md:whitespace-nowrap">공고마다 물량·지역·조건이 달라 여러 공고의 단가를 평균 같은 한 숫자로 묶지 않습니다.</span>
          </HelpTip>
        </p>



        {recent.length === 0 ? (
          <p className="py-12 text-center text-muted">이 기간에 단가를 계산할 수 있는 낙찰{conditionSuffix}이 없습니다. 기간이나 단추를 바꾸거나 아래에서 과거 자료를 받아 보세요.</p>
        ) : (
          <TrendChart
            floorPoints={toChart(points.filter((point) => point.hasFloor))}
            noFloorPoints={toChart(points.filter((point) => !point.hasFloor))}
            from={since ? sinceTime : null}
            to={untilTime}
            note={[
              "낙찰 단가는 최종 낙찰자의 낙찰 금액을 톤수로 나눈 값입니다(부가세 제외).",
              `톤수를 알 수 없는 공고(품목 여러 개, '1식' 등)는 뺐습니다(모든 품목을 합쳐 ${formatNumber(trend.excluded)}건).`,
              `출처: 조달청 나라장터 개찰 결과, ${formatDate(now.toISOString())} 기준`,
            ]}
          />
        )}
        {setAside.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-body font-semibold text-brand-navy">
              이 품목, 이 기간에서 뺀 공고 {formatNumber(setAside.length)}건 보기(묶음 공고 {formatNumber(setAside.filter((point) => point.kind === "bundle").length)}건, 확인 필요 {formatNumber(setAside.filter((point) => point.kind === "check").length)}건)
            </summary>
            <p className="mt-1 text-sub text-muted">
              묶음 공고는 여러 물건을 한 금액으로 산 공고라 톤으로 나눈 값이 이 품목의 단가가 아닙니다. 공고명으로 가려서 놓치거나 잘못 걸린 공고가 있을 수 있습니다. 확인 필요는 수량이 아주 작거나 톤당 값이 이 품목의 다른 공고들보다 지나치게 큰 공고입니다.
            </p>
            <div className="mt-1 overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-body">
                <thead>
                  <tr className="border-b border-line text-left text-sub text-faint">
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
            <h3 className="mb-1.5 flex items-center text-body font-bold text-ink">
              겨울철별 낙찰 공고 수{conditionSuffix}
              <HelpTip label="겨울철별 낙찰 공고 수">
                <span className="block md:whitespace-nowrap">기간 단추와 상관없이 받은 자료 전체로 셉니다.</span>
              </HelpTip>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-body">
                <thead>
                  <tr className="border-b border-line text-left text-sub text-faint">
                    <th className="px-2 py-1.5 font-semibold">겨울철(7월~이듬해 6월)</th>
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
                        {row.year === thisSeason && <span className="ml-1.5 text-sub text-faint">진행 중</span>}
                      </td>
                      <td className="px-2 py-1.5 text-right text-ink">{formatNumber(row.count)}건</td>
                      {method.value === "all" && <td className="px-2 py-1.5 text-right text-muted">{formatNumber(row.privateCount)}</td>}
                      {method.value === "all" && <td className="px-2 py-1.5 text-right text-muted">{formatNumber(row.openCount)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      {recent.length > 0 && (
        <Panel>
          <h2 id="recent" className="mb-2 scroll-mt-20 text-body font-bold text-ink">최근 낙찰</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-body">
              <thead>
                <tr className="border-b border-line text-left text-sub text-faint">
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
                {recentRows.map((point) => (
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
                        {!point.hasFloor && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-sub font-bold text-faint whitespace-nowrap">하한율 없음</span>}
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
          <Pager page={recentPage} total={recent.length} shown={recentRows.length} href={(to) => href({ p: to })} label="최근 낙찰 쪽 넘기기" />
        </Panel>
      )}

      {backfill && (
        <Panel>
          <h2 className="mb-3 flex items-center text-body font-bold text-ink">
            과거 자료 받기
            <HelpTip label="과거 자료 받기">
              <span className="block md:whitespace-nowrap">최근 주부터 거꾸로 5년 치의 공고와 낙찰을 받습니다.</span>
              <span className="block md:whitespace-nowrap">조달청 API는 하루 호출 한도가 있어 오늘 상한을 정해 나눠 받습니다.</span>
              <span className="block md:whitespace-nowrap">전체 순위는 개찰 결과 화면에서 공고를 열 때 따로 받습니다.</span>
            </HelpTip>
          </h2>
          <BackfillPanel initial={backfill} defaultCap={DEFAULT_DAILY_CAP} maxCap={G2B_DAILY_LIMIT} />
        </Panel>
      )}
    </>
  );
}
