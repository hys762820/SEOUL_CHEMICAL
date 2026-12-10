// 대만 化學物質管理署·環境部 法規 어댑터 인터페이스(2026-12-10, 96단계).

import type { ChaNotice, FoodRiskRow } from "./parse";

export type { ChaNotice, FoodRiskRow } from "./parse";

export interface TwChaAdapter {
  readonly mode: "sample" | "real";
  /** oaout 실질 법규·행정규칙 목록(LawType=08) 1쪽(최근 6개월) */
  rules(): Promise<ChaNotice[]>;
  /** oaout 초안 예고 목록(LawType=12) 쪽(1부터) */
  drafts(page: number): Promise<ChaNotice[]>;
  /** cha 소식 목록: toxic = lp-91(독성), concern = lp-492(관심) */
  news(kind: "toxic" | "concern"): Promise<(ChaNotice & { listDate: string | null })[]>;
  /** cha 상세(cp- 화면만) → 실제 발표일. 다른 사이트 주소는 부르지 않고 null */
  detail(url: string): Promise<{ publishedOn: string | null; attachments: string[] } | null>;
  /** 57종 식품안전 우려 화학물질 목록(lp-338) */
  foodRisk(): Promise<FoodRiskRow[]>;
  /** 올해 이력(--baseline)만: oaout 법규 검색(毒性及關注化學物質管理, from~to). 화면 GET → 양식 POST → 결과 GET */
  lawSearch(from: string, to: string): Promise<ChaNotice[]>;
  readonly calls: number;
}
