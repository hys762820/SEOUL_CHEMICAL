// 인증키가 없을 때 쓰는 샘플(가짜 값). 화면에 '샘플'이라고 표시한다.

import { FX_CURRENCIES, type CustomsFxAdapter, type FxResult } from "./types";

const SAMPLE: Record<string, [number, number]> = {
  USD: [1400, 1395],
  CNY: [195, 196],
  INR: [16.5, 16.6],
  VND: [0.055, 0.055],
};

export const sampleCustomsFx: CustomsFxAdapter = {
  async getRates(today): Promise<FxResult> {
    return {
      appliedFrom: today,
      isSample: true,
      rates: FX_CURRENCIES.map((c) => ({ code: c.code, country: c.country, rate: SAMPLE[c.code][0], prevRate: SAMPLE[c.code][1] })),
    };
  },
};
