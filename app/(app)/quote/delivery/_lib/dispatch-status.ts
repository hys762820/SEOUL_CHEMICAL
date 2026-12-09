// 배차 현황 엑셀 (회사 답 2026-12-09: 수익률 기능 전이라 운반비를 배차 현황에 넣어 달라).
// 칸은 회사 배차 현황 양식 순서. 한 줄 = 견적 한 품목.
// - 견적 내용(발주일·핸드폰·주소·품목·규격·포대·희망 시간)은 이력관리 조회(quote_delivery_orders)에서, 기사·날짜·결과는 배송 완료 기록에서.
// - 배송료 = 그날 기사님 운반비를 무게 비율로 나눈 몫(freight.ts). 한 곳에 품목이 여럿이면 그 몫을 다시 품목 무게로 나눈다.
// - 단가는 배차로 오지 않아 비워 둔다. 지하·독차 비용은 금액이 정해지지 않아 빈칸 (사무실이 적는다).
// - 양식의 빨간 숫자 칸은 무엇인지 회사에 묻는 중이라 아직 없다.

import { fromMinutes } from "./dispatch";
import { loadOfItems, splitFreight } from "./freight";
import { fullAddress, type OrderLine } from "./history";
import type { HistoryRoute, HistoryStop } from "./driver-view";

export const STATUS_HEADER = [
  "견적번호",
  "발주일",
  "아파트명",
  "핸드폰",
  "상세주소",
  "차량정보",
  "비고",
  "KG",
  "기사님",
  "품명",
  "규격",
  "포대",
  "단가",
  "지하·독차 비용",
  "배송료",
  "납품요청일",
  "납품희망(이후)",
  "납품희망(이전)",
  "배송 결과",
] as const;

/** 숫자로 쓰는 칸 (엑셀에서 천 단위 쉼표) */
export const STATUS_NUMBER_COLS = ["KG", "규격", "포대", "단가", "지하·독차 비용", "배송료"];

type Cell = string | number;

const RESULT_TEXT: Record<HistoryStop["result"], string> = { done: "", auto: "", failed: "못 내림", skipped: "빠짐" };

const t = (v: string | null | undefined) => (v ?? "").trim();
const num = (v: number | string | null | undefined): number | null => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, ""));
  return v != null && v !== "" && Number.isFinite(n) ? n : null;
};

/**
 * 배송 완료 기록 → 배차 현황 줄.
 * orderOf: 견적번호 → 이력관리 접수 (없으면 기록에 있는 아파트·품목 글로 한 줄)
 * plateOf: 기사 id → 차량번호
 */
export function dispatchStatusRows(routes: HistoryRoute[], orderOf: (quoteNo: string) => OrderLine | undefined, plateOf: (truckId: string) => string | undefined): Cell[][] {
  const out: Cell[][] = [];
  const sorted = [...routes].sort((a, b) => a.date.localeCompare(b.date) || a.finishedAt - b.finishedAt);
  for (const r of sorted) {
    const plate = (r.truckId && plateOf(r.truckId)) || "";
    const driver = r.driver ? `${r.driver} 기사님` : "";
    for (const s of r.stops) {
      const o = s.quoteNo ? orderOf(s.quoteNo) : undefined;
      const result = RESULT_TEXT[s.result];
      const lines = [...(o?.items ?? [])].sort((a, b) => a.line_no - b.line_no);
      // 품목마다 무게 (규격 × 포대). 견적이 없으면 기록의 품목 글로 한 줄
      const items = lines.length
        ? lines.map((i) => {
            const spec = num(i.spec_kg);
            const qty = num(i.qty);
            return { name: t(i.product_name), spec: spec ?? t(i.spec_text), qty: qty ?? "", kg: spec != null && qty != null ? spec * qty : 0 };
          })
        : [{ name: t(s.items), spec: "" as Cell, qty: "" as Cell, kg: loadOfItems(s.items).kg }];
      const shares = s.freight != null ? [...splitFreight(s.freight, items.map((x, i) => ({ key: String(i), kg: x.kg }))).values()] : [];
      items.forEach((x, i) => {
        out.push([
          s.quoteNo ?? "",
          t(o?.order_date).slice(0, 10),
          t(o?.apartment_name) || s.apt,
          t(o?.mobile),
          o ? fullAddress(o) : "",
          plate,
          t(o?.floor_info),
          x.kg || "",
          driver,
          x.name,
          x.spec,
          x.qty,
          "",
          "",
          shares[i] ?? "",
          r.date,
          o?.time_from_min != null ? fromMinutes(o.time_from_min) : "",
          o?.time_to_min != null ? fromMinutes(o.time_to_min) : "",
          result,
        ]);
      });
    }
  }
  return out;
}
