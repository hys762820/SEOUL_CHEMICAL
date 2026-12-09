// [주소 확인 필요]에서 고친 주소·무게·하차 방식 (견적번호 → 고친 값). 이력관리·엑셀 값보다 우선.
// DB 에만 저장한다: store.ts 로 바뀐 것만 보낸다 (표 quote_delivery_fixes). 이력관리 원본은 바꾸지 않는다.
// 한 배송지에 견적이 여럿이면 모든 견적번호에 같은 값을 적는다 (담당자 contacts.ts 와 같은 방식).

import { findIssues } from "./stops";
import type { Stop } from "./types";

export type SavedFix = { address?: string; weightKg?: number; unloadMethod?: string };
export type SavedFixes = Record<string, SavedFix>;

const keysOf = (s: Stop) => s.orders.map((o) => o.quoteNo || `row-${o.row}`);

/** 고친 값을 배송지에 입힌다. 주소가 바뀌면 위치를 다시 찾아야 하므로 좌표를 비운다 */
export function withFix(s: Stop, saved: SavedFixes): Stop {
  const k = keysOf(s).find((x) => saved[x]);
  const f = k ? saved[k] : null;
  if (!f) return s;
  const address = f.address ?? s.address;
  const moved = address !== s.address;
  const next: Stop = {
    ...s,
    address,
    unloadMethod: f.unloadMethod ?? s.unloadMethod,
    weightKg: f.weightKg ?? s.weightKg,
    weightFixed: f.weightKg != null ? true : s.weightFixed,
    ...(moved ? { geocoded: false, coord: null } : {}),
  };
  if (next.address === s.address && next.unloadMethod === s.unloadMethod && next.weightKg === s.weightKg && next.weightFixed === s.weightFixed) return s;
  next.issues = findIssues(next);
  return next;
}

/** 배송지의 고친 값을 바꾼다. 원래 값과 같은 칸은 저장하지 않는다 (원래 = 이력관리·엑셀 값) */
export function setSavedFix(saved: SavedFixes, s: Stop, fix: SavedFix, original: { address: string; weightKg: number; unloadMethod: string }): SavedFixes {
  const v: SavedFix = {};
  const addr = fix.address?.trim();
  if (addr && addr !== original.address) v.address = addr.slice(0, 300);
  if (fix.weightKg != null && fix.weightKg > 0 && fix.weightKg !== original.weightKg) v.weightKg = Math.min(100000, fix.weightKg);
  const um = fix.unloadMethod?.trim();
  if (um && um !== original.unloadMethod) v.unloadMethod = um.slice(0, 40);
  const next = { ...saved };
  for (const k of keysOf(s)) {
    if (Object.keys(v).length) next[k] = v;
    else delete next[k];
  }
  return next;
}
