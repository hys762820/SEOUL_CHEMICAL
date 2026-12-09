// 운반비 나누기.
// 담당자가 확정 목록 기사님 줄에 그날 준 운반비 총액(운행이 몇 번이든 하루 한 금액)을 넣으면,
// 그날 그 기사님이 실제로 내려 준 곳끼리 실은 무게 비율로 나눈다. 품목은 따지지 않는다.
// - 못 내림·빠짐은 빼고 나눈다 (배차 이력에서 자동).
// - 덜 실은 날(5톤 차에 3톤)도 총액을 실은 곳끼리 다 나눈다.
// - 원 단위로 반올림하고, 반올림으로 생긴 차이(몇 원)는 가장 많이 실은 곳에서 맞춘다 (회사 답 2026-12-09: 무게 비율 · 원 단위 반올림).
// 저장: 표 quote_delivery_freight (날짜·차 → 총액). 아파트별 몫은 저장하지 않고 볼 때마다 계산한다.
//
// 배차 현황 엑셀의 '배송료' 칸이 이 몫이다 (dispatch-status.ts).

export const FREIGHT_RULE = {
  /** weight = 실은 무게(kg) 비율, bags = 포대 개수 비율 (포대 수를 모르면 무게로) */
  basis: "weight" as "weight" | "bags",
  /** 몫을 이 단위(원)로 반올림한다 (1 = 원 단위, 10 = 10원 단위) */
  unit: 1,
  /** 반올림 차이를 맞추는 곳: largest = 가장 많이 실은 곳 */
  remainder: "largest" as const,
};

export type FreightPart = { key: string; kg: number; bags?: number | null };

/** 총액을 나눈 몫 (key → 원). 몫을 다 더하면 총액과 같다. 실은 양을 모두 모르면 똑같이 나눈다 */
export function splitFreight(total: number, parts: FreightPart[], rule = FREIGHT_RULE): Map<string, number> {
  const out = new Map<string, number>();
  if (!parts.length || !(total > 0)) {
    for (const p of parts) out.set(p.key, 0);
    return out;
  }
  const amt = Math.round(total);
  const unit = rule.unit > 0 ? rule.unit : 1;
  const sizeOf = (p: FreightPart) => {
    const v = rule.basis === "bags" && p.bags != null && p.bags > 0 ? p.bags : p.kg;
    return Number.isFinite(v) && v > 0 ? v : 0;
  };
  let sizes = parts.map(sizeOf);
  if (sizes.every((v) => v === 0)) sizes = parts.map(() => 1);
  const sum = sizes.reduce((a, b) => a + b, 0);
  let given = 0;
  parts.forEach((p, i) => {
    const share = Math.round((amt * sizes[i]) / sum / unit) * unit;
    out.set(p.key, share);
    given += share;
  });
  // 반올림 차이(+/-) → 가장 많이 실은 곳 (같으면 앞쪽)
  let big = 0;
  sizes.forEach((v, i) => {
    if (v > sizes[big]) big = i;
  });
  const k = parts[big].key;
  out.set(k, out.get(k)! + (amt - given));
  return out;
}

/** 품목·수량 글(stops.ts 요약)에서 무게와 포대 수 (예: '염화칼슘 25kg×60포, 제설제 톤백(1톤)×2개') */
export function loadOfItems(items: string | null | undefined): { kg: number; bags: number } {
  let kg = 0;
  let bags = 0;
  for (const m of (items ?? "").matchAll(/(\d+(?:\.\d+)?)\s*kg\s*×\s*(\d+)|\((\d+(?:\.\d+)?)톤\)\s*×\s*(\d+)/g)) {
    const n = Number(m[2] ?? m[4]);
    kg += m[1] != null ? Number(m[1]) * n : Number(m[3]) * 1000 * n;
    bags += n;
  }
  return { kg, bags };
}

/** 운반비 입력 글 → 원 (쉼표·'원' 허용). 빈 칸이면 null(지움), 잘못되면 undefined */
export function parseWon(text: string): number | null | undefined {
  const t = text.replace(/[,\s원]/g, "");
  if (!t) return null;
  if (!/^\d{1,9}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 100_000_000 ? n : undefined;
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

// ── 배차 이력: 배송 끝난 기록에 몫 붙이기 ──

export type FreightRoute = {
  token: string;
  date: string;
  truckId: string | null;
  stops: { seq: number; quoteNo: string | null; result: string; items?: string }[];
};
export type FreightLock = { date: string; truckId: string; stops: { keys: string[]; pieceKg: number }[] };

/** 몫을 붙이는 열쇠: 기록(token)의 배송지(seq) */
export const shareKey = (token: string, seq: number) => `${token}|${seq}`;

/**
 * 날짜·기사님마다 총액을 그날 내려 준 곳(완료·자동 완료)끼리 나눈다.
 * 실은 무게는 확정 운행(locks)에서 찾고, 없으면 품목·수량 글에서 읽는다.
 * 돌려줌: share = 배송지 몫, total = 기록(token) → 그날 그 기사님 총액
 */
export function historyFreight(
  routes: FreightRoute[],
  totalOf: (date: string, truckId: string) => number | undefined,
  locks: FreightLock[],
  rule = FREIGHT_RULE,
): { share: Map<string, number>; total: Map<string, number> } {
  const share = new Map<string, number>();
  const total = new Map<string, number>();
  const groups = new Map<string, FreightRoute[]>();
  for (const r of routes) {
    if (!r.truckId) continue;
    const g = `${r.date}|${r.truckId}`;
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  for (const list of groups.values()) {
    const { date, truckId } = list[0];
    const amount = totalOf(date, truckId!);
    if (amount == null) continue;
    const trips = locks.filter((l) => l.date === date && l.truckId === truckId);
    const parts: FreightPart[] = [];
    for (const r of list) {
      total.set(r.token, amount);
      // 이 기록과 가장 많이 겹치는 확정 운행 (같은 곳을 두 번 나눠 간 날도 그 운행의 실은 양)
      const nos = new Set(r.stops.map((s) => s.quoteNo).filter(Boolean) as string[]);
      const trip = trips
        .map((t) => ({ t, n: t.stops.filter((s) => s.keys.some((k) => nos.has(k))).length }))
        .sort((a, b) => b.n - a.n)[0];
      for (const s of r.stops) {
        if (s.result !== "done" && s.result !== "auto") continue;
        const fromItems = loadOfItems(s.items);
        const locked = trip?.n ? trip.t.stops.find((x) => s.quoteNo != null && x.keys.includes(s.quoteNo)) : undefined;
        parts.push({ key: shareKey(r.token, s.seq), kg: locked?.pieceKg ?? fromItems.kg, bags: fromItems.bags || null });
      }
    }
    for (const [k, v] of splitFreight(amount, parts, rule)) share.set(k, v);
  }
  return { share, total };
}
