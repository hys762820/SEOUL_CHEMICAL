import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { getCost, getLastCostOfItem } from "../_lib/costs";
import { MIN_ESTIMATE_COUNT, percentAbove, PERIODS, periodSince, pickPoints, priceStats, profit, type Profit } from "../_lib/estimate";
import { formatDate, formatDateTime, formatNumber, formatWon } from "../_lib/format";
import { listAllItems } from "../_lib/items";
import type { NoticeRow } from "../_lib/queries";
import { loadTrend } from "../_lib/trend";
import { CostForm } from "./cost-form";

/** 근거 공고 표에 보여 주는 줄 수 */
const BASIS_ROWS = 30;

function ProfitRow({ label, price, result, showTotal }: { label: string; price: number; result: Profit; showTotal: boolean }) {
  const tone = result.loss ? "font-bold text-red-700" : "font-semibold text-ink";
  return (
    <tr className="border-b border-line-soft last:border-b-0">
      <td className="px-2 py-2 text-muted">
        {label} <span className="text-faint">{formatWon(price)}</span>
      </td>
      <td className={`px-2 py-2 text-right whitespace-nowrap ${tone}`}>
        {formatWon(result.perTon)}
        {result.loss && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[11.5px] font-bold text-red-700">원가 이하</span>}
      </td>
      <td className={`px-2 py-2 text-right whitespace-nowrap ${tone}`}>{result.rate.toFixed(1)}%</td>
      {showTotal && <td className={`px-2 py-2 text-right whitespace-nowrap ${tone}`}>{result.total === null ? "-" : formatWon(result.total)}</td>}
    </tr>
  );
}

/**
 * 공고 상세의 '예상 낙찰 단가와 이익' 구역.
 * tons 는 이 공고의 톤수(모르면 null), noticeTonPrice 는 공고의 추정 톤당 단가(부가세 제외).
 */
export async function EstimatePanel({
  notice,
  tons,
  noticeTonPrice,
  periodValue,
  periodHref,
  bare = false,
}: {
  notice: NoticeRow;
  tons: number | null;
  noticeTonPrice: number | null;
  periodValue: string;
  /** 기간 단추가 갈 주소. 없으면 공고 상세 화면으로 간다. 목록 옆 패널이 자기 주소를 넘긴다. */
  periodHref?: (period: string) => string;
  /** true 면 흰 카드 테두리 없이 내용만 그린다(목록 옆 패널 안). */
  bare?: boolean;
}) {
  const period = PERIODS.find((p) => p.value === periodValue) ?? PERIODS[3];
  const multiItem = notice.item_count > 1;

  const [trend, cost, lastCost, items] = await Promise.all([
    loadTrend(),
    getCost(notice.source, notice.notice_no),
    getLastCostOfItem(notice.source, notice.matched_item_id, notice.notice_no),
    listAllItems(),
  ]);
  // 근거는 등록된 품목 기준이다. 공고의 첫 품목 이름(item_name)과 다를 수 있어 등록 품목의 이름을 쓴다.
  const itemName = items.find((item) => item.id === notice.matched_item_id)?.name ?? "이 품목";

  // 이 공고 자신의 낙찰은 근거에서 빼고 따로 보여 준다.
  const points = pickPoints(trend.points, { itemId: notice.matched_item_id, since: periodSince(period, new Date()), excludeNoticeNo: notice.notice_no });
  const stats = priceStats(points);
  // 나눠 입찰한 공고는 품목마다 점이 따로 있어, 같은 품목의 것만 고른다.
  const own = trend.points.find((point) => point.noticeNo === notice.notice_no && point.itemId === notice.matched_item_id) ?? null;
  const totalTons = multiItem ? null : tons;

  const tab = (active: boolean) =>
    `rounded-full border px-2.5 py-0.5 text-[12.5px] ${active ? "border-brand-navy bg-brand-navy font-bold text-white" : "border-line bg-white font-semibold text-muted hover:text-brand-navy"}`;

  const Frame = bare ? "div" : Panel;

  return (
    <Frame>
      <div id="estimate" className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-extrabold text-ink">예상 낙찰 단가와 이익</h2>
        <span className="ml-auto flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <Link key={p.value} href={periodHref ? periodHref(p.value) : `/bid/detail?id=${notice.id}&period=${p.value}#estimate`} scroll={!periodHref} className={tab(p.value === period.value)}>
              {p.label}
            </Link>
          ))}
        </span>
      </div>

      {!notice.matched_item_id ? (
        <p className="text-[13.5px] text-muted">이 공고는 등록된 품목과 연결되지 않아 예상 낙찰 단가를 낼 수 없습니다.</p>
      ) : !stats ? (
        <p className="text-[13.5px] text-muted">
          최근 {period.label} 동안 {itemName}의 근거 공고가 없습니다. 기간을 넓히거나 단가 추세 화면에서 과거 자료를 더 받아 보세요.
        </p>
      ) : (
        <>
          <div className="text-[12.5px] text-faint">{itemName}의 최근 {period.label} 낙찰 단가(톤당, 부가세 제외)</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <b className="text-[22px] font-extrabold text-ink">{formatWon(stats.median)}</b>
            <span className="text-[13.5px] text-ink">
              보통 {formatWon(stats.low)} ~ {formatWon(stats.high)}
            </span>
            {!stats.enough && <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[12px] font-bold text-amber-800">자료 부족</span>}
          </div>
          <div className="mt-1 text-[12.5px] text-muted">
            최저 {formatWon(stats.min)} · 최고 {formatWon(stats.max)} · 근거 {formatNumber(stats.count)}건(계약 {formatNumber(stats.contractCount)}건, 계약 전 {formatNumber(stats.awardCount)}건)
          </div>
          {!stats.enough && <p className="mt-1 text-[12.5px] font-semibold text-amber-800">근거가 {MIN_ESTIMATE_COUNT}건보다 적어 값이 크게 흔들릴 수 있습니다.</p>}
          {noticeTonPrice !== null && !multiItem && (
            <p className="mt-1 text-[12.5px] text-muted">
              이 공고의 추정 톤당 단가 {formatWon(noticeTonPrice)}은 예상 낙찰 단가보다{" "}
              <b className="text-ink">
                {Math.abs(percentAbove(noticeTonPrice, stats.median)).toFixed(1)}% {noticeTonPrice >= stats.median ? "높습니다" : "낮습니다"}
              </b>
              .
            </p>
          )}
          {own && (
            <p className="mt-1 text-[12.5px] text-muted">
              이 공고의 실제 낙찰 단가는 <b className="text-ink">{formatWon(own.tonPrice)}</b>
              {own.basis === "award" ? "(계약 전, 최종 낙찰자 기준)" : "(계약 기준)"}입니다. 위 값의 근거에서는 뺐습니다.
            </p>
          )}
        </>
      )}

      <div className="mt-4 border-t border-line-soft pt-3">
        <CostForm key={cost?.updated_at ?? "new"} noticeId={notice.id} cost={cost?.cost_per_ton ?? null} reviewPrice={cost?.review_price ?? null} memo={cost?.memo ?? null} suggestedCost={lastCost} />
        {cost && (
          <p className="mt-1 text-[12px] text-faint">
            마지막 저장 {cost.updated_by ?? "-"} · {formatDateTime(cost.updated_at)}
          </p>
        )}
      </div>

      {cost?.cost_per_ton && (stats || cost.review_price) ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left text-[12.5px] text-faint">
                <th className="px-2 py-1.5 font-semibold">기준</th>
                <th className="px-2 py-1.5 text-right font-semibold">톤당 이익</th>
                <th className="px-2 py-1.5 text-right font-semibold">이익률</th>
                {totalTons !== null && <th className="px-2 py-1.5 text-right font-semibold">총 이익({formatNumber(totalTons, 1)}톤)</th>}
              </tr>
            </thead>
            <tbody>
              {stats && <ProfitRow label="예상 낙찰 단가" price={stats.median} result={profit(stats.median, cost.cost_per_ton, totalTons)} showTotal={totalTons !== null} />}
              {cost.review_price && <ProfitRow label="검토 단가" price={cost.review_price} result={profit(cost.review_price, cost.cost_per_ton, totalTons)} showTotal={totalTons !== null} />}
            </tbody>
          </table>
          <p className="mt-1 text-[12px] text-faint">
            이익 = 단가 − 원가 {formatWon(cost.cost_per_ton)}, 이익률 = 이익 ÷ 단가.
            {totalTons === null && (multiItem ? " 품목이 여러 개인 공고라 총 이익은 내지 않습니다." : " 톤수를 알 수 없어 총 이익은 내지 않습니다.")}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-muted">원가를 저장하면 예상 이익을 보여 줍니다.</p>
      )}

      {multiItem && <p className="mt-2 text-[12.5px] font-semibold text-amber-800">품목이 {notice.item_count}개인 공고입니다. 위 값은 {itemName}만의 참고값이고, 이 공고의 다른 품목은 반영하지 않았습니다.</p>}

      {stats && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-brand-navy">근거 공고 {formatNumber(points.length)}건 보기</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line text-left text-[12px] text-faint">
                  <th className="px-2 py-1.5 font-semibold">개찰일</th>
                  <th className="px-2 py-1.5 font-semibold">공고명</th>
                  <th className="px-2 py-1.5 font-semibold">수요기관</th>
                  <th className="px-2 py-1.5 text-right font-semibold">톤수</th>
                  <th className="px-2 py-1.5 text-right font-semibold">톤당 단가</th>
                </tr>
              </thead>
              <tbody>
                {[...points]
                  .reverse()
                  .slice(0, BASIS_ROWS)
                  .map((point) => (
                    <tr key={point.resultId} className="border-b border-line-soft align-top">
                      <td className="px-2 py-1.5 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
                      <td className="px-2 py-1.5">
                        <Link href={`/bid/result/detail?id=${point.resultId}`} className="font-semibold text-brand-navy hover:underline">
                          {point.noticeName}
                        </Link>
                        {point.basis === "award" && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11px] font-bold text-faint">계약 전</span>}
                      </td>
                      <td className="px-2 py-1.5 text-muted">{point.instName ?? "-"}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap text-ink">{point.tons ? formatNumber(point.tons, 1) : "-"}</td>
                      <td className="px-2 py-1.5 text-right font-semibold whitespace-nowrap text-ink">{formatWon(point.tonPrice)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {points.length > BASIS_ROWS && <p className="mt-1 text-[12px] text-faint">최근 {BASIS_ROWS}건만 보여 줍니다. 전체는 단가 추세 화면에서 봅니다.</p>}
        </details>
      )}

      <p className="mt-3 text-[12px] text-faint">
        예상 낙찰 단가는 과거 낙찰을 통계로 요약한 참고값입니다. 예정가격은 개찰 때 정해지므로 이 값이 낙찰을 보장하지 않고, 얼마를 써야 하는지 추천하는 값도 아닙니다.
      </p>
    </Frame>
  );
}
