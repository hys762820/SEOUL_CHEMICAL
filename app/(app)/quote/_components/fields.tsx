"use client";

// 접수 화면의 입력 칸 모양

import { useRef } from "react";
import { formatPhone, parseDateInput, phoneDigits } from "../_lib/format";

export const inputClass =
  "w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-ink placeholder:text-faint focus-visible:outline-3 focus-visible:outline-offset-0 focus-visible:outline-brand-sky aria-invalid:border-red-500";

export function Field({
  label,
  required,
  error,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[12.5px] font-semibold text-muted">
        {label}
        {required && <span className="text-brand-sky"> *</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-[12px] text-red-700">{error}</span>}
    </label>
  );
}

/**
 * 전화번호 칸의 onChange 에서 부른다. 하이픈을 넣은 값을 돌려주고,
 * 번호 중간을 고칠 때 커서가 끝으로 가지 않게 원래 자리를 지킨다.
 */
export function formatPhoneInput(element: HTMLInputElement): string {
  const before = phoneDigits(element.value.slice(0, element.selectionStart ?? element.value.length)).length;
  const next = formatPhone(element.value);

  let caret = 0;
  for (let seen = 0; caret < next.length && seen < before; caret++) {
    if (/\d/.test(next[caret])) seen++;
  }
  element.value = next;
  element.setSelectionRange(caret, caret);
  return next;
}

/** 직접 입력과 달력 선택을 함께 받는 날짜 칸 */
export function DateField({
  label,
  required,
  error,
  value,
  onChange,
}: {
  label: string;
  required?: boolean;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);

  return (
    <div className="min-w-0">
      <Field label={label} required={required} error={error}>
        <input
          className={inputClass}
          value={value}
          placeholder="2026-11-26"
          inputMode="numeric"
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
          // 칸을 벗어나면 YYYY-MM-DD 로 맞춘다. 날짜가 아니면 그대로 두고 저장할 때 알린다.
          onBlur={() => onChange(parseDateInput(value) ?? value)}
        />
      </Field>
      <div className="relative">
        <button
          type="button"
          tabIndex={-1}
          className="mt-1 cursor-pointer text-[12px] font-semibold text-brand-sky"
          onClick={() => picker.current?.showPicker()}
        >
          달력에서 고르기
        </button>
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 size-0 opacity-0"
          value={parseDateInput(value) ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}
