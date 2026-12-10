import { formatNumber, formatWon } from "../_lib/format";
import { isSplitBid, lotPriceInput, type NoticeItemRow } from "../_lib/notice-items";
import { getNoticeTonPrice, type PriceInput } from "../_lib/price";

/** 공고 상세의 '구매 품목' 표. 품목이 여러 개인 공고에서 품목별 수량과 추정단가를 보여 준다. */
export function NoticeItemsTable({ items, base }: { items: NoticeItemRow[]; base: PriceInput }) {
  const split = isSplitBid(items);
  return (
    <div className="mt-3 border-t border-line-soft pt-3">
      <h3 className="text-[13.5px] font-extrabold text-ink">구매 품목 {items.length}개</h3>
      <p className="mt-0.5 text-[12.5px] text-muted">
        {split
          ? "품목마다 따로 입찰하는 공고입니다. 낙찰자와 낙찰 금액이 품목별로 나옵니다."
          : "여러 품목을 한 번에 입찰하는 공고입니다. 낙찰 금액이 전체 합계 하나라서 품목별 낙찰 단가는 알 수 없습니다."}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[12px] text-faint">
              {split && <th className="px-2 py-1.5 font-semibold">입찰 분류</th>}
              <th className="px-2 py-1.5 font-semibold">품목</th>
              <th className="px-2 py-1.5 font-semibold">규격</th>
              <th className="px-2 py-1.5 text-right font-semibold">수량</th>
              <th className="px-2 py-1.5 text-right font-semibold">추정단가(부가세 포함)</th>
              <th className="px-2 py-1.5 text-right font-semibold">추정 톤당 단가(부가세 제외)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const ton = getNoticeTonPrice(lotPriceInput(base, item));
              return (
                <tr key={item.seq} className="border-b border-line-soft align-top last:border-b-0">
                  {split && <td className="px-2 py-1.5 text-muted">{item.bid_class_no}번</td>}
                  <td className="px-2 py-1.5">
                    <span className={item.matched_item_id ? "font-bold text-ink" : "text-ink"}>{item.item_name ?? "-"}</span>
                    {item.matched_item_id && <span className="ml-1.5 rounded bg-line-soft px-1.5 py-0.5 text-[11px] font-bold text-brand-navy whitespace-nowrap">수집 품목</span>}
                  </td>
                  <td className="px-2 py-1.5 text-muted">{item.spec ?? "-"}</td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap text-ink">
                    {item.quantity === null ? "-" : `${formatNumber(item.quantity, 2)} ${item.unit ?? ""}`}
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap text-ink">{item.unit_price ? `${formatWon(item.unit_price)} / ${item.unit ?? "단위"}` : "-"}</td>
                  <td className="px-2 py-1.5 text-right font-semibold whitespace-nowrap text-ink">{ton.withoutVat === null ? "-" : formatWon(ton.withoutVat)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-[12px] text-faint">추정 톤당 단가는 기관이 적은 추정단가를 톤으로 바꾸고 부가세를 뺀 값입니다. 단위가 무게가 아니거나 추정단가가 없으면 비어 있습니다.</p>
    </div>
  );
}
