// 인증키가 없을 때 쓰는 샘플(가짜 값). 화면에 '샘플'이라고 표시한다.

import { FX_CURRENCIES, type CustomsFxAdapter, type FxResult, type FxWeek } from "./types";

const SAMPLE: Record<string, [number, number]> = {
  USD: [1400, 1395],
  CNY: [195, 196],
  INR: [16.5, 16.6],
  VND: [0.055, 0.055],
};

/** 그 날짜가 든 주의 일요일(YYYY-MM-DD) */
function sundayOf(day: string): string {
  const t = Date.parse(`${day}T00:00:00Z`);
  return new Date(t - new Date(t).getUTCDay() * 86_400_000).toISOString().slice(0, 10);
}

export const sampleCustomsFx: CustomsFxAdapter = {
  async getRates(today): Promise<FxResult> {
    return {
      appliedFrom: today,
      isSample: true,
      rates: FX_CURRENCIES.map((c) => ({ code: c.code, country: c.country, rate: SAMPLE[c.code][0], prevRate: SAMPLE[c.code][1] })),
    };
  },
  async getHistory(today, weeks): Promise<FxWeek[]> {
    // 이번 주 = 샘플 값, 지난주 = 샘플 지난주 값, 그 전은 작게 오르내리는 가짜 값(늘 같은 모양)
    const start = Date.parse(`${sundayOf(today)}T00:00:00Z`);
    return Array.from({ length: weeks }, (_, k) => {
      const i = weeks - 1 - k; // 몇 주 전
      const rates: FxWeek["rates"] = {};
      for (const c of FX_CURRENCIES) {
        const [now, prev] = SAMPLE[c.code];
        rates[c.code] = i === 0 ? now : i === 1 ? prev : prev * (1 + 0.012 * Math.sin(i * 1.3) - 0.004 * (i - 1) / weeks);
      }
      return { appliedFrom: new Date(start - i * 7 * 86_400_000).toISOString().slice(0, 10), rates };
    });
  },
};
