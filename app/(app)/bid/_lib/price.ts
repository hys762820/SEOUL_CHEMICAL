/**
 * 톤당 단가 계산. 화면과 수집 어디에서도 쓸 수 있게 DB나 외부 서비스를 부르지 않는다.
 *
 * 나라장터 공고의 배정예산, 기초금액, 추정단가, 투찰금액은 부가세가 들어간 값이다.
 * 추정가격만 부가세를 뺀 값이다. 면세 공고는 부가세가 0이므로 1.1로 고정해 나누지 않고
 * 공고에 적힌 부가세로 비율을 구한다.
 */

export type PriceInput = {
  budgetAmount: number | null;
  estimatedPrice: number | null;
  vatAmount: number | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  itemCount: number;
  /** 담당자가 확인한 톤수(공고서에서 읽은 값). 있으면 수량 칸보다 먼저 쓴다. */
  confirmedTons?: number | null;
};

export type TonPrice = {
  /** 톤으로 바꾼 수량. 단위가 무게가 아니면 null */
  tons: number | null;
  /** 톤당 단가(부가세 포함) */
  withVat: number | null;
  /** 톤당 단가(부가세 제외) */
  withoutVat: number | null;
  /** 부가세 포함 금액 ÷ 이 값 = 부가세 제외 금액. 과세면 1.1, 면세면 1 */
  vatRatio: number;
  /** 공고에 부가세 정보가 없어 1.1로 가정했으면 true */
  vatAssumed: boolean;
  /** 계산하지 못했거나 주의할 점. 없으면 null */
  note: string | null;
};

const TON = "(?:톤|ton|t|m/t|mt)";
/** 톤을 적는 여러 표기. 예: 톤, t(톤), 톤(ton) */
const TON_UNIT = new RegExp(`^${TON}(?:\\(${TON}\\))?$`);

/**
 * 수량을 톤으로 바꾼다. '식', '포'처럼 무게가 아닌 단위는 null.
 * '톤백', '1ton/bag', '25kg' 같은 포장 단위는 바꾸지 않는다. 포장 하나의 무게가 공고서에만 적혀 있어서다.
 */
export function toTons(quantity: number | null, unit: string | null): number | null {
  if (quantity === null || quantity <= 0 || !unit) return null;
  // 조달청이 괄호를 &#40; &#41; 로 줄 때가 있다.
  const u = unit.replaceAll("&#40;", "(").replaceAll("&#41;", ")").replace(/\s/g, "").toLowerCase();
  if (TON_UNIT.test(u)) return quantity;
  if (u === "kg" || u === "㎏" || u === "킬로그램") return quantity / 1000;
  return null;
}

/**
 * 수량을 '1 톤'으로 적고 단가 칸에 총액을 넣은 공고가 있다(사실상 '1 식').
 * 수량이 1이고 단가가 없거나 총액과 같으면 톤수를 모르는 것으로 본다.
 */
export function isLumpSum(input: Pick<PriceInput, "budgetAmount" | "estimatedPrice" | "quantity" | "unitPrice">): boolean {
  if (input.quantity !== 1) return false;
  if (!input.unitPrice) return true;
  const total = input.budgetAmount ?? input.estimatedPrice;
  return !!total && input.unitPrice >= total * 0.8;
}

/** 부가세 포함 금액을 부가세 제외 금액으로 바꾸는 비율 */
export function getVatRatio(input: Pick<PriceInput, "budgetAmount" | "estimatedPrice" | "vatAmount">): { ratio: number; assumed: boolean } {
  const { estimatedPrice, vatAmount, budgetAmount } = input;
  if (estimatedPrice && estimatedPrice > 0) {
    if (vatAmount !== null && vatAmount >= 0) return { ratio: (estimatedPrice + vatAmount) / estimatedPrice, assumed: false };
    if (budgetAmount && budgetAmount >= estimatedPrice) {
      // 배정예산에 부가세 말고 다른 금액이 들어간 공고가 있어 1.1을 넘지 않게 한다.
      return { ratio: Math.min(budgetAmount / estimatedPrice, 1.1), assumed: false };
    }
  }
  return { ratio: 1.1, assumed: true };
}

