import { REGION_BY_ID, regionFromText } from "../../_lib/regions";
import type { Geocoder, GeoResult } from "./types";

// 키가 없을 때 쓰는 샘플. 주소 글자로 권역을 찾고, 권역 중심 둘레(약 6km 안)에 주소마다 같은 자리를 준다.
// 실제 위치가 아니다. 화면과 배차 흐름을 확인하는 용도다.

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const sampleGeocoder: Geocoder = {
  name: "샘플 좌표 (키 없음)",
  storable: true,
  async geocode(address: string): Promise<GeoResult | null> {
    const regionId = regionFromText(address);
    if (!regionId) return null;
    const r = REGION_BY_ID[regionId];
    const h = hash(address);
    const angle = ((h % 3600) / 3600) * 2 * Math.PI;
    const dist = (((h >>> 12) % 1000) / 1000) * 0.055; // 약 6km
    return {
      coord: { lat: r.center.lat + Math.sin(angle) * dist * 0.8, lng: r.center.lng + Math.cos(angle) * dist },
      sido: r.sido[0],
      sgg: r.sgg[0] ?? "",
      matched: address,
    };
  },
};
