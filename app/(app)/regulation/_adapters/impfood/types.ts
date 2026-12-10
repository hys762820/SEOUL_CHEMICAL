// 식약처 수입식품정보마루 목록 3개 어댑터의 인터페이스(2026-12-09, 78단계). 키 없음, 공식 API 없음(목록 화면을 읽는다).

/** order = 통관단계 검사지시, ban = 수입금지제품, fail = 수입식품 부적합(식품첨가물만) */
export type ImpfoodBoard = "order" | "ban" | "fail";

/** 목록 한 줄. 날짜 YYYY-MM-DD. 본문은 담지 않는다 */
export type ImpfoodPost = {
  board: ImpfoodBoard;
  id: string; // 검사지시·수입금지 cntntsSn, 부적합은 목록 줄 번호(id="2026…")
  title: string; // 부적합은 제품명(한글)
  postedOn: string; // 등록일, 부적합은 부적합일자
  url: string; // 사람이 여는 원문(부적합은 상세가 없어 그 제품명으로 거른 목록)
  country: string | null; // 제조국(검사지시·수입금지는 제목 "○○산" 또는 상세)
  company: string | null; // 해외 제조(수출)회사
  itemName: string | null; // 부적합 품목명
  violation: string | null; // 부적합 위반내역 한 줄
};

/** 검사지시·수입금지 상세에서 읽는 것: 대상 줄(품목·대상제품·대상품목·검사대상), 회사, 국가 */
export type ImpfoodDetail = { targets: string[]; company: string | null; country: string | null };

export type ImpfoodListQuery = { page: number; limit: number; titleWord?: string };

export interface ImpfoodAdapter {
  readonly source: "sample" | "real";
  list(board: ImpfoodBoard, q: ImpfoodListQuery): Promise<{ total: number; posts: ImpfoodPost[] }>;
  detail(board: "order" | "ban", id: string): Promise<ImpfoodDetail>;
  readonly calls: () => number;
}

/** 403·412·429·503 이나 사람 확인 화면: 요청을 모두 멈춘다(우회하지 않음) */
export class ImpfoodStopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImpfoodStopError";
  }
}
