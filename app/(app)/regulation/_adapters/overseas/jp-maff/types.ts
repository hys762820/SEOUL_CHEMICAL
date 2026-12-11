// 일본 농림수산성 비료 고시·통지 목록 어댑터 인터페이스(2026-12-10, 90단계).

import type { FertRow } from "./parse";

export type { FertRow, FertSection } from "./parse";

export interface MaffAdapter {
  readonly mode: "sample" | "real";
  /** 비료 고시·통지 목록 화면 1번 */
  fertList(): Promise<FertRow[]>;
  readonly calls: number;
}
