import type { G2bAward, G2bBasis, G2bCatalogItem, G2bClient, G2bContract, G2bLimits, G2bNotice, G2bNoticeItem, G2bOpening, NoticeQuery } from "./types";

/**
 * 인증키가 없을 때 쓰는 샘플 구현. 기관명, 업체명, 금액은 모두 지어낸 값이다.
 * 샘플 공고는 여기에만 있다. 수집(예약 실행)을 돌리면 source = 'sample' 로 저장된다.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type Seed = {
  no: string;
  ord?: string;
  name: string;
  kind: string;
  reason?: string;
  inst: string;
  contract: string;
  award: string;
  /** 지금을 0으로 본 날짜 차이 */
  noticeDay: number;
  closeDay: number;
  budget: number;
  itemNo: string;
  itemName: string;
  qty: number;
  unit: string;
  unitPrice: number;
};

const SEEDS: Seed[] = [
  { no: "SAMPLE-0001", name: "[샘플] 동절기 제설제(염화칼슘) 구입", kind: "등록공고", inst: "A-1시", contract: "제한경쟁", award: "적격심사", noticeDay: -2, closeDay: 5, budget: 264_000_000, itemNo: "1235239101", itemName: "염화칼슘", qty: 1200, unit: "톤", unitPrice: 220_000 },
  { no: "SAMPLE-0002", name: "[샘플] 도로 제설용 소금 구입", kind: "등록공고", inst: "A-2군", contract: "일반경쟁", award: "적격심사", noticeDay: -4, closeDay: 2, budget: 65_000_000, itemNo: "1110159801", itemName: "비식용소금", qty: 500, unit: "톤", unitPrice: 130_000 },
  { no: "SAMPLE-0002", ord: "001", name: "[샘플] 도로 제설용 소금 구입", kind: "변경공고", reason: "입찰 마감 일시 변경", inst: "A-2군", contract: "일반경쟁", award: "적격심사", noticeDay: -1, closeDay: 3, budget: 65_000_000, itemNo: "1110159801", itemName: "비식용소금", qty: 500, unit: "톤", unitPrice: 130_000 },
  { no: "SAMPLE-0003", name: "[샘플] 정수장 수산화나트륨 구입", kind: "등록공고", inst: "A-3시 상수도사업소", contract: "제한경쟁", award: "적격심사", noticeDay: -3, closeDay: 1, budget: 59_400_000, itemNo: "1235230502", itemName: "가성소다", qty: 180_000, unit: "kg", unitPrice: 330 },
  { no: "SAMPLE-0004", name: "[샘플] 제설제(염화칼슘) 2차 구입", kind: "취소공고", reason: "수요 물량 변경", inst: "A-4구", contract: "제한경쟁", award: "적격심사", noticeDay: -5, closeDay: -1, budget: 110_000_000, itemNo: "1235239101", itemName: "염화칼슘", qty: 500, unit: "톤", unitPrice: 220_000 },
  { no: "SAMPLE-0005", name: "[샘플] 겨울철 제설자재 구입(수량은 공고서 참조)", kind: "등록공고", inst: "A-5시", contract: "수의계약", award: "최저가", noticeDay: -1, closeDay: 4, budget: 88_000_000, itemNo: "1235239101", itemName: "염화칼슘", qty: 1, unit: "식", unitPrice: 88_000_000 },
  { no: "SAMPLE-0006", name: "[샘플] 설해 대비 염화칼슘 구입", kind: "등록공고", inst: "A-6시", contract: "제한경쟁", award: "적격심사", noticeDay: -14, closeDay: -7, budget: 184_000_000, itemNo: "1235239101", itemName: "염화칼슘", qty: 800, unit: "톤", unitPrice: 230_000 },
];

