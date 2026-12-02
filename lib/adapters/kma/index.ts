import { kmaConfigured, kmaForecast } from "./real";
import { sampleForecast } from "./sample";
import type { ForecastAdapter } from "./types";

export type { FetchRequest, ForecastAdapter, ForecastDay, Grid, MidPart, VilagePart, WrnPart } from "./types";
export { gridKey } from "./types";

/**
 * 예보 어댑터를 고른다. 단기예보 인증키(KMA_VILAGE_FCST_KEY·URL)가 있으면 실제 구현, 없으면 샘플.
 * sample=true 이면 키가 있어도 샘플(화면의 '샘플로 보기').
 */
export function getForecastAdapter(opts: { sample?: boolean } = {}): ForecastAdapter {
  if (opts.sample || !kmaConfigured()) return sampleForecast;
  return kmaForecast;
}
export { kmaConfigured };
