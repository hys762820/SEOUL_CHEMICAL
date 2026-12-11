// 일본 세관(customs.go.jp) 어댑터 인터페이스(2026-12-10, 88단계): 새 소식·특수관세 표·사전교시 회답.

import type { CustomsNews, DutyEntry, RulingDetail, RulingRow } from "./parse";

export type { CustomsLink, CustomsNews, DutyEntry, RulingDetail, RulingRow } from "./parse";

export interface CustomsAdapter {
  readonly mode: "sample" | "real";
  /** 새 소식 화면 1번 */
  news(today: string): Promise<CustomsNews[]>;
  /** 특수관세 부과 중 1번 + 조사 중 1번 */
  duties(): Promise<DutyEntry[]>;
  /** 사전교시 회답: 처리일 since 이후 전부(검색 화면 1번 + 100건마다 1번, 상한 maxPages) */
  rulings(since: string, maxPages: number): Promise<{ total: number; rows: RulingRow[]; pages: number }>;
  /** 회답 상세 1번(우리 품목에 걸린 회답만). 못 읽으면 null */
  rulingDetail(url: string): Promise<RulingDetail | null>;
  readonly calls: number;
}