function toNotice(seed: Seed, now: number): G2bNotice {
  const at = (days: number, hours = 0) => new Date(now + days * DAY + hours * HOUR).toISOString();
  const estimated = Math.round(seed.budget / 1.1);
  return {
    noticeNo: seed.no,
    noticeOrd: seed.ord ?? "000",
    name: seed.name,
    kind: seed.kind,
    changeReason: seed.reason ?? null,
    noticeInstName: seed.inst,
    demandInstName: seed.inst,
    bidMethod: "전자입찰",
    contractMethod: seed.contract,
    awardMethod: seed.award,
    noticeAt: at(seed.noticeDay),
    bidBeginAt: at(seed.noticeDay + 1),
    bidCloseAt: at(seed.closeDay),
    openAt: at(seed.closeDay, 1),
    budgetAmount: seed.budget,
    estimatedPrice: estimated,
    vatAmount: seed.budget - estimated,
    itemNo: seed.itemNo,
    itemName: seed.itemName,
    itemCount: 1,
    items: [{ no: seed.itemNo, name: seed.itemName }],
    quantity: seed.qty,
    unit: seed.unit,
    unitPrice: seed.unitPrice,
    detailUrl: null,
    files: seed.no === "SAMPLE-0001" ? [{ name: "샘플 공고서.pdf", url: null }] : [],
    awardFloorRate: seed.award === "적격심사" ? 84.245 : 88,
    qualifyDeadline: at(seed.closeDay - 1),
    deliveryDays: 30,
    deliveryCondition: "현장도착도",
    jointMethod: "공동수급불허",
  };
}

const SAMPLE_RANKS: Array<[number | null, string, number, number, string]> = [
  [1, "B-1 상사", 149_400_000, 80.539, "정상"],
  [2, "B-2 산업", 149_650_000, 80.674, "정상"],
  [3, "B-3 화학", 150_100_000, 80.916, "정상"],
  [4, "B-4 물산", 151_000_000, 81.402, "정상"],
  [5, "B-5 상사", 153_300_000, 82.642, "정상"],
  [6, "B-6 유통", 158_000_000, 85.175, "정상"],
  [null, "B-7 산업", 148_900_000, 80.27, "낙찰하한선 미달"],
  [null, "B-8 상사", 147_000_000, 79.245, "낙찰하한선 미달"],
];

/** 샘플 물품 목록. 조달청이 공개한 세부품명번호 몇 개만 담았다. */
const CATALOG: G2bCatalogItem[] = [
  { no: "1235239101", name: "염화칼슘", description: "결빙 방지 등에 쓰는 염화칼슘", inUse: true },
  { no: "1235230502", name: "가성소다", description: "수산화나트륨", inUse: true },
  { no: "1110159801", name: "비식용소금", description: "식용이 아닌 모든 소금", inUse: true },
  { no: "5017155102", name: "소금", description: "식품의 원료나 식용으로 쓰는 소금", inUse: true },
];

