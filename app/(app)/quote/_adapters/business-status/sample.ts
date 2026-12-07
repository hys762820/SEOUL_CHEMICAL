// 샘플 구현: 키가 없을 때. 외부로 보내지 않고 '확인 안 함'을 돌려준다(가짜 상태를 만들어 보여 주지 않는다).

import type { BusinessStatusCheck } from "./types";

export const sampleBusinessStatus: BusinessStatusCheck = {
  isSample: true,
  async check(bno) {
    return { bno, status: "확인 안 함(국세청 키 없음)", active: false, taxType: "", closedOn: "" };
  },
};
