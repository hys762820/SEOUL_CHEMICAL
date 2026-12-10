// EU 식품첨가물 DB 어댑터 인터페이스(2026-12-10, 98단계).

import type { EufaItem } from "./parse";

export type { EufaCondition, EufaItem } from "./parse";

export interface EufaAdapter {
  readonly mode: "sample" | "real";
  /** 전체 목록 1번(12.6MB, 약 30초, 상한 120초). 실패는 던진다(다음 날 다시) */
  list(): Promise<EufaItem[]>;
  /** 식품 분류 이름 목록 1번(받는 날만, 목록 다음에). 분류 id → "번호 영어 이름". 실패는 던진다(이름만 못 보일 뿐 감시는 계속) */
  categories(): Promise<Record<string, string>>;
  readonly calls: number;
}
