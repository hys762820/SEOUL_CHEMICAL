import { kakaoGeocoder } from "./kakao";
import { sampleGeocoder } from "./sample";
import type { Geocoder } from "./types";

// 쓸 서비스를 고른다. 키가 있는 것 중 위에 있는 것을 쓴다.
// 도로명주소 좌표제공 API(JUSO_COORD_KEY)나 브이월드가 승인되면 여기에 먼저 넣는다. 그쪽은 좌표를 저장해도 된다.
export function getGeocoder(): Geocoder {
  const kakao = process.env.KAKAO_REST_KEY?.trim();
  if (kakao) return kakaoGeocoder(kakao);
  return sampleGeocoder;
}

export type { Geocoder, GeoResult } from "./types";
