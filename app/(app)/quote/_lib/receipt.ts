// 접수 입력값의 모양과 검사. 화면과 서버가 함께 쓴다.

import { formatPhone, parseCount, parseDateInput, phoneDigits } from "./format";

/** 회사 접수내역에서 쓰는 품목. 목록에 없는 것은 '직접입력'으로 적는다. 드롭다운은 가나다 순(한글 정렬, 2026-12-09 담당자 요청) */
export const PRODUCTS = [
  "고체연료 젤타입 메탄올",
  "염화칼슘74 FLAKE",
  "염화칼슘74 비드",
  "염화칼슘77 FLAKE",
  "염화칼슘77 비드",
  "저부식 노가노가",
  "제설용소금",
  "친환경제설제",
].sort((a, b) => a.localeCompare(b, "ko"));
export const SPECS = ["20", "25", "톤백"];
export const UNLOAD_METHODS = { manual: "수작업", forklift: "지게차", direct: "직상", parcel: "택배" } as const;
export type UnloadMethod = keyof typeof UNLOAD_METHODS;
/** 하차방식 값: 정해진 네 가지(키) 또는 직접 적은 말. 이름이 정해진 것과 같으면 그 키로 바꾼다. */
export function unloadValue(text: string): string {
  return (Object.entries(UNLOAD_METHODS).find(([, name]) => name === text)?.[0] as UnloadMethod | undefined) ?? text;
}
/** 하차방식을 보이는 말로(키면 이름, 직접 적은 말이면 그대로) */
export function unloadLabel(value: string | null | undefined): string {
  return value ? (UNLOAD_METHODS[value as UnloadMethod] ?? value) : "";
}
/**
 * 결제방식(2026-12-09 담당자 요청). 주로 계좌이체(발주 → 케미칼이 계산서 발행 → 아파트에 청구 → 아파트가 케미칼 통장으로 계좌이체),
 * 가끔 카드 결제(네이버 등). 다른 말도 직접 적을 수 있다. 새 접수는 계좌이체가 기본.
 */
export const PAYMENT_METHODS = ["계좌이체", "카드 결제"] as const;
/** 결제일 칸에서 제안하는 값. 다른 말도 직접 적을 수 있다. */
export const PAYMENT_SUGGESTIONS = ["말일", "10일", "25일", "10일, 25일", "10일, 말일", "선결제", "납품후 바로 입금"];
/** 정수 칸에 넣을 수 있는 가장 큰 값 */
const MAX_INTEGER = 2_000_000_000;

export type ItemInput = {
  /** 목록에서 고르거나 직접 적은 품목 이름 */
  product: string;
  /** 목록에서 고르거나 직접 적은 규격. 숫자면 kg */
  spec: string;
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
  /** 견적을 발송했는지 */
  isQuoted: boolean;
  /** 발송한 뒤 발주가 확정됐는지 */
  isOrdered: boolean;
  receiptDate: string;
  /** "" | 정해진 키(manual 등) | 직접 적은 말(이력관리 접수 상세에서) */
  unloadMethod: string;
  floorInfo: string;
  undergroundTruckFee: string;
  deliveryFee: string;
  /** 결제방식: PAYMENT_METHODS 중 하나 또는 직접 적은 말 */
  paymentMethod: string;
  paymentTerms: string;
  specialNote: string;
  memo: string;
  /** 발주일(YYYY-MM-DD). 접수 상세에서만 적는다. 접수 화면에는 없다. */
  orderDate?: string;
  items: ItemInput[];
};

/**
 * 구(시 아래)를 시/군/구 칸에 합친다(2026-12-09 담당자 요청: 화면에서 '구' 칸을 없앰). "성남시" + "분당구" → "성남시 분당구".
 * 예전 접수 · 거래처 · 임시저장을 불러올 때 쓴다. 저장할 때 구 열은 빈 글자로 보내 거래처의 예전 구 값도 지운다(두 번 붙지 않게).
 */
export function mergeDistrict<T extends { sigungu: string; district: string }>(fields: T): T {
  const district = (fields.district ?? "").trim();
  if (!district) return fields;
  const sigungu = fields.sigungu.trim();
  return { ...fields, sigungu: sigungu.endsWith(district) ? sigungu : [sigungu, district].filter(Boolean).join(" "), district: "" };
}

/**
 * 특이사항을 비고로 합친다(2026-12-09 담당자 요청: 특이사항 칸을 없애고 비고에 쓴다).
 * 예전 접수 · 임시저장에 특이사항이 있으면 비고 앞에 " / "로 붙인다(비고의 다른 메모 · 임의단가 메모와 같은 구분).
 * 접수 상세에서 저장하면 특이사항 열은 비고, 비고 열에 합친 글자가 들어간다.
 */
export function mergeSpecialIntoMemo<T extends { specialNote?: string; memo: string }>(input: T): T {
  const special = (input.specialNote ?? "").trim();
  if (!special) return input;
  const memo = input.memo.trim();
  // 비고에 같은 말이 이미 있으면(예: 둘 다 '없음') 한 번만
  if (memo.split(" / ").some((part) => part.trim() === special)) return { ...input, specialNote: "", memo };
  return { ...input, specialNote: "", memo: [special, memo].filter(Boolean).join(" / ") };
}

