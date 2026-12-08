// 샘플 구현: 키가 없을 때. 외부로 아무것도 보내지 않고 빈 목록을 돌려준다(지어낸 후보를 실제 접수에 저장하지 않게).
// 키가 하나도 없으면 index.ts 가 이 구현을 돌려주고, 화면은 '지도 검색 미연결'로 알린다.

import type { PlacePhoneSearch } from "./types";

export const samplePlacePhone: PlacePhoneSearch = {
  source: "kakao",
  isSample: true,
  async find() {
    return [];
  },
};