export function createSampleG2bClient(): G2bClient {
  return {
    mode: "sample",
    callCount: () => 0,

    async findCatalogItem(no: string): Promise<G2bCatalogItem | null> {
      return CATALOG.find((item) => item.no === no) ?? null;
    },

    async searchCatalogItems(keyword: string, limit: number): Promise<{ items: G2bCatalogItem[]; total: number }> {
      const found = CATALOG.filter((item) => item.name.includes(keyword));
      return { items: found.slice(0, limit), total: found.length };
    },

    async listNotices(query: NoticeQuery): Promise<G2bNotice[]> {
      const now = Date.now();
      return SEEDS.filter((seed) => {
        if (query.itemNo) return seed.itemNo === query.itemNo;
        if (query.keyword) return seed.name.includes(query.keyword);
        return true;
      }).map((seed) => toNotice(seed, now));
    },

    async listAwards(query: NoticeQuery): Promise<G2bAward[]> {
      if (query.itemNo && query.itemNo !== "1235239101") return [];
      const now = Date.now();
      return [
        {
          noticeNo: "SAMPLE-0006",
          noticeOrd: "000",
          bidClassNo: "1",
          rebidNo: "000",
          winnerName: "B-1 상사",
          winnerAmount: 149_400_000,
          winnerRate: 80.539,
          bidderCount: SAMPLE_RANKS.length,
          openedAt: new Date(now - 7 * DAY + HOUR).toISOString(),
          finalAwardDate: new Date(now - 3 * DAY).toISOString().slice(0, 10),
        },
      ];
    },

    async getNoticeItems(noticeNo: string, noticeOrd: string): Promise<G2bNoticeItem[]> {
      return SEEDS.filter((seed) => seed.no === noticeNo && (seed.ord ?? "000") === noticeOrd).map((seed) => ({
        bidClassNo: "1",
        seq: 1,
        itemNo: seed.itemNo,
        itemName: seed.itemName,
        spec: null,
        quantity: seed.qty,
        unit: seed.unit,
        unitPrice: seed.unitPrice,
        deliveryPlace: null,
      }));
    },

    async getWinners(noticeNo: string): Promise<G2bAward[]> {
      return (await this.listAwards({ from: new Date(0), to: new Date() })).filter((award) => award.noticeNo === noticeNo);
    },

    async listContracts(query: { from: Date; to: Date; keyword: string }): Promise<G2bContract[]> {
      if (!"[샘플] 설해 대비 염화칼슘 구입".includes(query.keyword)) return [];
      return [
        {
          contractNo: "SAMPLE-C-000600",
          untyContractNo: "SAMPLE-C-0006",
          noticeNo: "SAMPLE-0006",
          name: "[샘플] 설해 대비 염화칼슘 구입",
          contractDate: new Date(Date.now() - 2 * DAY).toISOString().slice(0, 10),
          amount: 149_400_000,
          method: "제한경쟁",
          instName: "A-6시",
          suppliers: [{ name: "B-1 상사", share: 100 }],
          detailUrl: null,
        },
      ];
    },

    async getNoticeLimits(noticeNo: string): Promise<G2bLimits> {
      const seed = SEEDS.find((row) => row.no === noticeNo);
      const hazardous = seed?.itemName === "가성소다";
      return {
        regions: seed ? [seed.inst.split(" ")[0]] : [],
        licenses: hazardous ? [{ group: "1", name: "[샘플] 유해화학물질 판매업(허가)", alternatives: [] }] : [],
      };
    },

    async getBasisAmounts(noticeNo: string): Promise<G2bBasis[]> {
      const seed = SEEDS.find((row) => row.no === noticeNo);
      return seed ? [{ bidClassNo: "1", amount: seed.budget, openedAt: null, rangeLow: -3, rangeHigh: 3 }] : [];
    },

    async listNoticeContracts(noticeNo: string): Promise<G2bContract[]> {
      const contracts = await this.listContracts({ from: new Date(0), to: new Date(), keyword: "염화칼슘" });
      return contracts.filter((contract) => contract.noticeNo === noticeNo).map((contract) => ({ ...contract, untyContractNo: null, suppliers: [] }));
    },

    async getOpenings(noticeNo: string, noticeOrd: string): Promise<G2bOpening[]> {
      if (noticeNo !== "SAMPLE-0006" || noticeOrd !== "000") return [];
      const now = Date.now();
      return [
        {
          noticeNo,
          noticeOrd,
          bidClassNo: "1",
          rebidNo: "000",
          basisAmount: 184_000_000,
          plannedPrice: 185_500_000,
          winnerName: "B-1 상사",
          winnerAmount: 149_400_000,
          winnerRate: 80.539,
          bidderCount: SAMPLE_RANKS.length,
          openedAt: new Date(now - 7 * DAY + HOUR).toISOString(),
          finalAwardDate: new Date(now - 3 * DAY).toISOString().slice(0, 10),
          ranks: SAMPLE_RANKS.map(([rank, bidderName, bidAmount, bidRate, remark]) => ({ rank, bidderName, bidAmount, bidRate, remark })),
        },
      ];
    },
  };
}
