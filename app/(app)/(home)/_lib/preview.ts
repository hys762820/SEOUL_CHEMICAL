// 홈 '예시 화면'(주소 끝에 ?preview=1) 에서 쓰는 가짜 값(배차만. 뉴스 · 입찰 예시는 2026-12-09 담당자 요청으로 뺐다). 데이터가 아직 없을 때 화면이 어떻게 보이는지 확인용이다.
// 거래처·기관 이름은 가명(A-1 등)이다. 화면에는 '예시' 표시가 붙는다. 실제 값과 섞지 않는다.

import type { DeliveryToday } from "../../quote/delivery/_lib/public";

/** 배차 시간대 줄의 한 곳(배차 함수에 시각·상태가 생기면 같은 모양으로 받는다) */
export type DeliveryStop = { time: string; place: string; status: "done" | "failed" | "pending"; /** 맡은 기사(오늘 현황 팝업에 보임) */ driver?: string };

/** 기사별 오늘 회전 하나(배차 담당에게 이 모양으로 요청, home.md). 예시 화면은 가명 */
export type DeliveryTrip = {
  /** 기사 이름 */
  driver: string;
  /** 차 크기. 예: "5톤" */
  vehicle: string;
  /** 오늘 몇 번째 회전인지 */
  trip: number;
  /** 이 회전의 곳 수 · 끝난 곳 · 못 한 곳 */
  stops: number;
  done: number;
  failed: number;
  /** 출발 전 · 배송 중 · 끝 */
  status: "ready" | "driving" | "finished";
  /** 기사님께 보냈는지 */
  sent: boolean;
  /** 다음 배송(끝났으면 null) */
  next: { time: string; place: string } | null;
};

export function previewDelivery(today: string): DeliveryToday & { stops_: DeliveryStop[]; trips_: DeliveryTrip[] } {
  const stops_: DeliveryStop[] = [
    { time: "08:30", place: "A-1 아파트", status: "done", driver: "기사 A" },
    { time: "09:40", place: "A-2 아파트", status: "done", driver: "기사 A" },
    { time: "10:50", place: "B-1 아파트", status: "done", driver: "기사 A" },
    { time: "11:30", place: "B-2 아파트", status: "failed", driver: "기사 B" },
    { time: "13:10", place: "C-1 아파트", status: "done", driver: "기사 B" },
    { time: "14:00", place: "C-2 아파트", status: "pending", driver: "기사 B" },
    { time: "15:20", place: "D-1 아파트", status: "pending", driver: "기사 C" },
    { time: "16:30", place: "D-2 아파트", status: "pending", driver: "기사 C" },
  ];
  return {
    date: today,
    href: "/quote/delivery",
    planned: true,
    routes: 3,
    stops: stops_.length,
    done: stops_.filter((s) => s.status === "done").length,
    failed: stops_.filter((s) => s.status === "failed").length,
    unsent: 1,
    stops_,
    trips_: [
      { driver: "기사 A", vehicle: "5톤", trip: 1, stops: 3, done: 3, failed: 0, status: "finished", sent: true, next: null },
      { driver: "기사 B", vehicle: "5톤", trip: 1, stops: 3, done: 1, failed: 1, status: "driving", sent: true, next: { time: "14:00", place: "C-2 아파트" } },
      { driver: "기사 C", vehicle: "2.5톤", trip: 1, stops: 2, done: 0, failed: 0, status: "ready", sent: false, next: { time: "15:20", place: "D-1 아파트" } },
    ],
  };
}

/** 오늘 이후 예정된 배차 하루(배차 담당에게 이 모양으로 요청, home.md). 날짜 순 */
export type DeliveryUpcoming = {
  /** 배송 날짜(서울, YYYY-MM-DD) */
  date: string;
  /** 노선(회전) 수 · 배송할 곳 수 */
  routes: number;
  stops: number;
  /** 기사님께 안 보낸 회전 수 */
  unsent: number;
};

/** 날짜에 n일 더하기(YYYY-MM-DD) */
function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** 예시: 오늘 배차는 없고 이후 예정이 있는 날(가명 없이 건수만) */
export function previewUpcoming(today: string): DeliveryToday & { upcoming_: DeliveryUpcoming[] } {
  return {
    ...emptyDay(today),
    upcoming_: [
      { date: addDays(today, 1), routes: 3, stops: 8, unsent: 1 },
      { date: addDays(today, 2), routes: 2, stops: 5, unsent: 2 },
      { date: addDays(today, 5), routes: 1, stops: 3, unsent: 1 },
    ],
  };
}

/** 예시: 오늘도 이후도 배차가 없는 날 */
export function previewNone(today: string): DeliveryToday & { upcoming_: DeliveryUpcoming[] } {
  return { ...emptyDay(today), upcoming_: [] };
}

function emptyDay(today: string): DeliveryToday {
  return { date: today, href: "/quote/delivery", planned: false, routes: 0, stops: 0, done: 0, failed: 0, unsent: 0 };
}
