// 긴급 건: 발주 후 10일이 지나면 자동으로 긴급 (2차 미팅 요청). 화면 위에 알리고, 목록 맨 위에 두고,
// 차가 모자랄 때 먼저 배정한다.
// 기준은 발주일뿐이다. 발주일이 아직 없는 곳(견적만 받고 아파트 결재 중)은 긴급으로 보지 않는다.
// 접수일은 견적 문의 날짜라 발주까지 1~4주가 걸리므로, 접수일로 세면 긴급이 실제보다 훨씬 많이 잡힌다.
// 발주일이 없으면 접수일부터 지난 날(days)만 알려 주고 정렬에 쓴다.

import type { Stop } from "./types";

export const URGENT_DAYS = 10;

export type Urgency = {
  /** 센 기준 날짜 */
  baseDate: string;
  basis: "발주일" | "접수일";
  /** 기준일부터 오늘까지 지난 날 */
  days: number;
  urgent: boolean;
};

const dayNum = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** 배송지의 발주일: 가장 이른 발주일, 없으면 가장 이른 접수일 */
export function orderDateOf(s: Stop): { date: string; basis: "발주일" | "접수일" } | null {
  const ordered = s.orders.map((o) => o.orderedAt).filter(Boolean).sort()[0];
  if (ordered) return { date: ordered, basis: "발주일" };
  const received = s.orders.map((o) => o.receivedAt).filter(Boolean).sort()[0];
  return received ? { date: received, basis: "접수일" } : null;
}

/** 배송지에서 가장 오래된 견적 기준. 날짜가 하나도 없으면 null */
export function urgencyOf(s: Stop, today: string, days = URGENT_DAYS): Urgency | null {
  const ordered = s.orders.map((o) => o.orderedAt).filter(Boolean).sort();
  const received = s.orders.map((o) => o.receivedAt).filter(Boolean).sort();
  const baseDate = ordered[0] ?? received[0];
  if (!baseDate || !today) return null;
  const passed = Math.round(dayNum(today) - dayNum(baseDate));
  // 발주일이 있을 때만 긴급
  return { baseDate, basis: ordered[0] ? "발주일" : "접수일", days: passed, urgent: !!ordered[0] && passed >= days };
}
