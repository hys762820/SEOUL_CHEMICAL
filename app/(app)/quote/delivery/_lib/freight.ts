// 운반비 나누기.
// 2차 미팅: "운반비는 한 차에 실린 물량 비율로 원 단위까지 배분" → 이익률 시트의 견적번호별 운반비.
// 차 한 대(노선 하나)의 운반비를 얼마로 잡는지(정액 / 권역별 / 톤수별 / 매번 다름)는 회사 답변 대기.
// 그래서 지금은 나누는 계산만 있고, 화면의 금액 칸은 막아 둔다 ("제작 중").

import { stopKeys } from "./confirmations";
import { rowWeightKg } from "./stops";
import type { PlannedVehicle, Stop } from "./types";

export type FreightShare = { quoteNo: string; apartment: string; kg: number };

/**
 * total 원을 무게 비율로 원 단위까지 나눈다. 합은 정확히 total.
 * 각자 내림한 뒤 남은 원(끝전)은 무게가 가장 큰 견적에 붙인다.
 * 무게가 모두 0이면 똑같이 나눈다.
 */
export function splitByWeight(total: number, items: { key: string; kg: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (items.length === 0) return out;
  const won = Math.round(total);
  const sumKg = items.reduce((s, x) => s + Math.max(0, x.kg), 0);
  const ratio = (x: { kg: number }) => (sumKg > 0 ? Math.max(0, x.kg) / sumKg : 1 / items.length);
  let given = 0;
  for (const x of items) {
    out[x.key] = (out[x.key] ?? 0) + Math.floor(won * ratio(x));
    given += Math.floor(won * ratio(x));
  }
  const biggest = items.reduce((a, b) => (b.kg > a.kg ? b : a));
  out[biggest.key] += won - given;
  return out;
}

/**
 * 노선 하나에 실린 양을 견적번호별로 나눈다.
 * 한 배송지(아파트)에 견적이 여러 개면 견적별 무게(규격 × 포) 비율로, 5톤이 넘어 나뉜 배송지는 실린 조각만큼.
 */
export function tripQuoteShares(trip: Pick<PlannedVehicle, "stops">, stopById: Record<string, Stop>): FreightShare[] {
  const byQuote = new Map<string, FreightShare>();
  for (const piece of trip.stops) {
    const s = stopById[piece.stopId];
    if (!s) continue;
    const keys = stopKeys(s);
    const w = s.orders.map((o) => rowWeightKg(o) ?? 0);
    const sum = w.reduce((a, b) => a + b, 0);
    s.orders.forEach((_, i) => {
      const kg = piece.pieceKg * (sum > 0 ? w[i] / sum : 1 / s.orders.length);
      const prev = byQuote.get(keys[i]);
      if (prev) prev.kg += kg;
      else byQuote.set(keys[i], { quoteNo: keys[i], apartment: s.apartment, kg });
    });
  }
  return [...byQuote.values()];
}
