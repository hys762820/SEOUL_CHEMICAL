"use client";

// 팀 공용 검색칸(2026-12-13 검색칸 통일). 모양은 하나: 왼쪽 돋보기 · 입력 · 값이 있으면 오른쪽 ✕.
// - 높이 32px(큰 칸 40px), 모서리 8px, 흰 바탕, 누르면 하늘색 테두리. 브라우저 기본 ✕는 숨긴다.
// - ✕나 Esc는 글자를 지우고 바로 검색을 푼다.
// - 안내 글은 실제로 찾는 항목만 "○○·○○ 찾기".
// 찾는 방식은 자료가 있는 곳에 따라 둘:
// - ServerSearchField: 서버(DB)에 다시 묻는 곳. 입력을 멈추고 0.3초 뒤나 Enter에 주소(?q=)를 바꾼다.
//   한글을 조합하는 중에도 멈추면 0.3초 뒤에 찾는다(마지막 글자가 조합 중으로 남아 찾지 않던 문제, 2026-12-13 PR 검토). 주소는 부르는 화면이 만든 "검색어만 뺀 주소"(baseHref, 쪽은 처음으로)에 q 만 붙인다.
//   (규제 search-box.tsx 2026-12-08의 동작을 그대로 옮김)
// - SearchField: 이미 받은 목록을 거르는 곳. 치는 대로 onChange를 부르고 주소에는 남기지 않는다.
// 기상 탭은 아직 적용하지 않았다(추후).

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Size = "md" | "lg";

const BOX = "relative inline-flex items-center";
/** 부르는 쪽이 폭(w-…)을 주면 그 폭, 안 주면 줄 끝까지. 늘 w-full을 붙이면 Tailwind 순서상 w-full이 이겨 w-56 등이 무시됐다(2026-12-13) */
const boxClass = (className: string) => `${BOX} ${/(^|\s)w-/.test(className) ? "" : "w-full"} ${className}`;
const INPUT_BASE =
  "w-full min-w-0 rounded-lg border pr-8 pl-8 text-body outline-none placeholder:text-faint focus:border-brand-sky focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sky [&::-webkit-search-cancel-button]:hidden";
const SIZE: Record<Size, string> = { md: "h-8", lg: "h-10" };
/** 조건이 걸린 칸을 눈에 띄게(견적 이력: 같은 줄의 다른 거르기 칸과 맞춘 담당자 설계) */
const LOOK = { normal: "border-line bg-white text-ink", highlight: "border-brand-navy bg-brand-sky-pale font-bold text-brand-navy" };

function inputClass(size: Size, highlight: boolean) {
  return `${INPUT_BASE} ${SIZE[size]} ${highlight ? LOOK.highlight : LOOK.normal}`;
}

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-faint"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function ClearButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="검색어 지우기"
      title="검색어 지우기"
      onClick={onClick}
      className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted hover:bg-[#eef1f5] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

const DELAY_MS = 300;

/** 서버에서 찾는 검색칸. value: 지금 주소의 q, baseHref: q와 쪽 번호를 뺀 주소 */
export function ServerSearchField({
  value,
  baseHref,
  placeholder,
  maxLength = 50,
  size = "md",
  className = "",
}: {
  value: string;
  baseHref: string;
  placeholder: string;
  maxLength?: number;
  size?: Size;
  className?: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(value);
  const composing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [own, setOwn] = useState(value.trim()); // 마지막으로 이 칸이 주소에 넣은(또는 주소에서 받은) 검색어. 같은 값이면 다시 넣지 않음
  const [prev, setPrev] = useState(value);

  // 주소의 검색어가 바깥에서 바뀌면(뒤로 가기, 결과 줄의 ✕ 등) 칸 글자도 맞춘다.
  // 이 칸이 넣은 값이 돌아온 것이면 그대로 둔다(그 사이에 더 친 글자를 지우지 않게, 커서도 그대로)
  if (value !== prev) {
    setPrev(value);
    if (value.trim() !== own) {
      setText(value);
      setOwn(value.trim());
    }
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const apply = (raw: string) => {
    if (timer.current) clearTimeout(timer.current);
    const q = raw.trim().slice(0, maxLength);
    if (q === own) return;
    setOwn(q);
    const url = new URL(baseHref, window.location.origin);
    if (q) url.searchParams.set("q", q);
    router.push(`${url.pathname}${url.search.replace(/%2C/g, ",")}`, { scroll: false });
  };

  const later = (raw: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(raw), DELAY_MS);
  };

  const clear = () => {
    setText("");
    apply("");
  };

  return (
    <span className={boxClass(className)}>
      <SearchIcon />
      <input
        type="search"
        value={text}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        onChange={(e) => {
          setText(e.target.value);
          later(e.target.value);
        }}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(e) => {
          composing.current = false;
          later(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          // 조합 중 엔터는 글자 확정이라 넘긴다
          if (e.key === "Enter" && !e.nativeEvent.isComposing && !composing.current) {
            e.preventDefault();
            apply(e.currentTarget.value);
          }
          // 조합 중 Esc는 조합 취소라 넘긴다(규제 2026-12-13 develop 변경과 같게)
          if (e.key === "Escape" && text && !e.nativeEvent.isComposing && !composing.current) {
            e.preventDefault();
            clear();
          }
        }}
        className={inputClass(size, false)}
      />
      {text && <ClearButton onClick={clear} />}
    </span>
  );
}

/**
 * 화면에서 거르는 검색칸. onChange(값, 조합중): 조합 중에도 글자는 넘기며, 서버에 묻는 일처럼 기다려야 하는 곳은
 * 두 번째 값이 true인 동안 미루면 된다(견적 이력).
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  size = "md",
  highlight = false,
  title,
  className = "",
}: {
  value: string;
  onChange: (value: string, composing: boolean) => void;
  placeholder: string;
  /** 안내 글과 다른 이름이 필요할 때만 */
  ariaLabel?: string;
  size?: Size;
  highlight?: boolean;
  title?: string;
  className?: string;
}) {
  const composing = useRef(false);
  return (
    <span className={boxClass(className)} title={title}>
      <SearchIcon />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        enterKeyHint="search"
        onChange={(e) => onChange(e.target.value, composing.current)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(e) => {
          composing.current = false;
          onChange(e.currentTarget.value, false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            e.stopPropagation(); // 창 안의 칸이면 Esc가 창까지 닫지 않게(먼저 글자만 지움)
            onChange("", false);
          }
        }}
        className={inputClass(size, highlight)}
      />
      {value && <ClearButton onClick={() => onChange("", false)} />}
    </span>
  );
}
