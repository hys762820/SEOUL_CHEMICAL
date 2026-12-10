// 영국 HSE 화학물질 목록 화면 어댑터 인터페이스(2026-12-10, 99단계).

import type { HseListKey, HsePage } from "./parse";

export type { HseList, HseListKey, HsePage } from "./parse";

export interface HseAdapter {
  readonly mode: "sample" | "real";
  /** 목록 화면 1번(HTML 만). 막히면 HseStopError 를 던지고 그날은 더 부르지 않는다 */
  page(key: HseListKey): Promise<HsePage>;
  readonly calls: number;
}
