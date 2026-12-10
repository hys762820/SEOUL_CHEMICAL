// 품목(주문 줄)마다 출고 창고 (2026-12-09). 배차 계획 맨 위 '출고 창고' 표에서 고르고 견적번호 + 품목으로 저장한다
// (표 quote_delivery_line_depots, line-depots-db.ts). 기본 창고는 없다: 다 골라야 배차를 짠다.
// 운행마다 들를 창고 = 그 운행에 든 곳들의 품목 창고 (depots.ts applyDepots 의 needOf).

import type { OrderRow, Stop } from "./types";

/** 견적번호 → (품목 키 → 창고 id) */
export type LineDepots = Record<string, Record<string, string>>;

/** 주문 줄을 가리는 값: 품목 · 규격 (같은 견적에 같은 품목 · 규격이 두 줄이면 같은 창고로 본다) */
export const lineKey = (o: Pick<OrderRow, "item" | "unitRaw">) => `${o.item.trim()}|${o.unitRaw.trim()}`.slice(0, 200);

const quoteOf = (o: OrderRow) => o.quoteNo || `row-${o.row}`;

/**
 * 이 줄의 창고 (목록에 없는 창고 = 지운 창고면 안 고른 것).
 * 이력관리에서 품목 이름 · 규격을 고쳐 키가 안 맞으면: 그 견적에 고른 창고가 한 곳뿐일 때 그 창고로 본다
 * (한 견적은 보통 한 창고. 견적 안에서 창고가 갈렸으면 어느 줄인지 몰라 다시 고르게 한다).
 */
export function lineDepotOf(map: LineDepots, o: OrderRow, depotIds: Set<string>, siblings?: OrderRow[]): string | undefined {
  const q = quoteOf(o);
  const saved = map[q];
  if (!saved) return undefined;
  const id = saved[lineKey(o)];
  if (id) return depotIds.has(id) ? id : undefined;
  // 고쳐진 줄인지: 저장된 키 중 지금 이 견적 줄에 없는 키(옛 이름)가 있을 때만. 그냥 안 고른 줄은 그대로 '고르기'
  const now = new Set((siblings ?? [o]).filter((x) => quoteOf(x) === q).map(lineKey));
  const stale = Object.keys(saved).filter((k) => !now.has(k));
  if (!stale.length) return undefined;
  const all = [...new Set(Object.values(saved).filter((x) => depotIds.has(x)))];
  return all.length === 1 ? all[0] : undefined;
}

/** 이 곳 물건을 싣는 창고들 (안 고른 줄은 빠짐) */
export function stopDepotIds(map: LineDepots, s: Stop, depotIds: Set<string>): string[] {
  return [...new Set(s.orders.map((o) => lineDepotOf(map, o, depotIds, s.orders)).filter((x): x is string => !!x))];
}

/** 창고를 안 고른 줄이 있는 곳 */
export function missingStops(map: LineDepots, stops: Stop[], depotIds: Set<string>): Stop[] {
  return stops.filter((s) => s.orders.some((o) => !lineDepotOf(map, o, depotIds, s.orders)));
}

/** 한 줄 고르기 (null = 지우기). 견적번호가 없는 줄(row-n)은 저장하지 않는다 */
export function setLineDepot(map: LineDepots, o: OrderRow, depotId: string | null): LineDepots {
  const q = quoteOf(o);
  const k = lineKey(o);
  const row = { ...(map[q] ?? {}) };
  if (depotId) row[k] = depotId;
  else delete row[k];
  const next = { ...map };
  if (Object.keys(row).length) next[q] = row;
  else delete next[q];
  return next;
}

/** 저장할 바뀐 줄 (DB 로 보낼 것). auto: 지난번 창고로 자동으로 채운 줄 */
export type LineDepotChange = { quoteNo: string; lineKey: string; depotId: string | null; auto?: boolean };

