// 일본 消費者庁 식품첨가물 어댑터 인터페이스(2026-12-10, 97단계).

import type { CaaKokuji, CaaNotice } from "./parse";

export type { CaaKokuji, CaaNotice } from "./parse";

export interface JpCaaAdapter {
  readonly mode: "sample" | "real";
  /** 식품첨가물 첫 화면 1번 → 통지 줄 */
  notices(): Promise<CaaNotice[]>;
  /** 「第2 添加物」 고시문 화면 1번 → 고시 줄 */
  kokuji(): Promise<CaaKokuji[]>;
  /** 신구대조표 PDF 1번 → 글자(PDF 는 저장하지 않음). 받기·읽기 실패는 던진다(다음 날 다시) */
  tableText(url: string): Promise<string>;
  readonly calls: number;
}
