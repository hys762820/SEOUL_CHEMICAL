"use client";

// 접수 화면의 입력 칸 모양

import { useRef } from "react";
import { formatPhone, parseDateInput, phoneDigits } from "../_lib/format";

/** 채워 넣는 블록 모양의 칸 */
const blockClass =
  "w-full rounded-lg border border-transparent bg-[#f1f3f7] px-3 text-ink placeholder:text-faint focus-visible:border-brand-sky focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-brand-sky aria-invalid:border-red-500 aria-invalid:bg-red-50";
export const inputClass = `${blockClass} h-11`;
export const textareaClass = `${blockClass} py-2.5`;

export const buttonClass =
  "cursor-pointer rounded-lg border border-line bg-white px-3 py-2 text-[12.5px] font-semibold text-muted hover:bg-brand-sky-pale hover:text-brand-navy focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";
export const primaryButtonClass =
  "cursor-pointer rounded-lg bg-brand-navy px-4 py-2.5 font-bold text-white hover:bg-brand-navy-hover focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";

/** 눌러서 고르는 블록. 고른 것을 다시 누르면 해제된다. */
export function Choices<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly (readonly [T, string])[];
  value: string;
  onChange: (value: T | "") => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[12.5px] font-semibold text-muted">{legend}</legend>
      <div className="grid grid-cols-2 gap-2 min-[560px]:grid-cols-4">
        {options.map(([option, label]) => (
          <Toggle key={option} pressed={value === option} onClick={() => onChange(value === option ? "" : option)}>
            {label}
          </Toggle>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-11 min-w-0 cursor-pointer rounded-lg border px-2 font-bold focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-brand-sky ${
        pressed ? "border-brand-navy bg-brand-navy text-white" : "border-transparent bg-[#f1f3f7] text-ink hover:bg-brand-sky-pale"
      }`}
    >
      {children}
    </button>
  );
}

/** 필수 칸은 이름과 테두리 색을 다르게 한다. */
const requiredInputs =
  "[&_input]:border-[#8fcbe6] [&_input]:bg-[#eef8fd] [&_input[aria-invalid=true]]:border-red-500 [&_input[aria-invalid=true]]:bg-red-50";

export function Field({
  label,
  required,
  error,
  className = "",
  /** 안에 목록처럼 눌리는 것이 있으면 label 대신 div 를 쓴다. */
  group,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  group?: boolean;
  children: React.ReactNode;
}) {
  const Wrapper = group ? "div" : "label";
  return (
    <Wrapper className={`block min-w-0 ${required ? requiredInputs : ""} ${className}`}>
      <span className={`mb-1 block text-[12.5px] ${required ? "font-extrabold text-[#0b6f9f]" : "font-semibold text-muted"}`}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-[14px] text-red-600">
            *
          </span>
        )}
      </span>
      {children}
      {error && <span className="mt-1 block text-[12px] text-red-700">{error}</span>}
    </Wrapper>
  );
}

/** 비어 있으면 한 줄이고, 내용이 늘면 따라 커지는 글 칸 */
export function GrowingTextarea({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const text = "col-start-1 row-start-1 min-w-0 text-[14px] leading-[1.55] break-words whitespace-pre-wrap";
  return (
    <div className="grid">
      <textarea
        className={`${textareaClass} ${text} resize-none overflow-hidden`}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {/* 같은 글을 보이지 않게 겹쳐 두어 높이를 맞춘다. */}
      <div aria-hidden="true" className={`${text} invisible border border-transparent px-3 py-2.5`}>
        {value + " "}
      </div>
    </div>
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
