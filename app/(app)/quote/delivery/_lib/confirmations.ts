// 배송일 확정. 담당자가 아파트에 전화해서 "이날 배송해도 되나요?" 허락을 받으면 그 날짜로 확정한다.
// 같은 날짜로 확정된 곳만 모아서 배차한다.
//
// 전화는 며칠에 걸쳐 하므로 새로고침하거나 엑셀을 다시 올려도 남아 있어야 한다.
// 지금은 이 브라우저(localStorage)에 견적번호 → 확정일만 저장한다. 아파트명·주소는 저장하지 않는다.
// 여러 사람이 같이 쓰려면 DB 표(quote_delivery_confirmations)로 옮긴다.

import type { Stop } from "./types";

const STORAGE_KEY = "seoul-chemical:delivery-confirmations:v1";

export type Confirmation = { date: string; at: string };
export type Confirmations = Record<string, Confirmation>;

export function loadConfirmations(): Confirmations {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Confirmations) : {};
  } catch {
    return {};
  }
}

export function saveConfirmations(c: Confirmations): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
  } catch {
    // 저장 공간이 없거나 막혀 있으면 이번 화면에서만 유지된다.
  }
}

/** 배송지의 견적번호들. 견적번호가 없으면 엑셀 행 번호로 대신한다. */
export function stopKeys(s: Stop): string[] {
  return s.orders.map((o) => o.quoteNo || `row-${o.row}`);
}

/** 배송지의 확정일. 견적 중 하나라도 확정돼 있으면 그 날짜 */
export function confirmedDateOf(s: Stop, c: Confirmations): string | null {
  for (const k of stopKeys(s)) if (c[k]) return c[k].date;
  return null;
}

/** 배송지(의 모든 견적)를 date 로 확정한다. null 이면 확정 취소. */
export function withStopDate(c: Confirmations, stops: Stop[], date: string | null): Confirmations {
  const next = { ...c };
  const at = new Date().toISOString();
  for (const s of stops) {
    for (const k of stopKeys(s)) {
      if (date) next[k] = { date, at };
      else delete next[k];
    }
  }
  return next;
}
