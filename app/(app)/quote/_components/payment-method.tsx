"use client";

// 결제방식 칸(2026-12-09 담당자 요청). 주로 '계좌이체'(발주 → 케미칼이 계산서 발행 → 아파트에 청구 → 아파트가 계좌로 입금),
// 가끔 '카드 결제'(네이버 등). 품목 칸처럼 눌러서 목록에서 고르거나 바로 적는다(다른 칸과 같은 모양, 접수 맨 아래라 목록은 화면 기준으로 칸 아래에 띄움). 값은 글자 그대로 저장한다(payment_method).

import { PAYMENT_METHODS } from "../_lib/receipt";
import { Combo } from "./combo";
import { Field } from "./fields";

export function PaymentMethodField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Field group label="결제방식" hl="conditions">
      <Combo label="결제방식" placeholder="계좌이체 · 카드 결제 또는 직접 입력" options={PAYMENT_METHODS} value={value} onChange={onChange} floating />
    </Field>
  );
}
