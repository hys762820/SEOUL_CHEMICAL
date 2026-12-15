import { describe, expect, it } from "vitest";
import { dropStopFromSnapshot, liveStopKeyOf, stopKeyOf, type RouteSnapshot, type SnapStop } from "../driver-view";

// 관리자 모드 [빼기]: 보낸 운행에서 그 곳을 처음부터 없던 것처럼 뺀다. 가짜 견적·배송지만 쓴다.
const snap = (seq: number, q: string): SnapStop => ({
  seq, quoteNos: [q], aptKey: `A-${seq}`, apt: `A-${seq}`, addr: "가짜로 1", items: "가짜 20kg×10포",
  place: "지상" as SnapStop["place"], tonbag: false, method: "수작업", window: null, tel: null,
});
const route: RouteSnapshot = {
  v: 1,
  backDriveMin: 30,
  rest: { afterSeq: 2, len: 60 },
  stops: [snap(1, "Q-1"), snap(2, "Q-2"), snap(3, "Q-3")],
  depot: { name: "창고 가", addr: "", seqs: [1, 2] },
  pickups: [{ name: "창고 나", addr: "", seqs: [2] }, { name: "창고 다", addr: "", seqs: [3] }],
};

describe("[빼기] 운행에서 한 곳 지우기", () => {
  it("그 곳만 빠지고 남은 곳 번호(seq)는 그대로", () => {
    const r = dropStopFromSnapshot(route, 2);
    expect(r.stops.map((s) => s.seq)).toEqual([1, 3]);
    expect(stopKeyOf(r.stops)).toBe("Q-1/Q-3");
    // 예전 '빠짐' 표시로 맞추던 열쇠와 같다 (보낸 링크 · 확정 노선이 계속 같은 운행으로 보임)
    expect(stopKeyOf(r.stops)).toBe(liveStopKeyOf(route.stops, new Set([2])));
  });
  it("쉬는 자리가 뺀 곳 뒤였으면 앞 곳 뒤로", () => {
    expect(dropStopFromSnapshot(route, 2).rest).toEqual({ afterSeq: 1, len: 60 });
    expect(dropStopFromSnapshot({ ...route, rest: { afterSeq: 1, len: 60 } }, 1).rest).toBeNull();
    expect(dropStopFromSnapshot(route, 3).rest).toEqual({ afterSeq: 2, len: 60 });
  });
  it("창고에서 싣는 번호에서도 빠지고, 실을 곳이 없어진 추가 창고는 안 들른다", () => {
    const r = dropStopFromSnapshot(route, 2);
    expect(r.depot?.seqs).toEqual([1]);
    expect(r.pickups?.map((p) => p.name)).toEqual(["창고 다"]);
  });
  it("없는 번호면 그대로", () => {
    expect(dropStopFromSnapshot(route, 9)).toBe(route);
  });
  it("옛 링크(쉬는 자리 · 창고 정보 없음)도 된다", () => {
    const old: RouteSnapshot = { v: 1, backDriveMin: 0, stops: [snap(1, "Q-1"), snap(2, "Q-2")] };
    const r = dropStopFromSnapshot(old, 1);
    expect(r.stops.map((s) => s.seq)).toEqual([2]);
    expect("rest" in r).toBe(false);
    expect("depot" in r).toBe(false);
  });
});
