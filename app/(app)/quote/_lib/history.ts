// 접수 이력 화면과 내보내기가 함께 쓰는 검색 조건과 표시 값

import { parseDateInput, phoneDigits } from "./format";
import { UNLOAD_METHODS, type UnloadMethod } from "./receipt";
import type { Cell, Sheet } from "./xlsx";

export const PAGE_SIZE = 50;
export const SOURCE_LABEL = { dashboard: "대시보드 입력", excel: "엑셀 이관", sample: "샘플" } as const;

export const FILTER_KEYS = ["from", "to", "name", "phone", "product", "region", "quoted", "ordered", "source"] as const;
export type Filters = Partial<Record<(typeof FILTER_KEYS)[number], string>>;

export type ReceiptRecord = {
  id: number;
  customer_id: number;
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

/** 엑셀 내보내기. 품목 한 줄이 시트의 한 줄이다. */
export function receiptsSheet(records: ReceiptRecord[]): Sheet {
  const header = [
    "견적", "발주", "견적번호", "접수일", "담당자", "품목", "규격(kg)", "주문수량(포)", "단가(포)", "금액",
    "아파트명", "핸드폰", "사무실번호", "팩스", "이메일", "주소(도-시-구)", "상세주소", "하차방식", "지상/지하",
    "지하독차", "배송료", "결제일", "특이사항", "비고", "출처",
  ];
  const text = (value: string | null | undefined): Cell => ({ value: value ?? null, style: "text" });
  const number = (value: number | null | undefined): Cell => ({ value: value ?? null, style: "number" });
  const lines = records.flatMap((r) =>
    (r.items.length > 0 ? r.items : [null]).map((item): Cell[] => [
      text(r.is_quoted ? "O" : ""),
      text(r.is_ordered ? "O" : ""),
      text(r.quote_no),
      text(r.receipt_date),
      text(r.contact_name),
      text(item?.product_name),
      item && item.spec_kg !== null ? number(item.spec_kg) : text(item?.spec_text),
      number(item?.qty),
      // 임의단가는 같은 칸에 표시한다. 값은 숫자 그대로라 계산할 수 있다.
      item?.price_is_temp ? { value: item.unit_price, style: "tempPrice" } : number(item?.unit_price),
      number(item ? amountOf(item) : null),
      text(r.apartment_name),
      text(r.mobile),
      text(r.office_phone),
      text(r.fax),
      text(r.email),
      text([r.sido, r.sigungu, r.district].filter(Boolean).join(" ")),
      text(r.address_detail),
      text(r.unload_method ? UNLOAD_METHODS[r.unload_method] : ""),
      text(r.floor_info),
      number(r.underground_truck_fee),
      number(r.delivery_fee),
      text(r.payment_terms),
      text(r.special_note),
      text(r.memo),
      text(SOURCE_LABEL[r.source]),
    ]),
  );
  return {
    name: "접수 이력",
    rows: [header.map((value): Cell => ({ value, style: "header" })), ...lines],
    widths: [6, 6, 14, 12, 10, 20, 9, 10, 18, 12, 30, 15, 15, 15, 18, 20, 36, 9, 11, 10, 10, 16, 30, 30, 12],
  };
}
