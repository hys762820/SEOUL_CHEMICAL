// 주소 검색 서비스를 고른다. 키가 있으면 카카오, 없으면 샘플. 서버에서만 부른다.
// 환경 변수: KAKAO_REST_KEY (번호 찾기 · 배차와 같은 카카오 REST 키)

import { createKakaoAddressSearch } from "./kakao";
import { sampleAddressSearch } from "./sample";
import type { AddressSearch } from "./types";

export function getAddressSearch(): AddressSearch {
  const kakao = process.env.KAKAO_REST_KEY?.trim();
  return kakao ? createKakaoAddressSearch(kakao) : sampleAddressSearch;
}

export type { AddressHit, AddressSearch } from "./types";
