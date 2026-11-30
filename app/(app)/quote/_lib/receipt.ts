// 접수 입력값의 모양과 검사. 화면과 서버가 함께 쓴다.

import { formatPhone, parseCount, parseDateInput, phoneDigits } from "./format";

export const PRODUCTS = ["친환경제설제", "염화칼슘77 FLAKE", "저부식 노가노가", "염화칼슘74 FLAKE"];
export const SPECS = ["20", "25"];
/** 선택 목록에서 '직접입력'을 뜻하는 값 */
export const CUSTOM = "__custom";

/** 정수 칸에 넣을 수 있는 가장 큰 값 */
const MAX_INTEGER = 2_000_000_000;

export type ItemInput = {
  product: string;
  customProduct: string;
  spec: string;
  customSpec: string;
  qty: string;
  unitPrice: string;
};

/** 거래처 마스터에서 가져와 채우는 칸 */
export type CustomerFields = {
  apartmentName: string;
  contactName: string;
  mobile: string;
  officePhone: string;
  fax: string;
  email: string;
  sido: string;
  sigungu: string;
  district: string;
  addressDetail: string;
};

export type ReceiptInput = CustomerFields & {
  isQuoted: boolean;
  isOrdered: boolean;
  receiptDate: string;
  unloadMethod: "" | "manual" | "forklift";
  undergroundTruck: boolean;
  deliveryFee: string;
  paymentDate: string;
  specialNote: string;
  memo: string;
  items: ItemInput[];
};

export const EMPTY_ITEM: ItemInput = {
  product: "",
  customProduct: "",
  spec: "",
  customSpec: "",
  qty: "",
  unitPrice: "",
};

export function emptyReceipt(today: string): ReceiptInput {
  return {
    isQuoted: false,
    isOrdered: false,
    receiptDate: today,
    apartmentName: "",
    contactName: "",
    mobile: "",
    officePhone: "",
    fax: "",
    email: "",
    sido: "",
    sigungu: "",
    district: "",
    addressDetail: "",
    unloadMethod: "",
    undergroundTruck: false,
    deliveryFee: "",
    paymentDate: "",
    specialNote: "",
    memo: "",
    items: [{ ...EMPTY_ITEM }],
  };
}

export function itemProductName(item: ItemInput): string {
  return (item.product === CUSTOM ? item.customProduct : item.product).trim();
}

export function itemSpecKg(item: ItemInput): number {
  const text = (item.spec === CUSTOM ? item.customSpec : item.spec).trim();
  return /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : Number.NaN;
}

/** DB 함수 quote_save_receipt 에 보내는 접수 내용. 빈 칸은 null. */
export type ReceiptRow = {
  receipt: Record<string, string | number | boolean | null>;
  items: { product_name: string; spec_kg: number; qty: number; unit_price: number | null }[];
};

export type FieldErrors = Record<string, string>;

export function validateReceipt(
  input: ReceiptInput,
  isNewCustomer: boolean,
): { ok: true; row: ReceiptRow } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const text = (value: string) => value.trim() || null;
  const phone = (value: string) => formatPhone(value) || null;

  const receiptDate = parseDateInput(input.receiptDate);
  if (!receiptDate) errors.receiptDate = "접수일을 확인하세요. 예: 2026-11-26";

  let paymentDate: string | null = null;
  if (input.paymentDate.trim()) {
    paymentDate = parseDateInput(input.paymentDate);
    if (!paymentDate) errors.paymentDate = "결제일을 확인하세요. 예: 2026-11-26";
  }

  if (!input.apartmentName.trim()) errors.apartmentName = "아파트명을 입력하세요.";

  for (const key of ["mobile", "officePhone", "fax"] as const) {
    const value = input[key].trim();
    if (value && (!/^[\d\s()+-]+$/.test(value) || phoneDigits(value).length < 8)) {
      errors[key] = "전화번호를 확인하세요.";
    }
  }
  if (isNewCustomer && ![input.mobile, input.officePhone, input.fax].some((v) => v.trim())) {
    errors.officePhone ??= "신규 거래처는 전화번호가 하나 이상 필요합니다.";
  }

  if (input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = "이메일 형식을 확인하세요.";
  }

  const deliveryFee = parseCount(input.deliveryFee);
  if (deliveryFee !== null && !(deliveryFee <= MAX_INTEGER)) errors.deliveryFee = "배송료는 숫자로 입력하세요.";

  if (input.items.length === 0) errors.items = "품목을 하나 이상 입력하세요.";

  const items = input.items.map((item, index) => {
    const productName = itemProductName(item);
    const specKg = itemSpecKg(item);
    const qty = parseCount(item.qty);
    const unitPrice = parseCount(item.unitPrice);

    if (!productName) errors[`items.${index}.product`] = "품목을 선택하세요.";
    if (!(specKg > 0 && specKg < 1_000_000)) errors[`items.${index}.spec`] = "규격(kg)을 숫자로 입력하세요.";
    if (!(qty !== null && qty > 0 && qty <= MAX_INTEGER)) errors[`items.${index}.qty`] = "수량은 1 이상이어야 합니다.";
    if (unitPrice !== null && !(unitPrice <= MAX_INTEGER)) errors[`items.${index}.unitPrice`] = "단가는 숫자로 입력하세요.";

    return { product_name: productName, spec_kg: specKg, qty: qty ?? 0, unit_price: unitPrice };
  });

  if (Object.keys(errors).length > 0 || !receiptDate) return { ok: false, errors };

  return {
    ok: true,
    row: {
      receipt: {
        receipt_date: receiptDate,
        apartment_name: text(input.apartmentName),
        contact_name: text(input.contactName),
        mobile: phone(input.mobile),
        office_phone: phone(input.officePhone),
        fax: phone(input.fax),
        email: text(input.email),
        sido: text(input.sido),
        sigungu: text(input.sigungu),
        district: text(input.district),
        address_detail: text(input.addressDetail),
        is_quoted: input.isQuoted === true,
        is_ordered: input.isOrdered === true,
        unload_method: input.unloadMethod || null,
        underground_truck: input.undergroundTruck === true,
        delivery_fee: deliveryFee,
        payment_date: paymentDate,
        special_note: text(input.specialNote),
        memo: text(input.memo),
      },
      items,
    },
  };
}