/** 공고의 톤당 추정단가 */
export function getNoticeTonPrice(input: PriceInput): TonPrice {
  const { ratio, assumed } = getVatRatio(input);
  const confirmed = input.confirmedTons && input.confirmedTons > 0 ? input.confirmedTons : null;
  const lump = !confirmed && isLumpSum(input);
  const tons = confirmed ?? (lump ? null : toTons(input.quantity, input.unit));
  const base = { tons, vatRatio: ratio, vatAssumed: assumed };

  if (confirmed) {
    // 수량 칸 대신 확인한 톤수로 나눈다. 총액은 배정예산(없으면 수량 × 단가)이다.
    const total = input.budgetAmount ?? (input.unitPrice && input.quantity ? input.unitPrice * input.quantity : null);
    if (!total || input.itemCount > 1) {
      return { ...base, withVat: null, withoutVat: null, note: "확인한 톤수는 있지만 품목이 여러 개이거나 금액이 없어 계산하지 못했습니다." };
    }
    const withVat = total / confirmed;
    return { ...base, withVat, withoutVat: withVat / ratio, note: "공고서에서 읽어 담당자가 확인한 톤수로 계산했습니다." };
  }
  if (lump) {
    return { ...base, withVat: null, withoutVat: null, note: "수량이 1로만 적혀 있어 실제 톤수를 알 수 없습니다. 공고서에서 확인하세요." };
  }
  if (tons === null) {
    const unit = input.unit ? `'${input.unit}'` : "없음";
    return { ...base, withVat: null, withoutVat: null, note: `수량 단위가 ${unit}이라 톤수를 알 수 없습니다. 공고서에서 확인하세요.` };
  }

  let withVat: number | null = null;
  if (input.unitPrice && input.unitPrice > 0 && input.quantity) {
    // 추정단가는 공고의 단위 기준이다. kg 단가면 1,000을 곱해 톤 단가로 바꾼다.
    withVat = (input.unitPrice * input.quantity) / tons;
  } else if (input.budgetAmount && input.itemCount <= 1) {
    withVat = input.budgetAmount / tons;
  }

  if (withVat === null) {
    return { ...base, withVat: null, withoutVat: null, note: "공고에 단가가 없고 품목이 여러 개라 계산하지 못했습니다." };
  }

  const notes: string[] = [];
  if (input.itemCount > 1) notes.push(`품목이 ${input.itemCount}개인 공고입니다. 첫 품목 기준입니다.`);
  if (assumed) notes.push("공고에 부가세 정보가 없어 10%로 가정했습니다.");
  if (!assumed && Math.abs(ratio - 1) < 0.0005) notes.push("부가세가 0원인 공고입니다(면세).");

  return { ...base, withVat, withoutVat: withVat / ratio, note: notes.length ? notes.join(" ") : null };
}

/** 낙찰금액이 추정단가의 이 배수 이하이면 단위당 단가로 본다 */
const UNIT_BID_MAX_RATIO = 1.5;
/** 추정단가가 없는 공고: 낙찰금액이 배정예산의 이 비율에도 못 미치면 총액일 수 없으므로 단위당 단가로 본다 */
const UNIT_BID_BUDGET_SHARE = 0.2;
/** 단가로 본 금액이 예산에서 나온 단위당 금액의 이 범위를 벗어나면 믿지 않는다(여러 약품의 단가를 더한 공고 등) */
const PLAUSIBLE_MIN = 0.3;
const PLAUSIBLE_MAX = 1.5;
/** 계약 금액으로 낸 단가가 낙찰 단가와 이 비율 넘게 다르면 계약 수량이 공고와 다른 것으로 본다 */
const CONTRACT_TOLERANCE = 0.3;

/** 기초금액이 배정예산의 이 비율에 못 미치면 단위당 단가로 본다 */
const BASIS_UNIT_MAX_SHARE = 0.02;
/** 기초금액이 배정예산의 이 범위 안이면 총액으로 본다 */
const BASIS_TOTAL_MIN_SHARE = 0.7;
const BASIS_TOTAL_MAX_SHARE = 1.3;

/**
 * 기초금액이 총액인지 단위당 단가인지. 단가계약 공고는 기초금액이 단가로 온다.
 * 배정예산과 견주어 가린다. 과거 기초금액 1,800건이 예산의 2% 미만(단가)과 70~130%(총액) 두 무리로 갈렸다.
 * 투찰·낙찰 금액의 판별(getBidTonPrice)은 쓰지 않는다. 수량이 '1식'이거나 품목이 여러 개인 공고에서 틀린다.
 * 배정예산이 없으면 null, 두 무리 사이면 'unclear' 다.
 */
export function getBasisKind(basisAmount: number | null, budgetAmount: number | null): "unit" | "total" | "unclear" | null {
  if (!basisAmount || basisAmount <= 0 || !budgetAmount || budgetAmount <= 0) return null;
  const share = basisAmount / budgetAmount;
  if (share < BASIS_UNIT_MAX_SHARE) return "unit";
  if (share >= BASIS_TOTAL_MIN_SHARE && share <= BASIS_TOTAL_MAX_SHARE) return "total";
  return "unclear";
}

export type BidTonPrice = { withVat: number | null; withoutVat: number | null; isUnitBid: boolean };
const NO_PRICE: BidTonPrice = { withVat: null, withoutVat: null, isUnitBid: false };

/**
 * 투찰·낙찰 금액의 톤당 단가.
 * 단가계약 공고는 투찰금액이 총액이 아니라 단위당 단가로 들어온다.
 * - 추정단가가 있으면: 금액이 추정단가의 1.5배 이하일 때 단가로 본다.
 * - 추정단가가 없으면(2024년 이전 공고): 금액이 배정예산의 20%에도 못 미칠 때 단가로 본다.
 *   이때 그 단가가 '예산 ÷ 수량'과 크게 다르면 계산하지 않는다.
 * asTotal 을 주면 판별하지 않고 총액으로 계산한다(계약 금액).
 */
