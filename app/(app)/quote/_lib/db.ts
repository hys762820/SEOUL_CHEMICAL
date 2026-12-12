// 접수및견적 표를 읽고 쓰는 서버 전용 함수.
// 호출하는 쪽에서 먼저 로그인과 허용 목록을 확인한다.

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "./format";
import type { CustomerFields, ReceiptRow } from "./receipt";

export type PhoneType = "office" | "mobile" | "fax";

export type CustomerMatch = {
  customerId: number;
  name: string;
  region: string;
  phone: string;
  phoneType: PhoneType;
  lastReceiptDate: string | null;
};

export type RecentReceipt = {
  id: number;
  quoteNo: string;
  receiptDate: string;
  /** 그 접수에 쓴 팩스와 주소 */
  fax: string;
  sido: string;
  sigungu: string;
  district: string;
  addressDetail: string;
  items: {
    productName: string;
    specKg: number | null;
    specText: string | null;
    qty: number | null;
    unitPrice: number | null;
    priceIsTemp: boolean;
  }[];
};

export type CustomerDetail = {
  customerId: number;
  fields: CustomerFields;
  recent: RecentReceipt[];
};

type CustomerRow = {
  id: number;
  name: string;
  sido: string | null;
  sigungu: string | null;
  district: string | null;
  address_detail: string | null;
  email: string | null;
};

const MAX_MATCHES = 8;

function fail(what: string, message: string): never {
  console.error(`[quote] ${what} 실패:`, message);
  throw new Error(`${what}에 실패했습니다.`);
}

