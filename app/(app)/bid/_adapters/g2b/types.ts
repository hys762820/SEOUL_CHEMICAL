/** 나라장터(조달청 공공데이터 API)에서 받아 오는 자료의 모양. 화면과 로직은 이 형식만 안다. */

export type G2bFile = { name: string; url: string | null };

/** 입찰 공고 1건(차수별). 시각은 ISO 문자열이다. */
export type G2bNotice = {
  noticeNo: string;
  noticeOrd: string;
  name: string;
  /** 등록공고 / 변경공고 / 취소공고 / 재공고 */
  kind: string | null;
  changeReason: string | null;
  noticeInstName: string | null;
  demandInstName: string | null;
  bidMethod: string | null;
  contractMethod: string | null;
  awardMethod: string | null;
  noticeAt: string | null;
  bidBeginAt: string | null;
  bidCloseAt: string | null;
  openAt: string | null;
  /** 배정예산(부가세 포함) */
  budgetAmount: number | null;
  /** 추정가격(부가세 제외) */
  estimatedPrice: number | null;
  vatAmount: number | null;
  /** 첫 품목의 세부품명번호와 이름 */
  itemNo: string | null;
  itemName: string | null;
  /** 구매 대상 품목 수 */
  itemCount: number;
  quantity: number | null;
  unit: string | null;
  /** 첫 품목의 추정단가(부가세 포함) */
  unitPrice: number | null;
  detailUrl: string | null;
  files: G2bFile[];
};

export type G2bRank = {
  rank: number | null;
  bidderName: string | null;
  bidAmount: number | null;
  /** 투찰률(%). 예정가격 대비 */
  bidRate: number | null;
  /** 정상 / 낙찰하한선 미달 / 예가초과 등 */
  remark: string | null;
};

/** 개찰 결과 1건(입찰분류·재입찰별) */
export type G2bOpening = {
  noticeNo: string;
  noticeOrd: string;
  bidClassNo: string;
  rebidNo: string;
  basisAmount: number | null;
  plannedPrice: number | null;
  winnerName: string | null;
  winnerAmount: number | null;
  winnerRate: number | null;
  bidderCount: number | null;
  openedAt: string | null;
  /** YYYY-MM-DD */
  finalAwardDate: string | null;
  ranks: G2bRank[];
};

export type NoticeQuery = {
  /** 공고 일시 범위. 나라장터 API는 한 번에 7일까지만 받는다. */
  from: Date;
  to: Date;
  /** 세부품명번호 10자리. 있으면 이것으로 찾는다. */
  itemNo?: string;
  /** 공고명에 들어 있는 말. 세부품명번호가 없을 때 쓴다. */
  keyword?: string;
};

export interface G2bClient {
  /** sample이면 지어낸 자료를 돌려준다. */
  readonly mode: "sample" | "real";
  /** 물품 입찰 공고 목록 */
  listNotices(query: NoticeQuery): Promise<G2bNotice[]>;
  /** 공고 1건의 개찰 결과. 아직 개찰 전이면 빈 배열. */
  getOpenings(noticeNo: string, noticeOrd: string): Promise<G2bOpening[]>;
}
