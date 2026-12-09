"use client";

// 전화번호를 입력하면 아래에 거래처 후보를 보여 주는 칸. 방향키와 Enter 로 고른다.
// 저장된 거래처에 없는 번호를 끝까지 입력하면 외부 서비스에서 찾은 후보를 보여 준다(2026-12-07: 아파트뿐 아니라 기업도).
//   공동주택 공공자료(관리사무소 전화 · 팩스) → 지도(카카오맵 · 구글 지도, 번호가 정확히 같은 곳) → 없으면 AI 웹 검색. 후보마다 찾은 곳을 표시하고, 직원이 골라야 채워진다.

import { useRef, useState } from "react";
import type { CandidateSource, PhoneCandidate } from "../_adapters/phone-lookup/types";
import type { SourceState } from "../_lib/rank-candidates";
import { searchCustomersAction } from "../_lib/actions";
import type { CustomerMatch, PhoneType } from "../_lib/db";
import { isFullPhone, phoneDigits } from "../_lib/format";
import { Field, formatPhoneInput, inputClass } from "./fields";

export const PHONE_TYPE_LABEL: Record<PhoneType, string> = { office: "사무실", mobile: "핸드폰", fax: "팩스" };

type Lookup = { candidates: PhoneCandidate[]; isSample: boolean; sources?: { apt?: SourceState; dart?: SourceState; map: SourceState; ai: SourceState } };

/** 후보를 찾은 곳 표시 */
const SOURCE_TAG: Record<CandidateSource, { label: string; className: string }> = {
  apt: { label: "공동주택 공공자료", className: "border-[#9fd6b4] bg-[#eafaf0] text-[#1d6b3a]" },
  dart: { label: "기업 공시(DART)", className: "border-[#c7c2f0] bg-[#f1effd] text-[#4433a0]" },
  kakao: { label: "카카오맵", className: "border-[#e5c800] bg-[#fff9cc] text-[#5c4b00]" },
  google: { label: "구글 지도", className: "border-[#bcd3f5] bg-[#eef4fd] text-[#1f4f9a]" },
  ai: { label: "AI 후보 · 확인 필요", className: "border-[#e0a100] bg-[#fff7e0] text-[#7a5200]" },
};

