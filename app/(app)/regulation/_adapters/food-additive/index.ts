// F. 식품첨가물공전(식품안전나라 I0950) 어댑터 고르기(60단계). REGULATION_FOODSAFETY_KEY 가 있으면 실제 API, 없으면 샘플.
import { createRealAdapter } from "./real";
import { createSampleAdapter } from "./sample";
import type { FoodAdditiveAdapter } from "./types";

export type { FoodAdditiveAdapter, FoodSpecFetch, FoodSpecRow } from "./types";

export function getFoodAdditiveAdapter(): FoodAdditiveAdapter {
  const key = process.env.REGULATION_FOODSAFETY_KEY?.trim();
  return key ? createRealAdapter(key) : createSampleAdapter();
}
