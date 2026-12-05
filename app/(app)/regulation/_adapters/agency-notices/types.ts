// 기관 누리집 행정예고(식약처·농진청·관세청) 어댑터의 인터페이스(2026-12-04, 31단계).
// 세 기관은 국민참여입법센터에 행정예고를 올리지 않아(27단계 확인) 각 누리집 게시판 목록을 읽는다. 키 없음.

export type AgencyCode = "식약처" | "농진청" | "관세청";

/** 게시판 한 줄(원문 그대로). 담당자 이름(작성자 칸)은 읽지 않는다. 날짜 YYYY-MM-DD */
export type AgencyNotice = {
  agency: AgencyCode;
  seq: string; // 게시판 글 번호(식약처 seq, 농진청 dataNo, 관세청 nttSn)
  title: string;
  department: string | null; // 담당 부서(관세청 목록에는 없음)
  postedOn: string | null; // 게시일(식약처는 상세에서)
  endsOn: string | null; // 의견 제출 마감(관세청은 제목의 "제출기한", 식약처는 상세 본문 "…까지", 농진청은 null)
  url: string; // 원문(사람이 보는 상세 화면)
};

export type AgencyListQuery = { titleWord?: string; from?: string; to?: string; page?: number; size?: number };

export interface AgencyNoticesAdapter {
  readonly source: "sample" | "real";
  /** 그 기관 게시판 목록 한 쪽(기본 첫 쪽). 식약처 줄은 postedOn·endsOn 이 비어 있다(상세에서) */
  list(agency: AgencyCode, q?: AgencyListQuery): Promise<AgencyNotice[]>;
  /** 식약처 상세 1번: 등록일·의견 제출 마감·담당 부서 */
  mfdsDetail(seq: string): Promise<Pick<AgencyNotice, "postedOn" | "endsOn" | "department">>;
  readonly calls: () => number;
}

/** 403·429·503 이나 사람 확인 화면: 그 기관만 멈춘다(우회하지 않음) */
export class AgencyStopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgencyStopError";
  }
}
