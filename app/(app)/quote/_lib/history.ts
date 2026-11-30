// 접수 이력 화면과 내보내기가 함께 쓰는 검색 조건과 표시 값

import { toCsv } from "./csv";
import { parseDateInput, phoneDigits } from "./format";
import { UNLOAD_METHODS, type UnloadMethod } from "./receipt";

export const PAGE_SIZE = 50;
export const SOURCE_LABEL = { dashboard: "대시보드 입력", excel: "엑셀 이관", sample: "샘플" } as const;

export const FILTER_KEYS = ["from", "to", "name", "phone", "product", "region", "quoted", "ordered", "source"] as const;
export type Filters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;

export type ReceiptRecord = {
  id: number;
  quote_no: string;
  receipt_date: string;
  apartment_name: string;
  contact_name: string | null;
  mobile: string | null;
  office_phone: string | null;
  fax: string | null;
  email: string | null;
  sido: string | null;
  sigungu: string | null;
  district: string | null;
  address_detail: string | null;
  is_quoted: boolean;
  is_ordered: boolean;
  unload_method: UnloadMethod | null;
  floor_info: string | null;
  underground_truck_fee: number | null;
  delivery_fee: number | null;
  payment_terms: string | null;
  special_note: string | null;
  memo: string | null;
  source: keyof typeof SOURCE_LABEL;
  edited_at: string | null;
  items: {
    line_no: number;
    product_name: string;
    spec_kg: number | null;
    spec_text: string | null;
    qty: number | null;
    unit_price: number | null;
    price_is_temp: boolean;
  }[];
};

export function readFilters(params: Record<string, string | string[] | undefined>): Filters {
  const filters: Filters = {};
  for (const key of FILTER_KEYS) {
    const raw = params[key];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100);
    if (value) filters[key] = value;
  }
  return filters;
}

/** DB 함수 quote_search_receipts 의 조건. 알 수 없는 값은 버린다. */
export function searchPayload(filters: Filters): Record<string, string | boolean | null> {
  const yesNo = (value?: string) => (value === "yes" ? true : value === "no" ? false : null);
  return {
    date_from: parseDateInput(filters.from ?? ""),
    date_to: parseDateInput(filters.to ?? ""),
    name: filters.name ?? null,
    phone: phoneDigits(filters.phone ?? "") || null,
    product: filters.product ?? null,
    region: filters.region ?? null,
    quoted: yesNo(filters.quoted),
    ordered: yesNo(filters.ordered),
    source: filters.source && filters.source in SOURCE_LABEL ? filters.source : null,
  };
}

export function specLabel(item: ReceiptRecord["items"][number]): string {
  return item.spec_kg !== null ? `${item.spec_kg}kg` : (item.spec_text ?? "");
}

export function amountOf(item: ReceiptRecord["items"][number]): number | null {
  return item.qty !== null && item.unit_price !== null ? item.qty * item.unit_price : null;
}

/** 품목 한 줄이 CSV 한 줄이다. */
export function receiptsCsv(records: ReceiptRecord[]): string {
  const header = [
    "견적", "발주", "견적번호", "접수일", "담당자", "품목", "규격(kg)", "주문수량(포)", "단가(포)", "금액", "임시 단가",
    "아파트명", "핸드폰", "사무실번호", "팩스", "이메일", "주소(도-시-구)", "상세주소", "하차방식", "지상/지하",
    "지하독차", "배송료", "결제일", "특이사항", "비고", "출처",
  ];
  const lines = records.flatMap((r) =>
    (r.items.length > 0 ? r.items : [null]).map((item) => [
      r.is_quoted ? "O" : "",
      r.is_ordered ? "O" : "",
      r.quote_no,
      r.receipt_date,
      r.contact_name,
      item?.product_name,
      item ? (item.spec_kg ?? item.spec_text) : null,
      item?.qty,
      item?.unit_price,
      item ? amountOf(item) : null,
      item?.price_is_temp ? "O" : "",
      r.apartment_name,
      r.mobile,
      r.office_phone,
      r.fax,
      r.email,
      [r.sido, r.sigungu, r.district].filter(Boolean).join(" "),
      r.address_detail,
      r.unload_method ? UNLOAD_METHODS[r.unload_method] : "",
      r.floor_info,
      r.underground_truck_fee,
      r.delivery_fee,
      r.payment_terms,
      r.special_note,
      r.memo,
      SOURCE_LABEL[r.source],
    ]),
  );
  return toCsv([header, ...lines]);
}
