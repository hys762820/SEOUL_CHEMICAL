// 관세청 관세환율 연결 고르기: 인증키(HOME_UNIPASS_FXRT_KEY)가 있으면 실제, 없으면 샘플.
// 키는 공공데이터포털 '관세청_관세환율정보(GW)'(data.go.kr/data/15101230) 활용신청으로 받은 일반 인증키(Decoding)다.

import { realCustomsFx } from "./real";
import { sampleCustomsFx } from "./sample";
import type { CustomsFxAdapter } from "./types";

export function customsFx(): CustomsFxAdapter {
  const key = process.env.HOME_UNIPASS_FXRT_KEY?.trim();
  return key ? realCustomsFx(key) : sampleCustomsFx;
}

export { FX_CURRENCIES, type FxCode, type FxRate, type FxResult, type FxWeek } from "./types";
