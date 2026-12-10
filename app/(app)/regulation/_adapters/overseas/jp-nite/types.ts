// 일본 NITE-CHRIP 업데이트 이력 어댑터 인터페이스(2026-12-10, 92단계).

import type { NiteRound, NiteSheet } from "./parse";

export type { NiteRound, NiteSheet } from "./parse";

export interface NiteAdapter {
  readonly mode: "sample" | "real";
  /** 업데이트 이력 화면 1번 */
  history(): Promise<NiteRound[]>;
  /** 별지 엑셀 1번(새 회차·이력 실행에서만). 시트들 */
  sub(url: string): Promise<NiteSheet[]>;
  readonly calls: number;
}
