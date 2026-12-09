"use server";

// 접수 화면에서 부르는 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.

import { requireAllowedUser } from "@/lib/auth/session";
import { getAddressSearch, type AddressHit } from "../_adapters/address-search";
import {
  findCustomersWithPhones,
  getCustomerDetail,
  insertReceipt,
  searchCustomersByPhone,
  type CustomerDetail,
  type CustomerMatch,
} from "./db";
import { phoneDigits } from "./format";
import { validateReceipt, type FieldErrors, type ReceiptInput } from "./receipt";

const LOAD_ERROR = "거래처를 불러오지 못했습니다. DB에 quote_ 표가 반영됐는지 확인하세요.";

export async function searchCustomersAction(
  query: string,
): Promise<{ ok: true; matches: CustomerMatch[] } | { ok: false; message: string }> {
  await requireAllowedUser();

  const digits = phoneDigits(String(query)).slice(0, 20);
  if (digits.length < 4) return { ok: true, matches: [] };

  try {
    return { ok: true, matches: await searchCustomersByPhone(digits) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

export async function loadCustomerAction(
  customerId: number,
): Promise<{ ok: true; customer: CustomerDetail } | { ok: false; message: string }> {
  await requireAllowedUser();

  if (!Number.isSafeInteger(customerId) || customerId <= 0) return { ok: false, message: LOAD_ERROR };
  try {
    const customer = await getCustomerDetail(customerId);
    return customer ? { ok: true, customer } : { ok: false, message: "없는 거래처입니다." };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

export type SaveResult =
  | { status: "saved"; quoteNo: string; receiptId: number }
  | { status: "invalid"; errors: FieldErrors }
  | { status: "duplicate"; customers: { customerId: number; name: string; phone: string }[] }
  | { status: "error"; message: string };

export async function saveReceiptAction(request: {
  input: ReceiptInput;
  customerId: number | null;
  updateCustomer: boolean;
  allowDuplicate: boolean;
}): Promise<SaveResult> {
  await requireAllowedUser();

  try {
    const customerId =
      Number.isSafeInteger(request.customerId) && Number(request.customerId) > 0 ? request.customerId : null;
    const checked = validateReceipt(request.input, customerId === null);
    if (!checked.ok) return { status: "invalid", errors: checked.errors };

    if (customerId === null && request.allowDuplicate !== true) {
      const { mobile, office_phone, fax } = checked.row.receipt;
      const digits = [mobile, office_phone, fax].filter((v) => typeof v === "string").map(phoneDigits);
      const customers = await findCustomersWithPhones(digits);
      if (customers.length > 0) return { status: "duplicate", customers };
    }

    const saved = await insertReceipt(checked.row, customerId, request.updateCustomer === true);
    return { status: "saved", ...saved };
  } catch {
    return {
      status: "error",
      message: "저장하지 못했습니다. 입력한 내용은 그대로 있습니다. DB에 quote_ 표가 반영됐는지 확인하세요.",
    };
  }
}

/**
 * 접수 주소 검색(2026-12-09): "시흥 정왕동 ○○아파트" · "정왕대로 123" 등으로 공식 주소 후보를 찾는다.
 * 고른 후보는 화면이 도/광역시 · 시/군/구 · 구 · 상세주소 칸에 채운다. 결과는 저장하지 않는다.
 */
export async function searchAddressAction(
  query: string,
): Promise<{ ok: true; hits: AddressHit[]; isSample: boolean } | { ok: false; message: string }> {
  await requireAllowedUser();

  const q = String(query).replace(/\s+/g, " ").trim().slice(0, 80);
  if (q.length < 2) return { ok: false, message: "두 글자 이상 입력하세요." };
  const service = getAddressSearch();
  try {
    return { ok: true, hits: await service.search(q), isSample: Boolean(service.isSample) };
  } catch {
    return { ok: false, message: "주소를 찾지 못했습니다. 잠시 뒤 다시 하거나 칸에 직접 입력하세요." };
  }
}
