// 홈 '예시 화면'(주소 끝에 ?preview=1) 에서 쓰는 가짜 값. 데이터가 아직 없을 때 화면이 어떻게 보이는지 확인용이다.
// 거래처·기관 이름은 가명(A-1 등)이다. 화면에는 '예시' 표시가 붙는다. 실제 값과 섞지 않는다.

import type { BidNewNotices } from "../../bid/_lib/public";
import type { DeliveryToday } from "../../quote/delivery/_lib/public";

/** 배차 시간대 줄의 한 곳(배차 함수에 시각·상태가 생기면 같은 모양으로 받는다) */
export type DeliveryStop = { time: string; place: string; status: "done" | "failed" | "pending" };

export function previewBid(today: string, yesterday: string): BidNewNotices {
  const n = (id: number, name: string, inst: string, item: string, day: string, close: string) => ({
    id,
    noticeName: name,
    demandInstName: inst,
    itemName: item,
    postedAt: `${day}T09:00:00+09:00`,
    closeAt: close,
    href: "/bid",
  });
  return {
    today: {
      date: today,
      count: 5,
      notices: [
        n(1, "(예시) 2026년 제설용 염화칼슘 구매", "A시청", "염화칼슘", today, `${today}T18:00:00+09:00`),
        n(2, "(예시) 도로관리용 제설제 공급", "B군청", "염화칼슘", today, "2026-12-09T10:00:00+09:00"),
        n(3, "(예시) 정수장 가성소다 단가계약", "C수자원", "가성소다", today, "2026-12-12T10:00:00+09:00"),
        n(4, "(예시) 비식용소금 연간 구매", "D도로공사", "비식용소금", today, "2026-12-15T10:00:00+09:00"),
        n(5, "(예시) 하수처리 약품 구매", "E환경공단", "가성소다", today, "2026-12-20T10:00:00+09:00"),
      ],
    },
    yesterday: {
      date: yesterday,
      count: 3,
      notices: [
        n(6, "(예시) 겨울철 제설자재 구매", "F구청", "염화칼슘", yesterday, "2026-12-08T10:00:00+09:00"),
        n(7, "(예시) 제설용 소금 긴급 구매", "G시청", "비식용소금", yesterday, "2026-12-07T10:00:00+09:00"),
        n(8, "(예시) 수처리제 단가계약", "H공사", "요소", yesterday, "2026-12-18T10:00:00+09:00"),
      ],
    },
    lastCollectedAt: `${today}T02:30:00Z`,
    isSample: false,
  };
}

export function previewDelivery(today: string): DeliveryToday & { stops_: DeliveryStop[] } {
  const stops_: DeliveryStop[] = [
    { time: "08:30", place: "A-1 아파트", status: "done" },
    { time: "09:40", place: "A-2 아파트", status: "done" },
    { time: "10:50", place: "B-1 아파트", status: "done" },
    { time: "11:30", place: "B-2 아파트", status: "failed" },
    { time: "13:10", place: "C-1 아파트", status: "done" },
    { time: "14:00", place: "C-2 아파트", status: "pending" },
    { time: "15:20", place: "D-1 아파트", status: "pending" },
    { time: "16:30", place: "D-2 아파트", status: "pending" },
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
  };
}
