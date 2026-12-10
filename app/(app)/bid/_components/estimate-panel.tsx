import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { getCost, getLastCostOfItem } from "../_lib/costs";
import { mixedGradeNote } from "../_lib/bundle";
import { estimateByFloor, MIN_ESTIMATE_COUNT, profit, referenceRange, UNKNOWN_METHOD_GROUPS, type Profit } from "../_lib/estimate";
import { formatDate, formatDateTime, formatNumber, formatWon } from "../_lib/format";
import { listAllItems } from "../_lib/items";
import type { NoticeRow } from "../_lib/queries";
import { loadTrend, type TrendPoint } from "../_lib/trend";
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
        {result.loss && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[11.5px] font-bold text-red-700 whitespace-nowrap">원가 이하</span>}
      </td>
      <td className={`px-2 py-2 text-right whitespace-nowrap ${tone}`}>{result.rate.toFixed(1)}%</td>
      {showTotal && <td className={`px-2 py-2 text-right whitespace-nowrap ${tone}`}>{result.total === null ? "-" : formatWon(result.total)}</td>}
    </tr>
  );
}

/** 근거 표의 한 줄. 하한율 공고는 추정 톤당 단가와 비율을 함께 보여 준다. */
function BasisTable({ points, withRatio }: { points: TrendPoint[]; withRatio: boolean }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-faint">
            <th className="px-2 py-1.5 font-semibold">개찰일</th>
            <th className="px-2 py-1.5 font-semibold">공고명</th>
            <th className="px-2 py-1.5 font-semibold">수요기관</th>
            {withRatio && <th className="px-2 py-1.5 text-right font-semibold">추정 톤당 단가</th>}
            <th className="px-2 py-1.5 text-right font-semibold">기준 단가</th>
            {withRatio && <th className="px-2 py-1.5 text-right font-semibold">기준 ÷ 추정</th>}
          </tr>
        </thead>
        <tbody>
          {[...points]
            .sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))
            .slice(0, BASIS_ROWS)
            .map((point) => (
              <tr key={point.resultId} className="border-b border-line-soft align-top">
                <td className="px-2 py-1.5 whitespace-nowrap text-ink">{formatDate(point.openedAt)}</td>
                <td className="px-2 py-1.5">
                  <Link href={`/bid/result/detail?id=${point.resultId}`} className="font-semibold text-brand-navy hover:underline">
                    {point.noticeName}
                  </Link>
                  {point.basis === "award" && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11px] font-bold text-faint whitespace-nowrap">계약 전</span>}
                </td>
                <td className="px-2 py-1.5 text-muted">{point.instName ?? "-"}</td>
                {withRatio && <td className="px-2 py-1.5 text-right whitespace-nowrap text-muted">{point.noticeTonPrice ? formatWon(point.noticeTonPrice) : "-"}</td>}
                <td className="px-2 py-1.5 text-right font-semibold whitespace-nowrap text-ink">{formatWon(point.tonPrice)}</td>
                {withRatio && <td className="px-2 py-1.5 text-right whitespace-nowrap text-muted">{point.noticeTonPrice ? `${((point.tonPrice / point.noticeTonPrice) * 100).toFixed(2)}%` : "-"}</td>}
              </tr>
            ))}
        </tbody>
      </table>
      {points.length > BASIS_ROWS && <p className="mt-1 text-[12px] text-faint">최근 {BASIS_ROWS}건만 보여 줍니다.</p>}
    </div>
  );
}

/**
 * 공고 상세의 '예상 낙찰 단가와 이익' 구역.
 * - 하한율이 있는 공고: 예상 낙찰 단가 = 이 공고의 추정 톤당 단가 × 낙찰하한율. 범위는 같은 하한율의 지난 '기준 ÷ 추정' 비율로 낸다.
 * - 하한율이 없는 공고(희망수량경쟁 등): 한 숫자로 단정하지 않고, 같은 품목·같은 낙찰방법의 최근 기준 단가를 참고 범위로 보여 준다.
 * 품목 전체의 중앙값은 여기서 쓰지 않는다. 공고마다 추정가격이 달라 한 공고의 낙찰을 맞히지 못하기 때문이다(단가 추세 화면에서 본다).
 * tons 는 이 공고의 톤수(모르면 null), noticeTonPrice 는 추정 톤당 단가(부가세 제외), vatRatio 는 부가세 포함 ÷ 제외 비율이다.
 */
