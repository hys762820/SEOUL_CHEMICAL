// 베트남 국가 법률 데이터베이스(vbpl.vn) 어댑터 고르기(2026-12-10, 12단계). 기본은 실제 구현, 시험은 샘플 구현에 받아 둔 화면을 넘긴다.

export { createVbplReal, VbplStopError } from "./real";
export { createVbplSample } from "./sample";
export type { SitemapEntry, VbplAdapter, VbplDoc } from "./types";
