import { describe, expect, it } from "vitest";
import { autoFillLines, isAutoLine, lineKey, mainDepotId, missingStops, setLineDepot, stopDepotIds, tripLoadItems } from "../line-depots";
import type { OrderRow, Stop } from "../types";

// 가짜 견적번호 · 가짜 품목만 쓴다
const row = (quoteNo: string, item: string, unitRaw: string, unitKg: number, bags: number, r = 1) => ({ row: r, quoteNo, item, unitRaw, unitKg, bags }) as OrderRow;
const stop = (id: string, orders: OrderRow[]) => ({ id, orders }) as Stop;
const ids = new Set(["a", "b"]);

describe("품목별 출고 창고", () => {
  const o1 = row("Q-1", "제설제", "25", 25, 40, 1);
  const o2 = row("Q-1", "염화칼슘", "톤백", 1000, 1, 2);
  const s = stop("s1", [o1, o2]);

  it("줄마다 고르고, 곳의 창고는 겹치지 않게", () => {
    let m = setLineDepot({}, o1, "a");
    expect(stopDepotIds(m, s, ids)).toEqual(["a"]);
    expect(missingStops(m, [s], ids)).toHaveLength(1);
    m = setLineDepot(m, o2, "b");
    expect(stopDepotIds(m, s, ids)).toEqual(["a", "b"]);
    expect(missingStops(m, [s], ids)).toHaveLength(0);
    expect(m["Q-1"][lineKey(o2)]).toBe("b");
  });

  it("지우면 빈 견적은 없어지고, 지운 창고는 안 고른 것", () => {
    const m = setLineDepot(setLineDepot({}, o1, "a"), o1, null);
    expect(m).toEqual({});
    const gone = setLineDepot({}, o1, "x");
    expect(stopDepotIds(gone, s, ids)).toEqual([]);
  });

  it("기준 창고 = 무게가 가장 많은 창고", () => {
    const m = setLineDepot(setLineDepot({}, o1, "a"), o2, "b");
    expect(mainDepotId(m, [s], ids)).toBe("a");
  });

  it("품목 이름이 바뀌어도 그 견적 창고가 한 곳이면 그 창고, 갈렸으면 다시 고르기", () => {
    const m = setLineDepot({}, o1, "a");
    const renamed = { ...o1, item: "제설제(신)" } as OrderRow;
    expect(stopDepotIds(m, stop("s1", [renamed]), ids)).toEqual(["a"]);
    const split = setLineDepot(m, o2, "b");
    expect(stopDepotIds(split, stop("s1", [renamed, o2]), ids)).toEqual(["b"]);
    // 그냥 안 고른 줄은 같은 견적이라도 채우지 않는다
    expect(missingStops(m, [stop("s1", [o1, o2])], ids)).toHaveLength(1);
  });
});

describe("창고마다 실을 품목 (기사 화면)", () => {
  it("같은 품목 · 규격은 합치고, 나눠 실은 곳은 이 차 몫만큼", () => {
    const s1 = { ...stop("s1", [row("Q-1", "제설제", "20", 20, 100), row("Q-1", "염화칼슘", "25", 25, 40, 2)]), weightKg: 3000 } as Stop;
    const s2 = { ...stop("s2", [row("Q-2", "제설제", "20", 20, 50)]), weightKg: 1000 } as Stop;
    const s3 = { ...stop("s3", [row("Q-3", "제설제", "톤백", 1000, 2)]), weightKg: 2000 } as Stop;
    const map = { "Q-1": { "제설제|20": "a", "염화칼슘|25": "b" }, "Q-2": { "제설제|20": "a" }, "Q-3": { "제설제|톤백": "b" } };
    const out = tripLoadItems(map, [{ stop: s1, pieceKg: 3000 }, { stop: s2, pieceKg: 500 }, { stop: s3, pieceKg: 2000 }], ids);
    expect(out.a).toEqual(["제설제 20kg × 125포"]);
    expect(out.b).toEqual(["염화칼슘 25kg × 40포", "제설제 톤백 × 2개"]);
  });
});

describe("지난번 창고로 채우기", () => {
  const o1 = row("Q-7", "제설제", "25", 25, 40, 1);
  const o2 = row("Q-7", "염화칼슘", "톤백", 1000, 1, 2);
  const o3 = row("Q-8", "제설제", "25", 25, 10, 1);
  const last = { [lineKey(o1)]: "a", [lineKey(o2)]: "x" };

  it("안 고른 줄만, 같은 품목 · 규격을 지난번에 보낸 창고로 (지운 창고 · 잠긴 곳 · 이미 고른 줄은 빼고)", () => {
    const picked = setLineDepot({}, o3, "b");
    const fill = autoFillLines(picked, last, [stop("s7", [o1, o2]), stop("s8", [o3])], ids, () => false);
    expect(fill).toEqual({ a: [{ stopId: "s7", row: 1 }] });
    expect(autoFillLines({}, last, [stop("s7", [o1])], ids, () => true)).toEqual({});
  });

  it("자동으로 채운 줄 표시", () => {
    expect(isAutoLine({ "Q-7": { [lineKey(o1)]: true } }, o1)).toBe(true);
    expect(isAutoLine({ "Q-7": { [lineKey(o1)]: true } }, o2)).toBe(false);
  });
});