/** 후보를 못 찾았을 때 이유 */
function emptyMessage(lookup: Lookup, digits: string): { text: string; tone: "warn" | "bad" } {
  if (lookup.isSample) return { text: "번호 조회 미연결: 서버에 지도(KAKAO_REST_KEY · QUOTE_GOOGLE_PLACES_KEY)와 AI(ANTHROPIC_API_KEY) 키가 없습니다. 직접 입력해 주세요.", tone: "warn" };
  if (digits.startsWith("010")) return { text: "휴대폰 번호는 지도에 없어(개인정보) 거래처명을 찾지 못했습니다. 직접 입력해 주세요.", tone: "bad" };
  const tried = [lookup.sources?.map !== "off" && "지도", lookup.sources?.ai !== "off" && "AI 웹 검색"].filter(Boolean).join("와 ");
  return { text: `${tried || "외부 검색"}에서 이 번호를 쓰는 곳을 찾지 못했습니다. 직접 입력해 주세요.`, tone: "bad" };
}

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
  /** 저장된 거래처(DB)를 찾는 중 */
  const [searching, setSearching] = useState(false);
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
          <span className={`mr-1.5 rounded border px-1.5 py-0.5 text-[11px] font-bold ${SOURCE_TAG[candidate.source ?? "ai"].className}`}>
            {SOURCE_TAG[candidate.source ?? "ai"].label}
          </span>
          <span className="font-bold">{candidate.name}</span>
          {candidate.category && <span className="text-[12px] text-muted"> · {candidate.category}</span>}
          <span className="block text-[12px] text-faint">
            {[candidate.sido, candidate.sigungu, candidate.addressDetail].filter(Boolean).join(" ")}
            {candidate.source === "ai" && candidate.sourceUrl && ` · 출처 ${candidate.sourceUrl.split("/")[2] ?? ""}`}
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
  const showList = open && (matches !== null || searching);
  // 후보 수가 바뀌어도 목록 밖을 가리키지 않게 한다.
  const current = Math.min(active, options.length - 1);

  function change(next: string) {
    onChange(next);
    search(next, false);
  }

  /**
   * 저장된 거래처(DB)에서 찾고, 없고 번호가 끝까지 들어왔으면 바깥(공공자료 · 지도 · AI 웹 검색)에 묻는다.
   * now = true(Enter)면 기다리지 않고 바로 찾는다. 2026-12-09 담당자 요청: Enter 를 누르면 '신규 거래처'로 넘어가지 않고 먼저 찾아 본다.
   */
  function search(next: string, now: boolean) {
    setMessage("");
    setMatches(null);
    setLookup(null);
    setLookingUp(false);
    setSearching(false);
    clearTimeout(timer.current);
    running.current?.abort();
    const request = ++latest.current;
    const digits = phoneDigits(next);
    if (digits.length < 4) return;
    setSearching(true);

    timer.current = setTimeout(
      async () => {
        try {
          const result = await searchCustomersAction(next);
          // 그 사이에 번호를 더 입력했으면 늦게 온 결과는 버린다.
          if (request !== latest.current) return;
          setSearching(false);
          if (!result.ok) return setMessage(result.message);
          setMatches(result.matches);
          setActive(0);
          setOpen(true);
          if (result.matches.length > 0 || !isFullPhone(digits)) return;

          // 번호를 더 입력할 수 있으니 잠시 기다린 뒤 바깥에 묻는다(Enter 면 바로).
          setLookingUp(true);
          timer.current = setTimeout(
            async () => {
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
                if (request === latest.current) setMessage("거래처명을 찾지 못했습니다. 직접 입력해 주세요.");
              } finally {
                if (request === latest.current) setLookingUp(false);
              }
            },
            now ? 0 : 600,
          );
        } catch {
          if (request === latest.current) {
            setSearching(false);
            setMessage("검색 요청에 실패했습니다.");
          }
        }
      },
      now ? 0 : 250,
    );
  }

  function choose(index: number) {
    setOpen(false);
    options[index]?.run();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!showList) {
      if (e.key === "ArrowDown" && matches) setOpen(true);
      // 목록이 아직 없을 때 Enter: 바로 찾는다(저장된 거래처 → 공공자료 · 지도 · AI)
      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
        e.preventDefault();
        if (phoneDigits(value).length < 4) return setMessage("4자리 이상 입력하세요.");
        if (!searching && !lookingUp) search(value, true);
        setOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // 아직 찾는 중이거나 바깥 검색 전이면 고르지 않고 먼저 찾는다(Enter 로 '신규 거래처'가 골라지지 않게)
      if (searching || lookingUp) return;
      const digits = phoneDigits(value);
      if (matches !== null && matches.length === 0 && lookup === null) {
        if (!isFullPhone(digits)) return setMessage("번호를 끝까지 입력하면 공공자료 · 지도 · AI 로도 찾아 봅니다.");
        return search(value, true);
      }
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
          {searching && (
            <p aria-live="polite" className="border-b border-line px-3 py-2 text-[12.5px] text-muted">
              저장된 거래처에서 찾는 중…
            </p>
          )}
          {lookingUp && (
            <p aria-live="polite" className="border-b border-line px-3 py-2 text-[12.5px] text-muted">
              저장된 거래처에 없는 번호입니다. 공공자료 · 지도에서 찾는 중(없으면 AI 웹 검색이라 조금 걸립니다)
            </p>
          )}
          {lookup && lookup.candidates.length === 0 && (
            <p
              aria-live="polite"
              className={`border-b border-line px-3 py-2 text-[12.5px] ${emptyMessage(lookup, phoneDigits(value)).tone === "warn" ? "bg-[#fff7e0] font-bold text-[#7a5200]" : "bg-[#fdf1f0] font-semibold text-[#c0453b]"}`}
            >
              {emptyMessage(lookup, phoneDigits(value)).text}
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
