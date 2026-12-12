// 이력관리(접수 DB) → 배차 줄(OrderRow). 엑셀을 올린 것과 같은 모양으로 바꿔 같은 흐름(groupStops → 위치 찾기 → 대기 목록)에 넣는다.
// 접수및견적 담당이 열어 둔 조회 함수 quote_delivery_orders(payload) 의 결과를 읽는다 (history-db.ts). 배차는 읽기만 한다.
// 단가·팩스·이메일은 오지 않는다.

import { unitKgOf } from "./unit";
import type { OrderRow } from "./types";

/** quote_delivery_orders 한 줄 (접수 1건) */
export type OrderLine = {
  quote_no: string;
  receipt_date: string | null;
  /** 발주일 (긴급 = 발주 후 10일) */
  order_date: string | null;
  is_ordered: boolean;
  /** 배차에서 정한 납품요청일 (quote_delivery_dates) */
  delivery_date: string | null;
  time_from_min: number | null;
  time_to_min: number | null;
  apartment_name: string | null;
  /** 배송지 담당자 (quote_delivery_contacts) */
  site_contact: string | null;
  mobile: string | null;
  office_phone: string | null;
  sido: string | null;
  sigungu: string | null;
  district: string | null;
  address_detail: string | null;
  unload_method: string | null;
  floor_info: string | null;
  special_note: string | null;
  /** 지하독차 비용 (원, 접수마다). 2026-12-09 함수 변경 전에는 안 옴 */
  underground_truck_fee?: number | null;
  /** unit_price: 단가(포, 원). 2026-12-09 함수 변경 전에는 안 옴 */
  items: { line_no: number; product_name: string | null; spec_kg: number | string | null; spec_text: string | null; qty: number | null; unit_price?: number | null }[] | null;
};

// 하차 방식 값 → 화면 글자. 모르는 값은 그대로 보인다.
const UNLOAD: Record<string, string> = { manual: "수작업", forklift: "지게차", direct: "직상", parcel: "택배" };

const t = (v: string | null | undefined) => (v ?? "").trim();

/** 상세주소에 시·군·구가 빠져 있으면 앞에 붙인다 (위치 찾기가 되게) */
export function fullAddress(r: Pick<OrderLine, "address_detail" | "sido" | "sigungu">): string {
  const detail = t(r.address_detail);
  const sgg = t(r.sigungu);
  if (!detail || !sgg || detail.includes(sgg)) return detail;
  return [t(r.sido), sgg, detail].filter(Boolean).join(" ");
}

/** 접수 1건 → 배차 줄 (품목마다 한 줄, 품목이 없으면 빈 한 줄) */
export function rowsFromOrders(orders: OrderLine[]): OrderRow[] {
  const out: OrderRow[] = [];
  for (const r of orders) {
    const base = {
      quoteNo: t(r.quote_no),
      receivedAt: t(r.receipt_date).slice(0, 10),
      orderedAt: t(r.order_date).slice(0, 10),
      // 납품요청일은 배차가 저장한 같은 표(quote_delivery_dates)라 배차 저장에서 이미 읽는다. 여기서 또 넘기면
      // [✕ 날짜 비우기] 직후(지우기가 저장되기 전) 다시 불러올 때 지운 날짜가 '엑셀 확정 배송일'처럼 되살아난다 (2026-12-06)
      deliveryDate: "",
      timeText: "",
      apartment: t(r.apartment_name),
      regionText: [t(r.sido), t(r.sigungu), t(r.district)].filter(Boolean).join(" "),
      address: fullAddress(r),
      unloadMethod: UNLOAD[t(r.unload_method)] ?? t(r.unload_method),
      unloadPlace: t(r.floor_info),
      specialNote: t(r.special_note),
      remark: "",
      ordered: !!r.is_ordered,
      contactName: t(r.site_contact),
      contactMobile: t(r.mobile),
      contactOffice: t(r.office_phone),
    };
    const lines = [...(r.items ?? [])].sort((a, b) => a.line_no - b.line_no);
    for (const i of lines.length ? lines : [null]) {
      const unitRaw = i?.spec_kg != null && i.spec_kg !== "" ? String(Number(i.spec_kg)) : t(i?.spec_text);
      out.push({ ...base, row: out.length + 1, item: t(i?.product_name), unitRaw, unitKg: unitKgOf(unitRaw), bags: i?.qty ?? null });
    }
  }
  return out;
}
