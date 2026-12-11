import Link from "next/link";
import { Suspense } from "react";
import { requireAllowedUser } from "@/lib/auth/session";
import { PageHead, Panel } from "@/app/(app)/page-frame";
import { SampleNotice } from "../../_components/badges";
import { CompanyTabs } from "../../_components/company-tabs";
import { ItemPicker } from "../../_components/item-picker";
import { lastPageOf, PAGE_SIZE, Pager, parsePage } from "../../_components/pager";
import { getAnalysisTime, loadGapCases, medianOf, seoulYear, type GapCase } from "../../_lib/company";
import { formatDate, formatDateTime, formatNumber, formatRate, formatWon } from "../../_lib/format";
import { parseItemIds } from "../../_lib/item-param";
import { currentSource, listItems } from "../../_lib/queries";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** 발주 기관 표에 넣는 최소 개찰 수 */
const INST_MIN = 5;

export default function BidGapPage({ searchParams }: { searchParams: SearchParams }) {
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

const share = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "-");
const signedPercent = (value: number | null) => (value === null ? "-" : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`);
const signedWon = (value: number | null) => (value === null ? "-" : `${value > 0 ? "+" : ""}${formatWon(value)}`);

/**
 * 1순위가 아닌 업체가 낙찰받은 개찰의 금액 차이(%) 중앙값. 금액을 잘못 적은 것으로 보이는 개찰은 뺀다.
 * 개찰 하나 안에서 낸 비율을 묶은 값이다. 톤당 차이(원)는 공고마다 물량·조건이 달라 묶지 않는다(2026-12-11 결정).
 */
function gapMedian(cases: GapCase[]) {
  const usable = cases.filter((row) => !row.isFirst && !row.odd);
  return medianOf(usable.map((row) => row.amountGapPercent).filter((value): value is number => value !== null));
}

async function Screen({ searchParams }: { searchParams: SearchParams }) {
  await requireAllowedUser();
  const params = await searchParams;
  const [items, allCases, analyzedAt] = await Promise.all([listItems(), loadGapCases(), getAnalysisTime()]);
  const itemIds = parseItemIds(
    one(params.item),
    items.map((item) => item.id),
  );
  const cases = itemIds.length > 0 ? allCases.filter((row) => row.itemId !== null && itemIds.includes(row.itemId)) : allCases;

  const changed = cases.filter((row) => !row.isFirst);
  // 아래 개찰 목록은 PAGE_SIZE 씩 나눠 쪽으로 보여 준다. 품목을 바꾸면 첫 쪽으로 돌아간다.
  const page = parsePage(one(params.p), lastPageOf(changed.length));
  const pageRows = changed.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (to: number) => {
    const query = new URLSearchParams();
    if (itemIds.length > 0) query.set("item", itemIds.join(","));
    if (to > 1) query.set("p", String(to));
    const text = query.toString();
    return `/bid/company/gap${text ? `?${text}` : ""}`;
  };
  const second = changed.filter((row) => row.winnerRank === 2).length;
  const far = changed.filter((row) => row.winnerRank === null || row.winnerRank > 5).length;
  const odd = changed.filter((row) => row.odd).length;
  const overall = gapMedian(cases);

  const years = [...new Set(cases.map((row) => seoulYear(row.openedAt)))].sort().reverse();
  const insts = new Map<string, GapCase[]>();
  for (const row of cases) {
    if (!row.instName) continue;
    insts.set(row.instName, [...(insts.get(row.instName) ?? []), row]);
  }
  const instRows = [...insts.entries()]
    .map(([name, list]) => ({ name, total: list.length, changed: list.filter((row) => !row.isFirst).length }))
    .filter((row) => row.total >= INST_MIN && row.changed > 0)
    .sort((a, b) => b.changed / b.total - a.changed / a.total || b.changed - a.changed)
    .slice(0, 15);


  return (
    <>
      <PageHead title="업체 분석" note={analyzedAt ? `마지막 집계 변경 ${formatDateTime(analyzedAt)}` : "아직 집계한 적이 없습니다"} />
      {currentSource() === "sample" && <SampleNotice />}
      <CompanyTabs active="gap" />

      <Panel>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ItemPicker key={itemIds.join(",")} path="/bid/company/gap" items={items.map((item) => ({ id: item.id, name: item.name }))} selected={itemIds} baseQuery="" />
        </div>

        <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="낙찰자가 정해진 개찰" value={`${formatNumber(cases.length)}건`} />
          <Stat label="1순위가 아닌 업체가 낙찰" value={`${formatNumber(changed.length)}건`} sub={`전체의 ${share(changed.length, cases.length)}`} />
          <Stat label="그중 2순위가 낙찰" value={`${formatNumber(second)}건`} sub={`6순위 밖에서 낙찰 ${formatNumber(far)}건`} />
          <Stat label="1순위보다 높게 쓴 정도(중앙값)" value={signedPercent(overall)} sub="개찰마다 낸 금액 차이(%)의 가운데" />
        </div>
        <p className="text-[12.5px] text-muted">
          1순위는 유효한 투찰 가운데 가장 낮게 쓴 업체입니다. 낙찰하한선 미달 같은 무효 투찰은 순위에 들지 않습니다. 그래서 1순위가 낙찰받지 못했다면 적격심사에서 떨어졌거나 포기한 경우이고, 그 이유는 조달청 자료에
          나오지 않습니다. 같은 업체인지는 사업자번호로 봅니다.
          {odd > 0 && ` 금액을 잘못 적은 것으로 보이는 ${formatNumber(odd)}건은 차이 통계에서 뺐습니다.`}
        </p>
      </Panel>

      {cases.length === 0 ? (
        <Panel>
          <p className="py-10 text-center text-muted">{analyzedAt ? "이 품목에는 비교할 개찰이 없습니다." : "아직 집계하지 않았습니다. ‘업체별 단가’ 화면 아래의 ‘지금 집계’를 눌러 주세요."}</p>
        </Panel>
      ) : (
        <>
          <Panel>
            <h2 className="mb-2 text-[15px] font-extrabold text-ink">연도별</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-left text-[12.5px] text-faint">
                    <th className="px-2 py-2 font-semibold">연도</th>
                    <th className="px-2 py-2 text-right font-semibold">개찰</th>
                    <th className="px-2 py-2 text-right font-semibold">1순위 아닌 업체가 낙찰</th>
                    <th className="px-2 py-2 text-right font-semibold">비율</th>
                    <th className="px-2 py-2 text-right font-semibold">금액 차이(중앙값)</th>
                  </tr>
                </thead>
                <tbody>
                  {years.map((year) => {
                    const list = cases.filter((row) => seoulYear(row.openedAt) === year);
                    const count = list.filter((row) => !row.isFirst).length;
                    const median = gapMedian(list);
                    return (
                      <tr key={year} className="border-b border-line-soft">
                        <td className="px-2 py-2 text-ink">{year}</td>
                        <td className="px-2 py-2 text-right text-ink">{formatNumber(list.length)}</td>
                        <td className="px-2 py-2 text-right font-semibold text-ink">{formatNumber(count)}</td>
                        <td className="px-2 py-2 text-right text-muted">{share(count, list.length)}</td>
                        <td className="px-2 py-2 text-right text-muted">{signedPercent(median)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {instRows.length > 0 && (
            <Panel>
              <h2 className="mb-2 text-[15px] font-extrabold text-ink">1순위가 자주 떨어지는 수요기관</h2>
              <p className="mb-2 text-[12.5px] text-muted">개찰이 {INST_MIN}건 이상인 기관 가운데 비율이 높은 순입니다.</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[12.5px] text-faint">
                      <th className="px-2 py-2 font-semibold">수요기관</th>
                      <th className="px-2 py-2 text-right font-semibold">개찰</th>
                      <th className="px-2 py-2 text-right font-semibold">1순위 아닌 업체가 낙찰</th>
                      <th className="px-2 py-2 text-right font-semibold">비율</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instRows.map((row) => (
                      <tr key={row.name} className="border-b border-line-soft">
                        <td className="px-2 py-2 text-ink">{row.name}</td>
                        <td className="px-2 py-2 text-right text-ink">{formatNumber(row.total)}</td>
                        <td className="px-2 py-2 text-right font-semibold text-ink">{formatNumber(row.changed)}</td>
                        <td className="px-2 py-2 text-right text-muted">{share(row.changed, row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          <Panel>
            <h2 id="changed" className="mb-2 scroll-mt-20 text-[15px] font-extrabold text-ink">1순위가 아닌 업체가 낙찰받은 개찰</h2>
            {changed.length === 0 ? (
              <p className="py-8 text-center text-muted">해당하는 개찰이 없습니다.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line text-left text-[12.5px] text-faint">
                      <th className="px-2 py-2 font-semibold">개찰일</th>
                      <th className="px-2 py-2 font-semibold">공고명</th>
                      <th className="px-2 py-2 font-semibold">1순위</th>
                      <th className="px-2 py-2 font-semibold">최종 낙찰자</th>
                      <th className="px-2 py-2 text-right font-semibold">낙찰자 순위</th>
                      <th className="px-2 py-2 text-right font-semibold">금액 차이</th>
                      <th className="px-2 py-2 text-right font-semibold">톤당 차이</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.resultId} className="border-b border-line-soft align-top">
                        <td className="px-2 py-2 whitespace-nowrap text-ink">{formatDate(row.openedAt)}</td>
                        <td className="px-2 py-2">
                          <Link href={`/bid/result/detail?id=${row.resultId}`} className="font-semibold text-brand-navy hover:underline">
                            {row.noticeName}
                          </Link>
                          <div className="mt-0.5 text-[12px] text-faint">{row.instName ?? "-"}</div>
                        </td>
                        <td className="px-2 py-2 text-ink">
                          {row.firstBizNo ? (
                            <Link href={`/bid/company/detail?biz=${row.firstBizNo}`} className="hover:underline">
                              {row.firstName ?? row.firstBizNo}
                            </Link>
                          ) : (
                            (row.firstName ?? "-")
                          )}
                          {row.firstCount > 1 && <span className="text-faint"> 외 {row.firstCount - 1}곳</span>}
                          <div className="mt-0.5 text-[12px] text-faint">투찰률 {formatRate(row.firstRate)}</div>
                        </td>
                        <td className="px-2 py-2 text-ink">
                          {row.winnerBizNo ? (
                            <Link href={`/bid/company/detail?biz=${row.winnerBizNo}`} className="hover:underline">
                              {row.winnerName ?? row.winnerBizNo}
                            </Link>
                          ) : (
                            (row.winnerName ?? "-")
                          )}
                          <div className="mt-0.5 text-[12px] text-faint">투찰률 {formatRate(row.winnerRate)}</div>
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap text-ink">
                          {row.winnerRank ?? "순위 없음"} / {formatNumber(row.rankedCount)}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap text-ink">
                          {signedPercent(row.amountGapPercent)}
                          {row.odd && <div className="text-[12px] font-semibold text-amber-800">금액 확인 필요</div>}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap text-ink">{signedWon(row.tonGap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} total={changed.length} shown={pageRows.length} href={pageHref} label="개찰 쪽 넘기기" />
          </Panel>
        </>
      )}
    </>
  );
}
