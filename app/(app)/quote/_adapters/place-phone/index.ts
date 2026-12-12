// 어떤 지도 서비스로 번호를 찾을지 고른다. 키가 있는 서비스만 쓴다(없으면 빈 목록 = 샘플 구현). 서버에서만 부른다.
// 환경 변수: KAKAO_REST_KEY (배차와 같은 카카오 REST 키), QUOTE_GOOGLE_PLACES_KEY (구글 클라우드 Places API (New) 키)

import { createGooglePlacePhone } from "./google";
import { createKakaoPlacePhone } from "./kakao";
import { samplePlacePhone } from "./sample";
import type { PlacePhoneSearch } from "./types";

export function getPlacePhoneSearches(): PlacePhoneSearch[] {
  const list: PlacePhoneSearch[] = [];
  const kakao = process.env.KAKAO_REST_KEY?.trim();
  if (kakao) list.push(createKakaoPlacePhone(kakao));
  const google = process.env.QUOTE_GOOGLE_PLACES_KEY?.trim();
  if (google) list.push(createGooglePlacePhone(google));
  return list.length > 0 ? list : [samplePlacePhone];
}

export type { PlacePhoneSearch } from "./types";