export function getBidTonPrice(amount: number | null, input: PriceInput, options: { asTotal?: boolean } = {}): BidTonPrice {
  const { ratio } = getVatRatio(input);
  if (amount === null || amount <= 0 || input.itemCount > 1) return NO_PRICE;
  if (input.confirmedTons && input.confirmedTons > 0) {
    const withVat = amount / input.confirmedTons;
    return { withVat, withoutVat: withVat / ratio, isUnitBid: false };
  }
  const tons = isLumpSum(input) ? null : toTons(input.quantity, input.unit);
  if (tons === null || !input.quantity) return NO_PRICE;

  let isUnitBid = false;
  if (!options.asTotal) {
    const budget = input.budgetAmount;
    if (input.unitPrice && input.unitPrice > 0) {
      isUnitBid = amount <= input.unitPrice * UNIT_BID_MAX_RATIO;
    } else if (budget && budget > 0) {
      // 예산이 수량보다 작으면(단위당 1원 미만) 예산 칸에 단가를 적은 공고다.
      const budgetIsUnit = budget < input.quantity;
      if (budgetIsUnit || amount < budget * UNIT_BID_BUDGET_SHARE) {
        const expectedUnit = budgetIsUnit ? budget : budget / input.quantity;
        if (amount < expectedUnit * PLAUSIBLE_MIN || amount > expectedUnit * PLAUSIBLE_MAX) return NO_PRICE;
        isUnitBid = true;
      }
    }
  }
  const withVat = isUnitBid ? (amount * input.quantity) / tons : amount / tons;
  return { withVat, withoutVat: withVat / ratio, isUnitBid };
}

/**
 * 투찰·낙찰 금액이 단위당 단가인지. true 는 단가, false 는 총액, null 은 알 수 없음이다.
 * 목록에서 총액과 단가가 한 칸에 섞여 보이지 않게 딱지를 달 때 쓴다. 톤당 단가 계산에는 쓰지 않는다.
 * - 톤당 단가를 낼 수 있는 공고는 그 계산의 판별(getBidTonPrice)을 그대로 따른다.
 * - 못 내는 공고('1식', 포 단위, 품목 여러 개)는 추정단가나 배정예산과 견준다.
 *   수량이 1이면 단가와 총액이 같은 값이라 추정단가로는 가리지 않는다.
 */
export function isUnitAmount(amount: number | null, input: PriceInput): boolean | null {
  if (amount === null || amount <= 0) return null;
  if (!input.confirmedTons) {
    const ton = getBidTonPrice(amount, input);
    if (ton.withoutVat !== null) return ton.isUnitBid;
  }
  if (input.unitPrice && input.unitPrice > 0 && input.quantity && input.quantity > 1 && amount <= input.unitPrice * UNIT_BID_MAX_RATIO) return true;
  // 예산이 수량보다 작으면(단위당 1원 미만) 예산 칸에 단가를 적은 공고라, 낙찰 금액도 단가다.
  if (input.budgetAmount && input.quantity && input.budgetAmount < input.quantity) return true;
  const kind = getBasisKind(amount, input.budgetAmount);
  return kind === "unit" ? true : kind === "total" ? false : null;
}

export type BasisTonPrice = BidTonPrice & {
  /** contract: 계약(실제 공급 업체) 기준, award: 최종 낙찰자 기준 */
  basis: "contract" | "award";
  /** 단가를 계약 금액으로 냈으면 contract, 낙찰 금액으로 냈으면 award */
  priceFrom: "contract" | "award";
};

/**
 * 낙찰 단가 화면와 예상 낙찰 단가에 쓰는 '기준 단가'.
 * - 계약이 없으면 낙찰 금액으로 낸다.
 * - 단가계약은 계약이 있어도 낙찰 단가를 쓴다. 계약 금액은 여러 해 분이거나 일부 납품분이어서 공고 수량으로 나눌 수 없다.
 * - 총액 계약은 계약 금액으로 낸다. 다만 낙찰 단가와 30% 넘게 다르면 계약 수량이 공고와 다른 것으로 보고 낙찰 금액을 쓴다.
 */
export function getBasisTonPrice(winnerAmount: number | null, contractAmount: number | null, input: PriceInput): BasisTonPrice {
  const award = getBidTonPrice(winnerAmount, input);
  if (!contractAmount) return { ...award, basis: "award", priceFrom: "award" };
  if (award.isUnitBid) return { ...award, basis: "contract", priceFrom: "award" };

  const contract = getBidTonPrice(contractAmount, input, { asTotal: true });
  if (!contract.withoutVat) return { ...award, basis: "award", priceFrom: "award" };
  if (!award.withoutVat) return { ...contract, basis: "contract", priceFrom: "contract" };
  const gap = Math.abs(contract.withoutVat / award.withoutVat - 1);
  if (gap > CONTRACT_TOLERANCE) return { ...award, basis: "award", priceFrom: "award" };
  return { ...contract, basis: "contract", priceFrom: "contract" };
}
