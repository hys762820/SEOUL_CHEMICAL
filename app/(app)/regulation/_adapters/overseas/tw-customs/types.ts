// 대만 關務署 어댑터 인터페이스(2026-12-10, 94단계). 어떤 방법도 개인·회사 처분 줄을 돌려주지 않는다(parse.ts 에서 버림).

import type { TwcCase, TwcCurrent, TwcIndexRow, TwcListRow } from "./parse";

export type { TwcCase, TwcCurrent, TwcEvent, TwcIndexRow, TwcListRow, TwcTable } from "./parse";

/** oldestDate = 처분 줄을 버리기 전 그 쪽 모든 줄의 가장 이른 發布日期(쪽 넘김 판단용, 날짜만) */
export type TwcList = { rows: TwcListRow[]; pages: number; total: number; oldestDate: string | null };

export interface TwCustomsAdapter {
  readonly mode: "sample" | "real";
  /** 반덤핑·상계관세 목차(/multiplehtml/717) 1번 */
  adIndex(): Promise<TwcIndexRow[]>;
  /** 현행 부과 표(/singlehtml/717?cntId=…) 1번 */
  current(url: string): Promise<TwcCurrent[]>;
  /** 조사 중·근년 사건 표 1번 */
  cases(url: string): Promise<TwcCase[]>;
  /** 업무 공고 한 쪽(10줄). 1쪽은 GET, 2쪽부터는 form POST */
  notices(page: number): Promise<TwcList>;
  /** 업무 공고 제목 검색(기간 YYYY-MM-DD) 한 쪽 — 올해 이력(--baseline)만 */
  searchNotices(word: string, from: string, to: string, page: number): Promise<TwcList>;
  /** 법규 예고 의견 종합 회신 목록(/multiplehtml/2827) 1쪽 */
  drafts(): Promise<TwcList>;
  readonly calls: number;
}
