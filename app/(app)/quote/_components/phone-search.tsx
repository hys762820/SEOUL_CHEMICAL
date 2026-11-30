"use client";

// 전화번호를 입력하면 아래에 거래처 후보를 보여 주는 칸. 방향키와 Enter 로 고른다.

import { useRef, useState } from "react";
import { searchCustomersAction } from "../_lib/actions";
import type { CustomerMatch, PhoneType } from "../_lib/db";
import { phoneDigits } from "../_lib/format";
import { Field, formatPhoneInput, inputClass } from "./fields";

export const PHONE_TYPE_LABEL: Record<PhoneType, string> = { office: "사무실", mobile: "핸드폰", fax: "팩스" };

export function PhoneSearch({
  value,
  onChange,
  onPick,
  onNew,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (match: CustomerMatch) => void;
  onNew: () => void;
}) {
  const [matches, setMatches] = useState<CustomerMatch[] | null>(null);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);

  // 마지막 줄은 언제나 '신규 거래처로 등록'이다.
  const count = (matches?.length ?? 0) + 1;
  const showList = open && matches !== null;

  function change(next: string) {
    onChange(next);
    setMessage("");
    setMatches(null);
    clearTimeout(timer.current);
    const request = ++latest.current;
    if (phoneDigits(next).length < 4) return;

    timer.current = setTimeout(async () => {
      try {
        const result = await searchCustomersAction(next);
        // 그 사이에 번호를 더 입력했으면 늦게 온 결과는 버린다.
        if (request !== latest.current) return;
        if (!result.ok) return setMessage(result.message);
        setMatches(result.matches);
        setActive(0);
        setOpen(true);
      } catch {
        if (request === latest.current) setMessage("검색 요청에 실패했습니다.");
      }
    }, 250);
  }

  function choose(index: number) {
    setOpen(false);
    const match = matches?.[index];
    if (match) onPick(match);
    else onNew();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!showList) {
      if (e.key === "ArrowDown" && matches) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : count - 1)) % count);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const optionClass = (index: number) =>
    `cursor-pointer px-3 py-2 ${index === active ? "bg-brand-sky-pale" : ""}`;

  return (
    <div className="relative">
      <Field label="전화번호로 거래처 찾기">
        <input
          className={inputClass}
          value={value}
          placeholder="4자리 이상 입력 (사무실·핸드폰·팩스)"
          type="tel"
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls="quote-customer-options"
          aria-activedescendant={showList ? `quote-customer-option-${active}` : undefined}
          onChange={(e) => change(formatPhoneInput(e.target))}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
        />
      </Field>
      {message && (
        <p role="alert" className="mt-1 text-[12px] text-red-700">
          {message}
        </p>
      )}
      {showList && (
        <ul
          id="quote-customer-options"
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-line bg-white shadow-lg"
        >
          {matches.map((match, index) => (
            <li
              key={match.customerId}
              id={`quote-customer-option-${index}`}
              role="option"
              aria-selected={index === active}
              className={optionClass(index)}
              // 입력 칸의 blur 보다 먼저 처리한다.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(index);
              }}
              onMouseEnter={() => setActive(index)}
            >
              <span className="font-bold">{match.name}</span>
              {match.region && <span className="text-muted"> · {match.region}</span>}
              <span className="block text-[12px] text-faint">
                {PHONE_TYPE_LABEL[match.phoneType]} {match.phone} · 최근 접수 {match.lastReceiptDate ?? "없음"}
              </span>
            </li>
          ))}
          <li
            id={`quote-customer-option-${count - 1}`}
            role="option"
            aria-selected={active === count - 1}
            className={`${optionClass(count - 1)} border-t border-line font-semibold text-brand-navy`}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(count - 1);
            }}
            onMouseEnter={() => setActive(count - 1)}
          >
            + 신규 거래처로 등록
          </li>
        </ul>
      )}
    </div>
  );
}
