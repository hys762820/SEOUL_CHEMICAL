// 배차 현황 엑셀 (회사 답 2026-12-09: 수익률 기능 전이라 운반비를 배차 현황에 넣어 달라).
// 칸은 회사 배차 현황 양식 순서 + 뒤에 도착 · 완료 · 메모. 한 줄 = 견적 한 품목. 배차 이력의 엑셀은 이것 하나 (2026-12-10).
// - 견적 내용(발주일·핸드폰·주소·품목·규격·포대·희망 시간)은 이력관리 조회(quote_delivery_orders)에서, 기사·날짜·결과는 배송 완료 기록에서.
// - 배송료 = 그날 기사님 운반비를 무게 비율로 나눈 몫(freight.ts). 한 곳에 품목이 여럿이면 그 몫을 다시 품목 무게로 나눈다.
// - 단가 = 견적 품목 단가(포). 지하·독차 비용 = 견적의 지하독차(원), 접수마다 하나라 그 견적 첫 품목 줄에만 적는다 (더하면 한 번).
//   둘 다 견적 쪽 조회 함수가 내준다 (2026-12-09 마이그레이션 quote_delivery_orders_fee_price). 없으면 빈칸.
// - 작업시간(분): 양식의 빨간 숫자 칸, 배송료 바로 다음 (회사 양식 순서 2026-12-10) (회사 답 2026-12-10: "60 = 작업시간 60분"). 그 곳 [도착] → 완료(못 내림)까지 걸린 분.
//   한 곳에 하나라 그 곳 첫 품목 줄에만 적는다. 기록이 없으면(자동 완료 등) 빈칸.

import { fromMinutes } from "./dispatch";
import { hhmm } from "./driver-core";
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
  "작업시간(분)",
  "납품요청일",
  // 회사 양식 제목 그대로 (이후 = 오후 쪽 · 이전 = 오전 쪽), 칸은 시각 고르기(엑셀 목록)
  "납품희망(이후)*오후",
  "납품희망(이전)*오전",
  "배송 결과",
  // 회사 양식 뒤에 붙인 우리 기록 (엑셀 하나로 합침 2026-12-10)
  "도착",
  "완료",
  "메모",
] as const;

/** 숫자로 쓰는 칸 (엑셀에서 천 단위 쉼표) */
/** 납품희망 칸에서 고르는 시각 (06:00 ~ 20:00, 30분 단위) */
export const STATUS_TIME_OPTIONS = Array.from({ length: 29 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
export const STATUS_TIME_COLS = ["납품희망(이후)*오후", "납품희망(이전)*오전"];
export const STATUS_NUMBER_COLS = ["KG", "규격", "포대", "단가", "지하·독차 비용", "배송료", "작업시간(분)"];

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
            return { name: t(i.product_name), spec: spec ?? t(i.spec_text), qty: qty ?? "", kg: spec != null && qty != null ? spec * qty : 0, price: num(i.unit_price) ?? "" };
          })
        : [{ name: t(s.items), spec: "" as Cell, qty: "" as Cell, kg: loadOfItems(s.items).kg, price: "" as Cell }];
      const fee = num(o?.underground_truck_fee);
      // 작업시간: 도착 → 완료(못 내림)
      const end = s.doneAt ?? s.failedAt;
      const work = s.arrivedAt != null && end != null && end >= s.arrivedAt ? Math.round((end - s.arrivedAt) / 60000) : null;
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
          x.price,
          i === 0 && fee ? fee : "",
          shares[i] ?? "",
          i === 0 && work != null ? work : "",
          r.date,
          o?.time_from_min != null ? fromMinutes(o.time_from_min) : "",
          o?.time_to_min != null ? fromMinutes(o.time_to_min) : "",
          result,
          // 도착 · 완료(못 내림) 시각과 메모는 그 곳 첫 품목 줄에만
          i === 0 && s.arrivedAt != null ? hhmm(s.arrivedAt) : "",
          i === 0 && end != null ? hhmm(end) : "",
          i === 0 ? (s.note ?? "") : "",
        ]);
      });
    }
  }
  return out;
}
