// 식약처 게시판(공지·공고·국외법령) 어댑터의 인터페이스(2026-12-09, 77단계). 키 없음.
// 매일: RSS 3개(최근 글만, 공지·공고 약 29건 = 두 달쯤). 올해 이력: 공고 게시판 목록 화면(한 쪽 10건, 기간 검색).

export type MfdsBoard = "ntc0003" | "ntc0004" | "food0001";

/** 게시판 한 글. 본문은 저장하지 않는다(summary 는 RSS content:encoded 글자, 맞추기에만 쓴다). 날짜 YYYY-MM-DD(서울) */
export type MfdsPost = {
  board: MfdsBoard;
  seq: string; // 글 번호(view.do?seq=)
  title: string;
  postedOn: string;
  url: string; // 원문(사람이 보는 상세 화면)
  summary: string | null; // RSS 요약(목록 화면에서 읽은 글은 null)
};

export type MfdsListQuery = { from: string; to: string; page: number };

export interface MfdsBoardAdapter {
  readonly source: "sample" | "real";
  /** RSS 한 번 */
  rss(board: MfdsBoard): Promise<MfdsPost[]>;
  /** 게시판 목록 화면 한 쪽(기간 검색). 공지 위에 고정된 글은 뺀다 */
  list(board: MfdsBoard, q: MfdsListQuery): Promise<MfdsPost[]>;
  readonly calls: () => number;
}

/** 403·412·429·503 이나 사람 확인 화면: 식약처 요청을 모두 멈춘다(우회하지 않음) */
export class MfdsStopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MfdsStopError";
  }
}
