// 관공서 표시: 담당자가 대기 목록 · 배차 목록에서 [🏛 관공서]로 직접 표시한다 (자동으로 고르지 않음. 25톤 차라 꼼꼼히).
// 관공서는 혼자 가는 운행이 되고 큰 차(5톤 넘는 차) 기사님에게만 간다 (dispatch.ts soloOf, fleet.ts assignTrips).
// DB 에만 저장한다: store.ts 로 바뀐 것만 보낸다 (표 quote_delivery_gov).

import type { Stop } from "./types";

/** 견적번호 → true */
export type SavedGov = Record<string, true>;

const keysOf = (s: Stop) => s.orders.map((o) => o.quoteNo || `row-${o.row}`);

/** 저장된 관공서 표시를 배송지에 입힌다 (견적번호 하나라도 표시돼 있으면 관공서) */
export function withGov(s: Stop, saved: SavedGov): Stop {
  const on = keysOf(s).some((k) => saved[k]);
  if (on === !!s.gov) return s;
  return on ? { ...s, gov: true } : { ...s, gov: undefined };
}

/** 배송지의 관공서 표시를 켜거나 끈다 (그 배송지의 견적번호 모두) */
export function setSavedGov(saved: SavedGov, s: Stop, on: boolean): SavedGov {
  const next = { ...saved };
  for (const k of keysOf(s)) {
    if (on) next[k] = true;
    else delete next[k];
  }
  return next;
}
