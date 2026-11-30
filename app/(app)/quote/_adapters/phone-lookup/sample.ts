// 샘플 구현. 외부로 아무것도 보내지 않고, 번호와 관계없이 같은 가짜 후보를 돌려준다.

import type { PhoneLookup } from "./types";

export const samplePhoneLookup: PhoneLookup = {
  isSample: true,
  async find() {
    return [
      { name: "샘플 후보 C-1 아파트", sido: "샘플도", sigungu: "가나시", addressDetail: "가상로 11", sourceUrl: "" },
      { name: "샘플 후보 C-2 아파트", sido: "샘플도", sigungu: "다라시", addressDetail: "가상로 12", sourceUrl: "" },
    ];
  },
};
