"use client";

// 접수 화면의 입력 칸 모양

import { useRef, useState } from "react";
import { formatPhone, parseDateInput, phoneDigits } from "../_lib/format";
import { Combo } from "./combo";

/** 채워 넣는 블록 모양의 칸 */
const blockClass =
  "w-full rounded-lg border border-transparent bg-[#f1f3f7] px-3 text-ink placeholder:text-faint focus-visible:border-brand-sky focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-brand-sky aria-invalid:border-red-500 aria-invalid:bg-red-50";
export const inputClass = `${blockClass} h-11`;
export const textareaClass = `${blockClass} py-2.5`;

/**
 * 접수및견적의 모든 버튼은 같은 규격(높이 40px, 글자 13.5px 굵게)을 쓴다. 색만 세 가지다.
 * primary: 가장 중요한 동작(저장 등), secondary: 그다음 동작, plain: 나머지.
 */
const buttonBase =
  "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-4 text-[13.5px] font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";
export const buttonClass = `${buttonBase} border-line bg-white text-ink hover:bg-brand-sky-pale hover:text-brand-navy`;
export const secondaryButtonClass = `${buttonBase} border-brand-navy bg-white text-brand-navy hover:bg-brand-sky-pale`;
export const primaryButtonClass = `${buttonBase} border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover`;

/**
 * 예외: 눈에 덜 띄어야 하는 곳만 쓰는 작은 버튼(높이 32px, 글자 12.5px). 2026-12-03 담당자 요청.
 * 쓰는 곳: 이력관리 목록 위 도구 줄('선택'과 고른 뒤의 동작), 견적서 기본값의 직인 버튼(이미지 고르기·지우기),
 *   이력관리 위 불러오기·내보내기, 접수 상세 위 엑셀·견적서 내려받기·수정·취소·수정 저장(2026-12-05 담당자 요청, '이력관리 목록' 버튼과 같은 크기).
 */
const smallBase =
  "inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 text-[12.5px] font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";
export const smallButtonClass = `${smallBase} border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy`;
export const smallPrimaryButtonClass = `${smallBase} border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover`;
export const smallSecondaryButtonClass = `${smallBase} border-brand-navy bg-white text-brand-navy hover:bg-brand-sky-pale`;

/**
 * 화면 제목 줄·도구 줄 버튼(높이 35px, 글자 13.75px). 이력관리 화면(1.1배)의 작은 버튼이 실제로 보이는 크기와 같다.
 * 2026-12-05 담당자 요청: 접수·견적서·접수 상세·불러오기 화면의 위쪽 버튼을 이력관리 위 버튼과 같은 크기로.
 * (이력관리 목록 화면 안에서는 화면이 1.1배라 small* 를 그대로 쓴다)
 */
const headBase =
  "inline-flex h-[35px] cursor-pointer items-center justify-center gap-1 rounded-[9px] border px-[11px] text-[13.75px] font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";
