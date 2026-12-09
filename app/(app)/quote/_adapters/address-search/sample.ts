// 샘플 구현: KAKAO_REST_KEY 가 없을 때. 가명 주소 몇 개를 돌려준다(실제 주소가 아님).

import type { AddressSearch } from "./types";

export const sampleAddressSearch: AddressSearch = {
  isSample: true,
  async search(query) {
    const q = query.trim();
    return [
      { title: `(예시) ${q} A-1 아파트`, roadAddress: "경기 가상시 예시로 1", jibunAddress: "경기 가상시 예시동 1", sido: "경기", sigungu: "가상시", district: "", rest: "예시로 1", zip: "00000" },
      { title: `(예시) ${q} B-2 아파트`, roadAddress: "경기 가상시 샘플구 연습로 22", jibunAddress: "경기 가상시 샘플구 연습동 22", sido: "경기", sigungu: "가상시", district: "샘플구", rest: "연습로 22", zip: "00000" },
    ];
  },
};