/** 앞자리가 같은 전화번호를 가진 거래처. digits 는 숫자만. */
export async function searchCustomersByPhone(digits: string): Promise<CustomerMatch[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("quote_customer_phones")
    .select("customer_id, phone, phone_type, quote_customers(name, sido, sigungu, district)")
    .like("phone_digits", `${digits}%`)
    .order("last_used_at", { ascending: false })
    .limit(50);
  if (error) fail("거래처 검색", error.message);

  type Row = {
    customer_id: number;
    phone: string;
    phone_type: PhoneType;
    quote_customers: Pick<CustomerRow, "name" | "sido" | "sigungu" | "district">;
  };
  const rows = data as unknown as Row[];
  // 한 거래처의 번호가 여러 개 맞으면 가장 최근에 쓴 것만 보여 준다.
  const unique = rows
    .filter((row, index) => rows.findIndex((r) => r.customer_id === row.customer_id) === index)
    .slice(0, MAX_MATCHES);

  return Promise.all(
    unique.map(async (row) => {
      const last = await supabase
        .from("quote_receipts")
        .select("receipt_date")
        .eq("customer_id", row.customer_id)
        .order("receipt_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last.error) fail("최근 접수일 조회", last.error.message);

      const c = row.quote_customers;
      return {
        customerId: row.customer_id,
        name: c.name,
        region: [c.sido, c.sigungu, c.district].filter(Boolean).join(" "),
        phone: formatPhone(row.phone),
        phoneType: row.phone_type,
        lastReceiptDate: (last.data?.receipt_date as string | undefined) ?? null,
      };
    }),
  );
}

/** 거래처의 저장된 정보와 최근 접수 5건 */
export async function getCustomerDetail(customerId: number): Promise<CustomerDetail | null> {
  const supabase = createSupabaseAdminClient();
  const [customer, phones, receipts] = await Promise.all([
    supabase
      .from("quote_customers")
      .select("id, name, sido, sigungu, district, address_detail, email")
      .eq("id", customerId)
      .maybeSingle(),
    supabase
      .from("quote_customer_phones")
      .select("phone_type, phone, contact_name")
      .eq("customer_id", customerId)
      .order("last_used_at", { ascending: false }),
    supabase
      .from("quote_receipts")
      .select(
        "id, quote_no, receipt_date, fax, sido, sigungu, district, address_detail, quote_receipt_items(line_no, product_name, spec_kg, spec_text, qty, unit_price, price_is_temp)",
      )
      .eq("customer_id", customerId)
      .order("receipt_date", { ascending: false })
      .order("id", { ascending: false })
      .limit(5),
  ]);
  if (customer.error) fail("거래처 조회", customer.error.message);
  if (phones.error) fail("전화번호 조회", phones.error.message);
  if (receipts.error) fail("접수 이력 조회", receipts.error.message);
  if (!customer.data) return null;

  const c = customer.data as CustomerRow;
  const phoneRows = phones.data as { phone_type: PhoneType; phone: string; contact_name: string | null }[];
  const latest = (type: PhoneType) => phoneRows.find((p) => p.phone_type === type);

  type ReceiptResult = {
    id: number;
    quote_no: string;
    receipt_date: string;
    fax: string | null;
    sido: string | null;
    sigungu: string | null;
    district: string | null;
    address_detail: string | null;
    quote_receipt_items: {
      line_no: number;
      product_name: string;
      spec_kg: number | null;
      spec_text: string | null;
      qty: number | null;
      unit_price: number | null;
      price_is_temp: boolean;
    }[];
  };

  const history = receipts.data as unknown as ReceiptResult[];
  // 팩스와 주소는 가장 최근 접수에 쓴 값을 먼저 쓰고, 없으면 거래처에 저장된 값을 쓴다.
  const usedFax = history.find((r) => r.fax)?.fax ?? latest("fax")?.phone ?? "";
  // 도·시·구와 상세주소는 서로 어긋나지 않게 같은 곳에서 가져온다.
  const place = history.find((r) => r.address_detail) ?? c;

  return {
    customerId: c.id,
    fields: {
      apartmentName: c.name,
      contactName: latest("mobile")?.contact_name ?? "",
      mobile: formatPhone(latest("mobile")?.phone ?? ""),
      officePhone: formatPhone(latest("office")?.phone ?? ""),
      fax: formatPhone(usedFax),
      email: c.email ?? "",
      sido: place.sido ?? "",
      sigungu: place.sigungu ?? "",
      district: place.district ?? "",
      addressDetail: place.address_detail ?? "",
    },
    recent: history.map((r) => ({
      id: r.id,
      quoteNo: r.quote_no,
      receiptDate: r.receipt_date,
      fax: formatPhone(r.fax ?? ""),
      sido: r.sido ?? "",
      sigungu: r.sigungu ?? "",
      district: r.district ?? "",
      addressDetail: r.address_detail ?? "",
      items: r.quote_receipt_items
        .sort((a, b) => a.line_no - b.line_no)
        .map((i) => ({
          productName: i.product_name,
          specKg: i.spec_kg,
          specText: i.spec_text,
          qty: i.qty,
          unitPrice: i.unit_price,
          priceIsTemp: i.price_is_temp,
        })),
    })),
  };
}

/** 같은 전화번호를 이미 가진 거래처 */
export async function findCustomersWithPhones(digitsList: string[]): Promise<{ customerId: number; name: string; phone: string }[]> {
  if (digitsList.length === 0) return [];
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("quote_customer_phones")
    .select("customer_id, phone, quote_customers(name)")
    .in("phone_digits", digitsList)
    .limit(20);
  if (error) fail("중복 번호 확인", error.message);

  const rows = data as unknown as { customer_id: number; phone: string; quote_customers: { name: string } }[];
  return [
    ...new Map(
      rows.map((r) => [r.customer_id, { customerId: r.customer_id, name: r.quote_customers.name, phone: r.phone }]),
    ).values(),
  ];
}

export async function insertReceipt(
  row: ReceiptRow,
  customerId: number | null,
  updateCustomer: boolean,
): Promise<{ quoteNo: string; receiptId: number }> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.rpc("quote_save_receipt", {
    payload: { ...row, customer_id: customerId, update_customer: updateCustomer },
  });
  if (error) fail("접수 저장", error.message);

  const result = data as { quote_no: string; receipt_id: number };
  // 결제방식(2026-12-09 추가 열)은 저장 함수(quote_save_receipt)가 모르는 열이라 저장한 뒤 따로 넣는다
  const method = (row.receipt as { payment_method?: string | null }).payment_method ?? null;
  if (method) {
    const { error: methodError } = await supabase.from("quote_receipts").update({ payment_method: method }).eq("id", result.receipt_id);
    if (methodError) console.error("[quote] 결제방식 저장 실패:", methodError.message);
  }
  return { quoteNo: result.quote_no, receiptId: result.receipt_id };
}
