"use server";

// 접수 화면에서 부르는 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.

import { requireAllowedUser } from "@/lib/auth/session";
import {
  findCustomersWithPhones,
  getCustomerDetail,
  insertReceipt,
  searchCustomersByPhone,
  type CustomerDetail,
  type CustomerMatch,
} from "./db";
import { getBusinessStatus, type BusinessStatus } from "../_adapters/business-status";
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

/**
 * 사업자번호로 국세청에 지금 영업 중인지 묻는다(2026-12-07: 지도 · AI 로 찾은 기업 거래처가 실제 사업자인지 확인).
 * 외부로 보내는 것은 사업자번호 10자리뿐이다. 결과는 저장하지 않는다.
 */
export async function checkBusinessAction(
  input: string,
): Promise<{ ok: true; status: BusinessStatus; isSample: boolean } | { ok: false; message: string }> {
  await requireAllowedUser();
  const bno = phoneDigits(input);
  if (!/^\d{10}$/.test(bno)) return { ok: false, message: "사업자번호 10자리를 입력하세요." };
  const service = getBusinessStatus();
  try {
    return { ok: true, status: await service.check(bno), isSample: service.isSample };
  } catch (error) {
    console.error("[quote] 국세청 상태조회 실패:", error instanceof Error ? error.message : error);
    return { ok: false, message: "국세청 확인에 실패했습니다. 잠시 뒤 다시 눌러 주세요." };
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