export const headButtonClass = `${headBase} border-line bg-white text-muted hover:bg-brand-sky-pale hover:text-brand-navy`;
export const headPrimaryButtonClass = `${headBase} border-brand-navy bg-brand-navy text-white hover:bg-brand-navy-hover`;
export const headSecondaryButtonClass = `${headBase} border-brand-navy bg-white text-brand-navy hover:bg-brand-sky-pale`;
/** 이력관리 '선택'처럼 늘 보이지만 눈에 띄지 않아야 하는 버튼(높이 28px, 글자 12px) */
export const tinyButtonClass =
  "inline-flex h-7 cursor-pointer items-center justify-center rounded-md border border-line bg-white px-2 text-[12px] font-bold whitespace-nowrap text-muted hover:bg-brand-sky-pale hover:text-brand-navy focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky disabled:cursor-default disabled:opacity-50";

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
  hl,
  strong,
  children,
}: {
  label: string;
  /** 필수는 아니지만 중요한 칸: 이름을 굵게(진한 글자) */
  strong?: boolean;
  required?: boolean;
  error?: string;
  className?: string;
  group?: boolean;
  /** 이 칸이 견적서 미리보기의 어느 칸에 들어가는지(EstimateDocument 의 highlight 이름, 띄어 써서 여러 개) */
  hl?: string;
  children: React.ReactNode;
}) {
  const Wrapper = group ? "div" : "label";
  return (
    <Wrapper data-hl={hl} className={`block min-w-0 ${required ? requiredInputs : ""} ${className}`}>
      <span className={`mb-1 block text-[12.5px] ${required ? "font-extrabold text-[#0b6f9f]" : strong ? "font-extrabold text-ink" : "font-semibold text-muted"}`}>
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
        {/* 직접 적거나, 칸 오른쪽의 달력 버튼으로 고른다. */}
        <span className="relative block">
          <input
            className={`${inputClass} pr-12`}
            value={value}
            placeholder="2026-11-26"
            inputMode="numeric"
            aria-invalid={Boolean(error)}
            onChange={(e) => onChange(e.target.value)}
            // 칸을 벗어나면 YYYY-MM-DD 로 맞춘다. 날짜가 아니면 그대로 두고 저장할 때 알린다.
            onBlur={() => onChange(parseDateInput(value) ?? value)}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${label} 달력에서 고르기`}
            title="달력에서 고르기"
            className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-white hover:text-brand-navy"
            onClick={(e) => {
              e.preventDefault();
              picker.current?.showPicker();
            }}
          >
            <svg viewBox="0 0 20 20" aria-hidden className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
              <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
              <path d="M3 8.5h14M7 2.5v4M13 2.5v4" strokeLinecap="round" />
            </svg>
          </button>
          <input
            ref={picker}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 size-0 opacity-0"
            value={parseDateInput(value) ?? ""}
            onChange={(e) => onChange(e.target.value)}
          />
        </span>
      </Field>
    </div>
  );
}

/** "지상 2곳", "지상 5곳 이상", "지하" 같은 글을 나눈다. 모르는 글이면 kind 가 비어 있다. */
export function readFloor(value: string): { kind: "지상" | "지하" | ""; count: string; more: boolean } {
  const found = /^\s*(지상|지하)\s*(\d+)?\s*곳?\s*(이상)?\s*$/.exec(value);
  if (!found) return { kind: "", count: "", more: false };
  return { kind: found[1] as "지상" | "지하", count: found[2] ?? "", more: Boolean(found[3]) };
}

function writeFloor(kind: string, count: string, more: boolean): string {
  if (!kind) return "";
  return count ? `${kind} ${count}곳${more ? " 이상" : ""}` : kind;
}

/** 하차 지점 수 목록. 직접 적어도 된다(숫자만 읽는다). */
const POINT_OPTIONS = ["1곳", "2곳", "3곳", "4곳", "5곳 이상"];

/** 마지막에 적은 숫자. '3곳'을 고른 뒤 7을 이어 치면 7로 읽는다. */
const lastNumber = (text: string) => /(\d+)\D*$/.exec(text)?.[1] ?? "";

const pointText = (count: string, more: boolean) => (count ? `${count}곳${more ? " 이상" : ""}` : "");

/**
 * 지상/지하를 고르고, 하차 지점 수를 목록에서 고르거나 직접 적는다.
 * 저장 값은 원본 파일과 같은 "지상 2곳", "지상 5곳 이상", "지하" 모양이다.
 */
export function FloorField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const floor = readFloor(value);
  // 원본 파일에서 읽지 못한 글은 그대로 보여 주고, 새로 고르면 바뀐다.
  const unknown = value.trim() !== "" && !floor.kind;
  // 적는 동안의 글은 따로 두어 '1곳'처럼 바뀌며 커서가 튀지 않게 한다. 바깥 값이 바뀌면 맞춘다.
  const [text, setText] = useState(pointText(floor.count, floor.more));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    const next = readFloor(value);
    if (next.count !== lastNumber(text) || next.more !== /이상/.test(text)) setText(pointText(next.count, next.more));
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-[12.5px] font-semibold text-muted">지상/지하 · 하차 지점 수</legend>
      <div className="grid grid-cols-2 gap-2 min-[560px]:grid-cols-[1fr_1fr_minmax(0,1.3fr)]">
        {(["지상", "지하"] as const).map((kind) => (
          <Toggle key={kind} pressed={floor.kind === kind} onClick={() => onChange(floor.kind === kind ? "" : writeFloor(kind, floor.count, floor.more))}>
            {kind}
          </Toggle>
        ))}
        <div className="col-span-2 min-[560px]:col-span-1">
          <Combo
            label="하차 지점 수"
            placeholder="하차 지점 수"
            value={text}
            options={POINT_OPTIONS}
            onChange={(next) => {
              setText(next);
              const count = lastNumber(next).slice(0, 3);
              onChange(writeFloor(floor.kind || "지상", count, /이상/.test(next)));
            }}
          />
        </div>
      </div>
      {unknown && <p className="mt-1 text-[12px] text-[#7a5200]">원본 값: {value}</p>}
    </fieldset>
  );
}
