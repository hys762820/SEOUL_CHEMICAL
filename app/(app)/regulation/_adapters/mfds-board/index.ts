// 식약처 게시판(공지·공고·국외법령) 어댑터 고르기. 키가 필요 없는 공개 화면이라 기본은 실제 구현, 시험이면 샘플.

import { createRealMfdsBoardAdapter } from "./real";
import { createSampleMfdsBoardAdapter } from "./sample";
import type { MfdsBoardAdapter } from "./types";

export type { MfdsBoard, MfdsBoardAdapter, MfdsListQuery, MfdsPost } from "./types";
export { MfdsStopError } from "./types";

export function getMfdsBoardAdapter(useSample = false): MfdsBoardAdapter {
  return useSample ? createSampleMfdsBoardAdapter() : createRealMfdsBoardAdapter();
}
