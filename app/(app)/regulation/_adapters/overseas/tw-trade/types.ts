// 대만 국제무역서 공고 어댑터 인터페이스(2026-12-10, 93단계). 어떤 방법도 公示送達 줄을 돌려주지 않는다(parse.ts 에서 버림).

import type { TwDetail, TwNotice } from "./parse";

export type { TwAttachment, TwDetail, TwNotice } from "./parse";

export interface TwTradeAdapter {
  readonly mode: "sample" | "real";
  /** 공고 RSS 1번(약 20줄 ≈ 3~4주) */
  rss(): Promise<TwNotice[]>;
  /** 목록 데이터 한 쪽(10줄). from·to = YYYY-MM-DD, page = 0부터. 올해 이력(--baseline)만 쓴다 */
  list(from: string, to: string, page: number): Promise<{ count: number; rows: TwNotice[] }>;
  /** 상세 화면 1번. 못 읽으면 null */
  detail(url: string): Promise<TwDetail | null>;
  /**
   * 첨부 PDF 1번 → CCC 번호만(PDF 글자는 돌려주지도 저장하지도 않음). 번호가 없으면 [].
   * 받기·읽기 실패(시간 초과·HTTP 오류·PDF 아님·글자 추출 오류)는 던진다 — "번호 없음"과 섞지 않는다(그 공고는 다음 날 다시).
   */
  tableCodes(url: string): Promise<string[]>;
  readonly calls: number;
}