export const EMPTY_ITEM: ItemInput = {
  product: "",
  spec: "",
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
    floorInfo: "",
    undergroundTruckFee: "",
    deliveryFee: "",
    paymentMethod: PAYMENT_METHODS[0],
    paymentTerms: "",
    specialNote: "",
    memo: "",
    items: [{ ...EMPTY_ITEM }],
  };
}

export function itemProductName(item: ItemInput): string {
  return item.product.trim();
}

export function itemSpecText(item: ItemInput): string {
  return item.spec.trim();
}

/** 규격이 kg 숫자면 그 값, 톤백처럼 글자면 NaN */
export function itemSpecKg(item: ItemInput): number {
  const text = itemSpecText(item);
  const kg = /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : Number.NaN;
  return kg > 0 && kg < 1_000_000 ? kg : Number.NaN;
}

/** DB 함수 quote_save_receipt 에 보내는 접수 내용. 빈 칸은 null. */
export type ReceiptRow = {
  receipt: Record<string, string | number | boolean | null>;
  items: { product_name: string; spec_kg: number | null; spec_text: string | null; qty: number; unit_price: number | null }[];
};

export type FieldErrors = Record<string, string>;

export function validateReceipt(
  input: ReceiptInput,
  isNewCustomer: boolean,
  requireFax = true,
): { ok: true; row: ReceiptRow } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const text = (value: string) => value.trim() || null;
  const phone = (value: string) => formatPhone(value) || null;

  const receiptDate = parseDateInput(input.receiptDate);
  if (!receiptDate) errors.receiptDate = "접수일을 확인하세요. 예: 2026-11-26";

  if (!input.apartmentName.trim()) errors.apartmentName = "거래처명을 입력하세요.";
  const orderDate = input.orderDate?.trim() ? parseDateInput(input.orderDate) : null;
  if (input.orderDate?.trim() && !orderDate) errors.orderDate = "발주일을 확인하세요. 예: 2026-12-04";
  const unloadMethod = unloadValue(input.unloadMethod.trim());
  if (unloadMethod.length > 30) errors.unloadMethod = "하차방식은 30자까지 적을 수 있습니다.";
  if (!input.addressDetail.trim()) errors.addressDetail = "상세주소를 입력하세요.";
  // 견적서를 팩스로 보내므로 새 접수는 팩스가 필요하다. 이관 자료(접수 상세에서 고칠 때)는 묻지 않는다.
  if (requireFax && !input.fax.trim()) errors.fax = "팩스 번호를 입력하세요.";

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
  const truckFee = parseCount(input.undergroundTruckFee);
  if (truckFee !== null && !(truckFee <= MAX_INTEGER)) errors.undergroundTruckFee = "지하독차 비용은 숫자로 입력하세요.";

  if (input.items.length === 0) errors.items = "품목을 하나 이상 입력하세요.";

  const items = input.items.map((item, index) => {
    const productName = itemProductName(item);
    const spec = itemSpecText(item);
    const specKg = itemSpecKg(item);
    const qty = parseCount(item.qty);
    const unitPrice = parseCount(item.unitPrice);

    if (!productName) errors[`items.${index}.product`] = "품목을 입력하세요.";
    // 숫자로만 쓴 규격은 0 이 아닌 kg 값이어야 한다.
    if (!spec || spec.length > 20 || (/^[\d.]+$/.test(spec) && Number.isNaN(specKg))) {
      errors[`items.${index}.spec`] = "규격을 확인하세요. 예: 20, 톤백";
    }
    if (!(qty !== null && qty > 0 && qty <= MAX_INTEGER)) errors[`items.${index}.qty`] = "수량은 1 이상이어야 합니다.";
    if (unitPrice !== null && !(unitPrice <= MAX_INTEGER)) errors[`items.${index}.unitPrice`] = "단가는 숫자로 입력하세요.";

    return {
      product_name: productName,
      spec_kg: Number.isNaN(specKg) ? null : specKg,
      spec_text: Number.isNaN(specKg) ? spec : null,
      qty: qty ?? 0,
      unit_price: unitPrice,
    };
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
        // 구는 시/군/구에 합쳐 쓴다. 빈 글자로 보내 거래처의 예전 구 값을 지운다(null 이면 저장된 값이 남음)
        district: text(input.district) ?? "",
        address_detail: text(input.addressDetail),
        is_quoted: input.isQuoted === true,
        // 발송하지 않은 접수는 발주 확정으로 저장하지 않는다.
        is_ordered: input.isQuoted === true && input.isOrdered === true,
        unload_method: unloadMethod || null,
        floor_info: text(input.floorInfo),
        underground_truck_fee: truckFee,
        delivery_fee: deliveryFee,
        payment_method: text(input.paymentMethod ?? ""),
        payment_terms: text(input.paymentTerms),
        special_note: text(input.specialNote),
        memo: text(input.memo),
        // 접수 상세에서 고칠 때만 쓴다(새 접수 저장은 이 값을 쓰지 않는다).
        ...(input.orderDate !== undefined ? { order_date: orderDate } : {}),
      },
      items,
    },
  };
}
