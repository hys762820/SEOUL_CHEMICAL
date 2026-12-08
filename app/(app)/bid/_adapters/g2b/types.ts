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
  /** 구매 대상 품목 전체 */
  items: Array<{ no: string; name: string }>;
  quantity: number | null;
  unit: string | null;
  /** 첫 품목의 추정단가(부가세 포함) */
  unitPrice: number | null;
  detailUrl: string | null;
  files: G2bFile[];
  /** 낙찰하한율(%). 공고에 없으면 null */
  awardFloorRate: number | null;
  /** 입찰참가자격 등록 마감 일시. 이때까지 등록돼 있어야 참가할 수 있다. */
  qualifyDeadline: string | null;
  /** 납품 일수 */
  deliveryDays: number | null;
  /** 인도 조건(현장도착도, 납품장소 하차도 등) */
  deliveryCondition: string | null;
  /** 공동수급 방식(공동수급불허, 공동이행 등) */
  jointMethod: string | null;
};

/** 면허 제한 한 줄. 같은 group 의 면허는 모두 갖춰야 하고, group 이 다르면 그중 하나만 갖추면 된다. */
export type G2bLicense = {
  group: string;
  name: string;
  /** 이 면허 대신 인정되는 면허 */
  alternatives: string[];
};

/** 공고의 참가 제한. 빈 배열은 제한이 없다는 뜻이다. */
export type G2bLimits = { regions: string[]; licenses: G2bLicense[] };

/** 개찰 전에 공개되는 기초금액. 입찰 분류마다 한 줄. */
export type G2bBasis = {
  bidClassNo: string;
  amount: number;
  openedAt: string | null;
  /** 예비가격을 만드는 범위(%). 보통 -3, +3 */
  rangeLow: number | null;
  rangeHigh: number | null;
};

export type G2bRank = {
  rank: number | null;
  bidderName: string | null;
  /** 사업자등록번호(10자리). 같은 업체를 묶는 기준 */
  bidderBizNo?: string | null;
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
  winnerBizNo?: string | null;
  winnerAmount: number | null;
  winnerRate: number | null;
  bidderCount: number | null;
  openedAt: string | null;
  /** YYYY-MM-DD */
  finalAwardDate: string | null;
  ranks: G2bRank[];
};

/** 낙찰 1건(목록에서 받는 것). 전체 순위는 없다. */
export type G2bAward = {
  noticeNo: string;
  noticeOrd: string;
  bidClassNo: string;
  rebidNo: string;
  /** 최종 낙찰자 */
  winnerName: string | null;
  winnerBizNo?: string | null;
  winnerAmount: number | null;
  winnerRate: number | null;
  bidderCount: number | null;
  openedAt: string | null;
  /** YYYY-MM-DD */
  finalAwardDate: string | null;
};

/** 계약 1건. contractNo 의 끝 두 자리가 변경 차수다(00 이 처음 계약). 공고번호로 찾은 계약은 untyContractNo 와 업체가 비어 있다. */
export type G2bContract = {
  contractNo: string;
  untyContractNo: string | null;
  /** 연결된 입찰 공고번호. 수의계약은 없다. */
  noticeNo: string | null;
  name: string;
  /** YYYY-MM-DD */
  contractDate: string | null;
  /** 계약금액(부가세 포함) */
  amount: number | null;
  method: string | null;
  instName: string | null;
  /** 계약 업체. share 는 지분율(%) */
  suppliers: Array<{ name: string; share: number | null }>;
  detailUrl: string | null;
};

/** 공고의 구매 대상 품목 한 줄 */
export type G2bNoticeItem = {
  /** 입찰 분류 번호. 품목을 나눠 입찰하는 공고는 품목마다 다르다. */
  bidClassNo: string;
  seq: number;
  itemNo: string | null;
  itemName: string | null;
  spec: string | null;
  quantity: number | null;
  unit: string | null;
  /** 추정단가(부가세 포함). 공고에 없으면 null */
  unitPrice: number | null;
  deliveryPlace: string | null;
};

/** 조달청 물품 목록의 세부품명 하나 */
export type G2bCatalogItem = {
  /** 세부품명번호 10자리 */
  no: string;
  /** 세부품명. 조달청이 정한 정식 이름 */
  name: string;
  /** 세부품명 해설. 이름이 같은 품목을 가려내는 데 쓴다 */
  description: string | null;
  /** 조달청이 지금 쓰는 번호인지 */
  inUse: boolean;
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
  /** 이 연결로 지금까지 API를 부른 횟수. 하루 한도를 세는 데 쓴다. sample이면 0. */
  callCount(): number;
  /** 물품 입찰 공고 목록 */
  listNotices(query: NoticeQuery): Promise<G2bNotice[]>;
  /** 공고 1건의 구매 대상 품목(API 1회). 품목이 여러 개인 공고의 품목별 수량과 단가를 읽는다. */
  getNoticeItems(noticeNo: string, noticeOrd: string): Promise<G2bNoticeItem[]>;
  /** 공고 1건의 참가 가능 지역과 면허 제한(API 2회) */
  getNoticeLimits(noticeNo: string, noticeOrd: string): Promise<G2bLimits>;
  /** 공고 1건의 기초금액(API 1회). 아직 공개 전이면 빈 배열. */
  getBasisAmounts(noticeNo: string, noticeOrd: string): Promise<G2bBasis[]>;
  /** 공고 1건의 개찰 결과. 아직 개찰 전이면 빈 배열. */
  getOpenings(noticeNo: string, noticeOrd: string): Promise<G2bOpening[]>;
  /** 공고 1건의 최종 낙찰자(API 1회). 아직 확정 전이면 빈 배열. */
  getWinners(noticeNo: string): Promise<G2bAward[]>;
  /** 낙찰 목록(최종 낙찰자). 기간은 7일까지. */
  listAwards(query: NoticeQuery): Promise<G2bAward[]>;
  /** 계약 목록. 세부품명번호로는 걸러지지 않아 계약명(keyword)으로만 찾는다. 기간은 7일까지. */
  listContracts(query: { from: Date; to: Date; keyword: string }): Promise<G2bContract[]>;
  /** 공고 1건의 계약(API 1회). 변경 계약까지 모두 온다. 계약 업체 이름은 주지 않는다. 계약 전이면 빈 배열. */
  listNoticeContracts(noticeNo: string): Promise<G2bContract[]>;
  /** 세부품명번호 하나를 조달청 물품 목록에서 찾는다(API 1회). 없는 번호면 null. */
  findCatalogItem(no: string): Promise<G2bCatalogItem | null>;
  /** 세부품명에 keyword 가 들어간 것을 조달청 물품 목록에서 찾는다(API 1회). limit 건까지. total 은 찾은 전체 수. */
  searchCatalogItems(keyword: string, limit: number): Promise<{ items: G2bCatalogItem[]; total: number }>;
}
