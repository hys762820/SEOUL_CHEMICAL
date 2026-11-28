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

/** 수량을 톤으로 바꾼다. '식', '포'처럼 무게가 아닌 단위는 null. */
export function toTons(quantity: number | null, unit: string | null): number | null {
  if (quantity === null || quantity <= 0 || !unit) return null;
  const u = unit.trim().toLowerCase();
  if (u === "톤" || u === "ton" || u === "t" || u === "m/t" || u === "mt") return quantity;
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

/**
 * 투찰·낙찰 금액의 톤당 단가.
 * 단가계약 공고는 투찰금액이 총액이 아니라 단위당 단가로 들어온다. 금액이 추정단가의 1.5배 이하이면 단가로 본다.
 */
export function getBidTonPrice(amount: number | null, input: PriceInput): { withVat: number | null; withoutVat: number | null; isUnitBid: boolean } {
  const { ratio } = getVatRatio(input);
  if (amount === null || amount <= 0 || input.itemCount > 1) return { withVat: null, withoutVat: null, isUnitBid: false };
  if (input.confirmedTons && input.confirmedTons > 0) {
    const withVat = amount / input.confirmedTons;
    return { withVat, withoutVat: withVat / ratio, isUnitBid: false };
  }
  const tons = isLumpSum(input) ? null : toTons(input.quantity, input.unit);
  if (tons === null || !input.quantity) return { withVat: null, withoutVat: null, isUnitBid: false };
  const isUnitBid = !!input.unitPrice && amount <= input.unitPrice * 1.5;
  const withVat = isUnitBid ? (amount * input.quantity) / tons : amount / tons;
  return { withVat, withoutVat: withVat / ratio, isUnitBid };
}
