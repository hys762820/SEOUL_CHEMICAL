"use client";

// 결제방식 칸(2026-12-09 담당자 요청). 주로 '계좌이체'(발주 → 케미칼이 계산서 발행 → 아파트에 청구 → 아파트가 계좌로 입금),
// 가끔 '카드 결제'(네이버 등). 두 가지는 눌러서 고르고, 그 밖은 [직접 입력]을 누르면 그 자리가 글자 칸이 된다. 값은 글자 그대로 저장한다(payment_method).

import { useState } from "react";
import { PAYMENT_METHODS } from "../_lib/receipt";
import { Field, inputClass } from "./fields";

const OPTION =
  "inline-flex h-10 cursor-pointer items-center justify-center rounded-lg border px-3 text-[13px] font-bold whitespace-nowrap transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky";
const ON = "border-brand-navy bg-brand-navy text-white";
const OFF = "border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy";

export function PaymentMethodField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const isPreset = (PAYMENT_METHODS as readonly string[]).includes(value);
  // 정해진 두 가지가 아닌 말이 들어 있으면 직접 입력 상태
  const [custom, setCustom] = useState(!isPreset && value !== "");
  const typing = custom || (!isPreset && value !== "");

  return (
    <Field group label="결제방식" hl="conditions">
      <div className="flex flex-nowrap gap-1.5" role="radiogroup" aria-label="결제방식">
        {PAYMENT_METHODS.map((method) => (
          <button
            key={method}
            type="button"
            role="radio"
            aria-checked={!typing && value === method}
            className={`${OPTION} ${!typing && value === method ? ON : OFF}`}
            onClick={() => {
              setCustom(false);
              onChange(method);
            }}
          >
            {method}
          </button>
        ))}
        {/* 직접 입력: 누르면 그 자리(같은 줄)가 글자 칸으로 바뀐다(2026-12-09 담당자 요청: 아래로 내려오지 않게) */}
        {typing ? (
          <input
            className={`${inputClass.replace("h-11", "h-10")} w-[140px] min-w-0 border-brand-navy bg-white`}
            autoFocus
            placeholder="예: 현금"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-label="결제방식 직접 입력"
          />
        ) : (
          <button
            type="button"
            role="radio"
            aria-checked={false}
            className={`${OPTION} ${OFF}`}
            onClick={() => {
              setCustom(true);
              if (isPreset) onChange("");
            }}
          >
            직접 입력
          </button>
        )}
      </div>
    </Field>
  );
}
