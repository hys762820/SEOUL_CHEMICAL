"use client";

// 전화번호를 입력하면 아래에 거래처 후보를 보여 주는 칸. 방향키와 Enter 로 고른다.
// 저장된 거래처에 없는 번호를 끝까지 입력하면 외부 서비스에서 찾은 후보를 보여 준다.

import { useRef, useState } from "react";
import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { searchCustomersAction } from "../_lib/actions";
import type { CustomerMatch, PhoneType } from "../_lib/db";
import { isFullPhone, phoneDigits } from "../_lib/format";
import { Field, formatPhoneInput, inputClass } from "./fields";

export const PHONE_TYPE_LABEL: Record<PhoneType, string> = { office: "사무실", mobile: "핸드폰", fax: "팩스" };

type Lookup = { candidates: PhoneCandidate[]; isSample: boolean };

export function PhoneSearch({
  value,
  onChange,
  onPick,
  onNew,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (match: CustomerMatch) => void;
  /** 신규 거래처. 후보를 골랐으면 그 후보를 함께 넘긴다. */
  onNew: (candidate?: PhoneCandidate) => void;
}) {
  const [matches, setMatches] = useState<CustomerMatch[] | null>(null);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  const running = useRef<AbortController>(null);

  const options = [
    ...(matches ?? []).map((match) => ({
      key: `customer-${match.customerId}`,
      run: () => onPick(match),
      content: (
        <>
          <span className="font-bold">{match.name}</span>
          {match.region && <span className="text-muted"> · {match.region}</span>}
          <span className="block text-[12px] text-faint">
            {PHONE_TYPE_LABEL[match.phoneType]} {match.phone} · 최근 접수 {match.lastReceiptDate ?? "없음"}
          </span>
        </>
      ),
    })),
    ...(lookup?.candidates ?? []).map((candidate, index) => ({
      key: `candidate-${index}`,
      run: () => onNew(candidate),
      content: (
        <>
          <span className="mr-1.5 rounded border border-[#e0a100] bg-[#fff7e0] px-1.5 py-0.5 text-[11px] font-bold text-[#7a5200]">
            AI 후보 · 확인 필요
          </span>
          <span className="font-bold">{candidate.name}</span>
          <span className="block text-[12px] text-faint">
            {[candidate.sido, candidate.sigungu, candidate.addressDetail].filter(Boolean).join(" ")}
            {candidate.sourceUrl && ` · 출처 ${candidate.sourceUrl.split("/")[2] ?? ""}`}
          </span>
        </>
      ),
    })),
    {
      key: "new",
      run: () => onNew(),
      content: <span className="font-semibold text-brand-navy">+ 신규 거래처로 등록</span>,
    },
  ];
  const showList = open && matches !== null;
  // 후보 수가 바뀌어도 목록 밖을 가리키지 않게 한다.
  const current = Math.min(active, options.length - 1);

  function change(next: string) {
    onChange(next);
    setMessage("");
    setMatches(null);
    setLookup(null);
    setLookingUp(false);
    clearTimeout(timer.current);
    running.current?.abort();
    const request = ++latest.current;
    const digits = phoneDigits(next);
    if (digits.length < 4) return;

    timer.current = setTimeout(async () => {
      try {
        const result = await searchCustomersAction(next);
        // 그 사이에 번호를 더 입력했으면 늦게 온 결과는 버린다.
        if (request !== latest.current) return;
        if (!result.ok) return setMessage(result.message);
        setMatches(result.matches);
        setActive(0);
        setOpen(true);
        if (result.matches.length > 0 || !isFullPhone(digits)) return;

        // 번호를 더 입력할 수 있으니 잠시 기다린 뒤 외부 서비스에 묻는다.
        timer.current = setTimeout(async () => {
          setLookingUp(true);
          running.current = new AbortController();
          try {
            const response = await fetch("/quote/lookup", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ phone: digits }),
              signal: running.current.signal,
            });
            if (!response.ok) throw new Error();
            const found = (await response.json()) as Lookup;
            if (request !== latest.current) return;
            setLookup(found);
            setActive(0);
          } catch {
            if (request === latest.current) setMessage("아파트명을 찾지 못했습니다. 직접 입력해 주세요.");
          } finally {
            if (request === latest.current) setLookingUp(false);
          }
        }, 600);
      } catch {
        if (request === latest.current) setMessage("검색 요청에 실패했습니다.");
      }
    }, 250);
  }

  function choose(index: number) {
    setOpen(false);
    options[index]?.run();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!showList) {
      if (e.key === "ArrowDown" && matches) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      choose(current);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <Field label="전화번호로 거래처 찾기" strong>
        <input
          // 다른 입력 칸과 구분되게 연분홍 바탕으로 둔다(누르면 흰 바탕).
          className={inputClass.replace("bg-[#f1f3f7]", "bg-[#fdeef3]")}
          value={value}
          placeholder="4자리 이상 입력 (사무실·핸드폰·팩스)"
          type="tel"
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls="quote-customer-options"
          aria-activedescendant={showList ? `quote-customer-option-${current}` : undefined}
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
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-line bg-white shadow-lg">
          {lookingUp && (
            <p aria-live="polite" className="border-b border-line px-3 py-2 text-[12.5px] text-muted">
              저장된 거래처에 없는 번호입니다. AI로 아파트명을 찾는 중
            </p>
          )}
          {lookup && lookup.candidates.length === 0 && (
            <p aria-live="polite" className={`border-b border-line px-3 py-2 text-[12.5px] ${lookup.isSample ? "bg-[#fff7e0] font-bold text-[#7a5200]" : "bg-[#fdf1f0] font-semibold text-[#c0453b]"}`}>
              {lookup.isSample
                ? "AI 미연결: 서버에 ANTHROPIC_API_KEY가 없어 검색하지 못했습니다."
                : "AI 웹 검색에서도 이 번호를 쓰는 곳을 찾지 못했습니다. 직접 입력해 주세요."}
            </p>
          )}
          <ul id="quote-customer-options" role="listbox" className="max-h-72 overflow-y-auto">
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`quote-customer-option-${index}`}
                role="option"
                aria-selected={index === current}
                className={`cursor-pointer border-t border-line-soft px-3 py-2 first:border-t-0 ${index === current ? "bg-brand-sky-pale" : ""}`}
                // 입력 칸의 blur 보다 먼저 처리한다.
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(index);
                }}
                onMouseEnter={() => setActive(index)}
              >
                {option.content}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
