// 샘플 구현. 외부로 아무것도 보내지 않는다.
// 지어낸 후보를 실제 접수에 저장하지 않도록 빈 목록을 돌려주고, 화면은 'AI 미연결'이라고 알린다.

import type { PhoneLookup } from "./types";

export const samplePhoneLookup: PhoneLookup = {
  isSample: true,
  async find() {
    return [];
  },
};
