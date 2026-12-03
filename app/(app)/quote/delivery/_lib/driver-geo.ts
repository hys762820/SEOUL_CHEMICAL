// 서버에서만 쓴다. 기사 링크의 TMAP 버튼·구간 재조회에 쓸 아파트 좌표.
// 카카오 주소 검색 결과는 약관상 저장하지 않는다 → DB 에 넣지 않고, 필요할 때 다시 찾는다.
// 같은 서버가 살아 있는 동안만 잠깐(6시간) 메모리에 들고 있는다.

import { getGeocoder } from "../_adapters/geocode";
import { addressCandidates } from "./address";
import { incheonAlternatives } from "./regions";
import type { LatLng } from "./types";

const TTL_MS = 6 * 3600_000;
const cache = new Map<string, { at: number; coord: LatLng | null }>();

async function find(address: string): Promise<LatLng | null> {
  const geocoder = getGeocoder();
  const queries = [...new Set(addressCandidates(address).flatMap((q) => [q, ...incheonAlternatives(q)]))];
  for (const q of queries) {
    const r = await geocoder.geocode(q);
    if (r) return r.coord;
  }
  return null;
}

/** 주소 → 좌표 (못 찾으면 null). 실패해도 화면은 열리게 오류는 null 로 */
export async function coordOf(address: string): Promise<LatLng | null> {
  const key = address.trim();
  if (!key) return null;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.coord;
  try {
    const coord = await find(key);
    cache.set(key, { at: Date.now(), coord });
    if (cache.size > 2000) cache.delete(cache.keys().next().value!);
    return coord;
  } catch {
    return null;
  }
}

export async function coordsOf(addresses: string[]): Promise<(LatLng | null)[]> {
  const out: (LatLng | null)[] = [];
  for (const a of addresses) out.push(await coordOf(a));
  return out;
}
