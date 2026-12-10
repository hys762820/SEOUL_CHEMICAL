// EU 식품첨가물 DB 어댑터 고르기(2026-12-10, 98단계).

export { createEufaReal, EufaStopError } from "./real";
export { createEufaSample } from "./sample";
export type { EufaAdapter, EufaCondition, EufaItem } from "./types";