export async function EstimatePanel({
  notice,
  tons,
  noticeTonPrice,
  vatRatio,
  bare = false,
}: {
  notice: NoticeRow;
  tons: number | null;
  noticeTonPrice: number | null;
  vatRatio: number;
  /** true 면 흰 카드 테두리 없이 내용만 그린다(목록 옆 패널 안). */
  bare?: boolean;
}) {
  const multiItem = notice.item_count > 1;
  const now = new Date();

  const [trend, cost, lastCost, items] = await Promise.all([
    loadTrend(),
    getCost(notice.source, notice.notice_no),
    getLastCostOfItem(notice.source, notice.matched_item_id, notice.notice_no),
    listAllItems(),
  ]);
  // 근거는 등록된 품목 기준이다. 공고의 첫 품목 이름(item_name)과 다를 수 있어 등록 품목의 이름을 쓴다.
  const itemName = items.find((item) => item.id === notice.matched_item_id)?.name ?? "이 품목";
  const gradeNote = mixedGradeNote(itemName);
  const floorRate = notice.award_floor_rate === null ? null : Number(notice.award_floor_rate);
  const hasFloor = !!floorRate && floorRate > 0 && !(notice.award_method ?? "").includes("희망수량");

  const floor = notice.matched_item_id && !multiItem && hasFloor && noticeTonPrice ? estimateByFloor(noticeTonPrice, floorRate as number, trend.points, { itemId: notice.matched_item_id, excludeNoticeNo: notice.notice_no }) : null;
  const reference =
    notice.matched_item_id && !multiItem && !hasFloor ? referenceRange(trend.points, { itemId: notice.matched_item_id, awardMethod: notice.award_method, now, excludeNoticeNo: notice.notice_no }) : null;
  const unknownMethod = reference ? UNKNOWN_METHOD_GROUPS.includes(reference.group) : false;
  const referenceStats = reference && !unknownMethod ? reference.stats : null;

  // 나눠 입찰한 공고는 품목마다 점이 따로 있어, 같은 품목의 것만 고른다.
  const own = trend.points.find((point) => point.noticeNo === notice.notice_no && point.itemId === notice.matched_item_id) ?? null;
  const totalTons = multiItem ? null : tons;
  // 이익을 따질 단가: 하한율 공고는 예상 낙찰 단가, 아니면 참고 범위의 가운데 값
  const estimatePrice = floor ? floor.center : referenceStats?.enough ? referenceStats.median : null;
  const estimateLabel = floor ? "예상 낙찰 단가" : "참고 범위 가운데";

  const Frame = bare ? "div" : Panel;

  return (
    <Frame>
      <div id="estimate" className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-extrabold text-ink">예상 낙찰 단가와 이익</h2>
        {notice.matched_item_id && (
          <Link href={`/bid/trend?item=${notice.matched_item_id}`} className="ml-auto text-[12.5px] font-semibold text-brand-navy hover:underline">
            {itemName} 단가 추세 보기
          </Link>
        )}
      </div>

      {!notice.matched_item_id ? (
        <p className="text-[13.5px] text-muted">이 공고는 등록된 품목과 연결되지 않아 예상 낙찰 단가를 낼 수 없습니다.</p>
      ) : multiItem ? (
        <p className="text-[13.5px] text-muted">
          품목이 {notice.item_count}개인 공고라 예상 낙찰 단가를 한 값으로 내지 않습니다. 구매 품목 표의 품목별 추정 톤당 단가에
          {hasFloor ? ` 낙찰하한율 ${floorRate}%를 곱하면 품목별 예상 낙찰 단가입니다.` : " 공고서의 낙찰 조건을 적용해 보세요."}
        </p>
      ) : floor ? (
        <>
          <div className="text-[12.5px] text-faint">예상 낙찰 단가(톤당, 부가세 제외)</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <b className="text-[22px] font-extrabold text-ink">{formatWon(floor.center)}</b>
            {floor.low !== null && floor.high !== null && (
              <span className="text-[13.5px] text-ink">
                대개 {formatWon(floor.low)} ~ {formatWon(floor.high)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            이 공고의 추정 톤당 단가 {formatWon(noticeTonPrice)} × 낙찰하한율 {floorRate}%.{" "}
            {floor.scope === "none"
              ? `같은 하한율의 지난 낙찰이 ${MIN_ESTIMATE_COUNT}건보다 적어 범위는 내지 않았습니다.`
              : `범위는 ${floor.scope === "item" ? `${itemName}의` : "품목과 상관없이"} 같은 하한율 지난 낙찰 ${formatNumber(floor.basis.length)}건에서 기준 단가가 추정 톤당 단가의 몇 %였는지(가운데 80%)로 냈습니다.`}
          </p>
          <div className="mt-2 rounded-md bg-canvas px-3 py-2 text-[13px] text-ink">
            부가세 포함으로는 톤당 <b>{formatWon(Math.round(floor.center * vatRatio))}</b>
            {totalTons !== null && (
              <>
                , {formatNumber(totalTons, 1)}톤 총액 <b>{formatWon(Math.round(floor.center * vatRatio * totalTons))}</b>
              </>
            )}
            입니다. <span className="text-muted">투찰서에 쓰는 금액 기준입니다.</span>
          </div>
        </>
      ) : !hasFloor && reference && !unknownMethod ? (
        <>
          <div className="text-[12.5px] text-faint">
            참고 범위(톤당, 부가세 제외) · 하한율 없는 공고({reference.group})
          </div>
          {referenceStats ? (
            <>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <b className="text-[20px] font-extrabold text-ink">
                  {formatWon(referenceStats.low)} ~ {formatWon(referenceStats.high)}
                </b>
                <span className="text-[13.5px] text-muted">가운데 {formatWon(referenceStats.median)}</span>
                {!referenceStats.enough && <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[12px] font-bold text-amber-800 whitespace-nowrap">근거 부족</span>}
              </div>
              <p className="mt-1 text-[12.5px] text-muted">
                {itemName}의 최근 {reference.months}개월 {reference.group} 낙찰 {formatNumber(referenceStats.count)}건의 가운데 절반입니다. 하한율이 없어 낙찰 단가가 공고마다 크게 달라, 한 값으로 내지 않습니다.
                {!referenceStats.enough && ` 근거가 ${MIN_ESTIMATE_COUNT}건보다 적어 값이 크게 흔들릴 수 있습니다.`}
              </p>
            </>
          ) : (
            <p className="mt-1 text-[13.5px] text-muted">
              최근 {reference.months}개월 동안 {itemName}의 {reference.group} 낙찰이 없어 참고 범위를 낼 수 없습니다.
            </p>
          )}
        </>
      ) : (
        <p className="text-[13.5px] text-muted">
          {unknownMethod
            ? "조달청 자료에 낙찰방법과 낙찰하한율이 없어(공고서 참조) 예상 낙찰 단가를 낼 수 없습니다. 공고서의 낙찰하한율을 확인하세요."
            : "이 공고의 추정 톤당 단가를 계산하지 못해 예상 낙찰 단가를 낼 수 없습니다. 공고서에서 톤수를 확인하세요."}
        </p>
      )}

      {gradeNote && <p className="mt-2 text-[12.5px] font-semibold text-amber-800">{gradeNote}</p>}

      {own && (
        <p className="mt-2 text-[12.5px] text-muted">
          이 공고의 실제 기준 단가는 <b className="text-ink">{formatWon(own.tonPrice)}</b>
          {own.basis === "award" ? "(계약 전, 최종 낙찰자 기준)" : "(계약 기준)"}입니다.
          {floor ? ` 예상 낙찰 단가와의 차이는 ${(((own.tonPrice - floor.center) / floor.center) * 100).toFixed(1)}%입니다.` : ""} 위 값의 근거에서는 뺐습니다.
        </p>
      )}

      <div className="mt-4 border-t border-line-soft pt-3">
        <CostForm key={cost?.updated_at ?? "new"} noticeId={notice.id} cost={cost?.cost_per_ton ?? null} reviewPrice={cost?.review_price ?? null} memo={cost?.memo ?? null} suggestedCost={lastCost} />
        {cost && (
          <p className="mt-1 text-[12px] text-faint">
            마지막 저장 {cost.updated_by ?? "-"} · {formatDateTime(cost.updated_at)}
          </p>
        )}
      </div>

      {cost?.cost_per_ton && (estimatePrice || cost.review_price) ? (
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
              {estimatePrice && <ProfitRow label={estimateLabel} price={estimatePrice} result={profit(estimatePrice, cost.cost_per_ton, totalTons)} showTotal={totalTons !== null} />}
              {cost.review_price && <ProfitRow label="검토 단가" price={cost.review_price} result={profit(cost.review_price, cost.cost_per_ton, totalTons)} showTotal={totalTons !== null} />}
            </tbody>
          </table>
          <p className="mt-1 text-[12px] text-faint">
            이익 = 단가 − 원가 {formatWon(cost.cost_per_ton)}, 이익률 = 이익 ÷ 단가. 모두 부가세 제외.
            {totalTons === null && (multiItem ? " 품목이 여러 개인 공고라 총 이익은 내지 않습니다." : " 톤수를 알 수 없어 총 이익은 내지 않습니다.")}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-muted">원가를 저장하면 예상 이익을 보여 줍니다.</p>
      )}

      {floor && floor.basis.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-brand-navy">범위의 근거 {formatNumber(floor.basis.length)}건 보기</summary>
          <BasisTable points={floor.basis} withRatio />
        </details>
      )}
      {referenceStats && reference && (
        <details className="mt-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-brand-navy">참고 범위의 근거 {formatNumber(reference.basis.length)}건 보기</summary>
          <BasisTable points={reference.basis} withRatio={false} />
        </details>
      )}

      <p className="mt-3 text-[12px] text-faint">
        예상 낙찰 단가는 하한율이 있는 공고의 낙찰이 대개 &lsquo;예정가격 × 낙찰하한율&rsquo;에서 정해지는 것을 이용한 참고값입니다. 예정가격은 개찰 때 추첨으로 정해지므로 이 값이 낙찰을 보장하지 않고, 얼마를 써야 하는지 추천하는 값도 아닙니다.
      </p>
    </Frame>
  );
}
