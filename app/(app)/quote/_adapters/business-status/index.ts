// 국세청 사업자 상태조회 고르기: 키(QUOTE_NTS_KEY)가 있으면 실제, 없으면 샘플. 서버에서만 부른다.
// 키는 공공데이터포털 '국세청_사업자등록정보 진위확인 및 상태조회 서비스' 활용신청으로 받은 일반 인증키(Decoding)다.
// 공공데이터포털 인증키는 계정마다 하나라, 관세환율(HOME_UNIPASS_FXRT_KEY)과 같은 값을 넣어도 된다(이 서비스 활용신청은 따로 해야 함).

import { createNtsBusinessStatus } from "./real";
import { sampleBusinessStatus } from "./sample";
import type { BusinessStatusCheck } from "./types";

export function getBusinessStatus(): BusinessStatusCheck {
  const key = process.env.QUOTE_NTS_KEY?.trim();
  return key ? createNtsBusinessStatus(key) : sampleBusinessStatus;
}

export type { BusinessStatus } from "./types";