/** 자동으로 채운 줄 (견적번호 → 품목 키 → true). 화면에 '지난번 창고'로 보여 확인하게 한다 */
export type LineAuto = Record<string, Record<string, true>>;

/** 품목 키 → 지난번(가장 최근에) 그 품목을 보낸 창고 */
export type LastDepots = Record<string, string>;

/** 이 줄이 자동으로 채운 줄인가 */
export const isAutoLine = (auto: LineAuto, o: OrderRow) => !!auto[quoteOf(o)]?.[lineKey(o)];

/**
 * 지난번 창고로 채울 줄: 창고를 안 고른 줄 중 같은 품목 · 규격을 전에 보낸 창고가 있는 줄 (지운 창고는 뺀다).
 * 창고 id → 그 창고로 채울 줄들
 */
export function autoFillLines(map: LineDepots, last: LastDepots, stops: Stop[], depotIds: Set<string>, skip: (s: Stop) => boolean): Record<string, { stopId: string; row: number }[]> {
  const out: Record<string, { stopId: string; row: number }[]> = {};
  for (const s of stops) {
    if (skip(s)) continue;
    for (const o of s.orders) {
      if (lineDepotOf(map, o, depotIds, s.orders)) continue;
      const id = last[lineKey(o)];
      if (id && depotIds.has(id)) (out[id] ??= []).push({ stopId: s.id, row: o.row });
    }
  }
  return out;
}

/** 그날 가장 많이 (무게로) 싣는 창고: 거리표 · 묶기 기준 */
export function mainDepotId(map: LineDepots, stops: Stop[], depotIds: Set<string>): string | undefined {
  const kg: Record<string, number> = {};
  for (const s of stops)
    for (const o of s.orders) {
      const id = lineDepotOf(map, o, depotIds, s.orders);
      if (id) kg[id] = (kg[id] ?? 0) + ((o.unitKg ?? 0) * (o.bags ?? 0) || 1);
    }
  return Object.entries(kg).sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** 실을 품목 글 (기사 화면 '먼저 창고에서 싣기'). itemSummary 와 같은 꼴: 숫자 규격 = 'kg × n포', 톤백 = '× n개' */
function loadText(x: { item: string; unitRaw: string; unitKg: number | null; bags: number }): string {
  const n = Math.round(x.bags);
  if (/^\s*[\d,.]+\s*$/.test(x.unitRaw)) return `${x.item} ${x.unitRaw.trim()}kg × ${n}포`;
  return `${x.item} ${x.unitRaw.trim()} × ${n}${x.unitKg != null ? "개" : "포"}`;
}

/**
 * 운행 하나에서 창고마다 실을 품목 (창고 id → 품목 글들). 같은 품목 · 규격은 합친다.
 * 한 곳을 여러 차로 나눠 가면 이 차에 싣는 몫(pieceKg / 전체)만큼 포대 수를 줄인다.
 */
export function tripLoadItems(map: LineDepots, pieces: { stop: Stop; pieceKg: number }[], depotIds: Set<string>): Record<string, string[]> {
  const acc: Record<string, Map<string, { item: string; unitRaw: string; unitKg: number | null; bags: number }>> = {};
  for (const { stop: s, pieceKg } of pieces) {
    const ratio = s.weightKg > 0 && pieceKg < s.weightKg ? pieceKg / s.weightKg : 1;
    for (const o of s.orders) {
      const id = lineDepotOf(map, o, depotIds, s.orders);
      if (!id || o.bags == null) continue;
      const m = (acc[id] ??= new Map());
      const k = lineKey(o);
      const cur = m.get(k) ?? { item: o.item.trim() || "품목", unitRaw: o.unitRaw, unitKg: o.unitKg, bags: 0 };
      cur.bags += o.bags * ratio;
      m.set(k, cur);
    }
  }
  return Object.fromEntries(Object.entries(acc).map(([id, m]) => [id, [...m.values()].map(loadText)]));
}
