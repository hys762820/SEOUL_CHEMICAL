// 전자관보 "관보 목록 정보" 어댑터 고르기(2026-12-05, 37단계).
// REGULATION_DATA_GO_KR_KEY 가 있으면 실제 API, 없거나 시험이면 샘플 구현(요청하지 않음).

import { createGazetteReal } from "./real";
import { createGazetteSample } from "./sample";
import type { GazetteAdapter } from "./types";

export type { GazetteAdapter, GazetteItem, GazetteQuery } from "./types";

export function getGazetteAdapter(useSample = false): GazetteAdapter {
  const key = process.env.REGULATION_DATA_GO_KR_KEY?.trim();
  return useSample || !key ? createGazetteSample() : createGazetteReal(key);
}
