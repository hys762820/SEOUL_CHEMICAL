// 일본 세관(customs.go.jp) 어댑터 고르기(2026-12-10, 88단계). 기본은 실제 구현, 시험은 샘플 구현에 받아 둔 화면을 넘긴다.

export { createCustomsReal, CustomsStopError } from "./real";
export { createCustomsSample } from "./sample";
export type { CustomsAdapter, CustomsLink, CustomsNews, DutyEntry, RulingDetail, RulingRow } from "./types";
