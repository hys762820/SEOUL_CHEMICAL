// 베트남 정부 포털 법령 초안 의견수렴 어댑터 고르기(2026-12-10, 11단계). 기본은 실제 구현, 시험은 샘플 구현에 받아 둔 화면을 넘긴다.

export { createDraftReal, DraftStopError } from "./real";
export { createDraftSample } from "./sample";
export type { DraftAdapter, DraftAttachment, DraftDetail, DraftListItem, DraftListPage } from "./types";
