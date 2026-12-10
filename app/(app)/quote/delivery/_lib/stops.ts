// 견적 줄을 배송지(아파트)로 묶고, 배차 전에 확인할 것을 찾는다.

import { DEFAULT_UNLOAD_MIN } from "./dispatch";
import { isOutOfServiceSido, normalizeSido, regionFromText } from "./regions";
import { parseTimeText, windowFromNotes, type TimeWindow } from "./time-window";
import type { IssueCode, OrderRow, Stop } from "./types";

const key = (s: string) => s.replace(/[\s()（）\-_.,]/g, "").toLowerCase();

/** 줄 하나의 무게(kg). 규격이 숫자가 아니거나 수량이 없으면 null */
export function rowWeightKg(r: OrderRow): number | null {
  if (r.unitKg == null || r.bags == null) return null;
  return r.unitKg * r.bags;
}

/**
 * 같은 아파트(이름과 상세주소가 같은 것)를 한 배송지로 합친다.
 * 상세주소가 없으면 이름만으로 합친다.
 */
export function groupStops(rows: OrderRow[]): Stop[] {
  const map = new Map<string, OrderRow[]>();
  for (const r of rows) {
    const k = `${key(r.apartment)}|${key(r.address)}`;
    const list = map.get(k) ?? [];
    list.push(r);
    map.set(k, list);
  }
  const stops: Stop[] = [];
  for (const [k, orders] of map) {
    const first = orders[0];
    const notes = [...new Set(orders.flatMap((o) => [o.specialNote, o.remark]).filter(Boolean))];
    const weights = orders.map(rowWeightKg);
    // 약속 시간: 엑셀 시간 칸이 먼저, 없으면 메모
    let sheetWindow: TimeWindow | null = null;
    let sheetWindowSource: Stop["sheetWindowSource"] = null;
    for (const o of orders) {
      const w = parseTimeText(o.timeText ?? "");
      if (w) {
        sheetWindow = w;
        sheetWindowSource = "sheet";
        break;
      }
    }
    if (!sheetWindow) {
      sheetWindow = windowFromNotes(notes);
      if (sheetWindow) sheetWindowSource = "note";
    }
    // 배송지 연락처: 처음으로 적힌 값
    const firstOf = (f: (o: OrderRow) => string) => orders.map(f).find((v) => v.trim())?.trim() ?? "";
    const contactName = firstOf((o) => o.contactName ?? "");
    const stop: Stop = {
      id: `s-${first.row}-${k.length}`,
      apartment: first.apartment || "(이름 없음)",
      address: first.address,
      regionText: first.regionText,
      orders,
      weightKg: weights.reduce<number>((s, w) => s + (w ?? 0), 0),
      unloadMethod: [...new Set(orders.map((o) => o.unloadMethod).filter(Boolean))].join(", "),
      unloadPlace: [...new Set(orders.map((o) => o.unloadPlace).filter(Boolean))].join(", "),
      notes,
      unloadMin: DEFAULT_UNLOAD_MIN,
      sheetDate: orders.map((o) => o.deliveryDate).filter(Boolean).sort()[0] ?? undefined,
      sheetWindow,
      sheetWindowSource,
      timeWindow: sheetWindow,
      windowSource: sheetWindowSource,
      sheetContactName: contactName,
      contactName,
      contactSource: contactName ? "sheet" : null,
      contactMobile: firstOf((o) => o.contactMobile ?? ""),
      contactOffice: firstOf((o) => o.contactOffice ?? ""),
      coord: null,
      regionId: regionFromText(first.address, first.regionText),
      regionFixed: false,
      weightFixed: false,
      geocoded: false,
      issues: [],
    };
    stop.issues = findIssues(stop);
    stops.push(stop);
  }
  return stops;
}

/** 배차 전에 사람이 확인해야 하는 것. 좌표 변환 결과(geocoded, coord)도 본다. */
export function findIssues(s: Stop): IssueCode[] {
  const issues: IssueCode[] = [];
  const addr = s.address.trim();
  // 주소가 비었거나, 도로명·지번 숫자가 없는 업체명만 적힌 경우 ("A상사", "B물류")
  if (!addr || !/\d/.test(addr)) issues.push("no-address");
  if (!s.weightFixed && s.orders.some((o) => rowWeightKg(o) == null)) issues.push("unknown-weight");
  if (s.weightKg <= 0 && !issues.includes("unknown-weight")) issues.push("unknown-weight");
  // 아파트 주문은 보통 1~5톤이다. 30톤이 넘으면(예: 톤백 200개 = 200톤) 수량을 잘못 적었을 수 있으니 확인
  if (!s.weightFixed && s.weightKg > HEAVY_CHECK_KG && !issues.includes("unknown-weight")) issues.push("unknown-weight");
  if (/택배/.test(s.unloadMethod)) issues.push("parcel");
  // 권역 밖(경북 등)이어도 막지 않는다. 묶기는 좌표로 하므로 주소만 맞으면 된다 (화면에 "새 지역" 표시)
  if (s.geocoded && !s.coord && !issues.includes("no-address")) issues.push("geocode-failed");
  return issues;
}

/** 권역 목록에 없는 곳이면 "새 지역 (경북)" 같은 글자. 막지 않고 표시만 한다. 권역이 있거나 주소가 없으면 null */
export function newAreaLabel(s: Stop): string | null {
  if (s.regionId || s.issues.includes("no-address")) return null;
  const text = s.address.trim() || s.regionText;
  if (!isOutOfServiceSido(text) && !(s.geocoded && s.coord)) return null;
  const sido = normalizeSido(text);
  return sido ? `새 지역 (${sido})` : "새 지역";
}

/** 한 곳 무게가 이보다 많으면 수량 확인 (톤백 수량 오기 등) */
export const HEAVY_CHECK_KG = 30000;

/** 품목별 포 수 요약: "친환경제설제 20kg×80포, 염화칼슘77 FLAKE 톤백(1톤)×2개" */
export function itemSummary(s: Stop): string {
  return s.orders
    .map((o) => {
      const numeric = /^\s*[\d,.]+\s*$/.test(o.unitRaw);
      if (numeric) return `${o.item || "품목?"} ${o.unitRaw}kg×${o.bags ?? "?"}포`;
      if (o.unitKg != null) return `${o.item || "품목?"} ${o.unitRaw}(${o.unitKg / 1000}톤)×${o.bags ?? "?"}개`;
      return `${o.item || "품목?"} ${o.unitRaw}×${o.bags ?? "?"}포`;
    })
    .join(", ");
}

export function formatKg(kg: number): string {
  return kg >= 1000 ? `${Number((kg / 1000).toFixed(2))}톤` : `${Math.round(kg)}kg`;
}
