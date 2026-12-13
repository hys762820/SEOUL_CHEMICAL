"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// 규제 화면 검색창(2026-12-08, 61단계). 목록이 있는 탭마다 목록 바로 위 같은 자리·같은 모양(search-row.tsx).
// - 글자를 칠 때마다 서버에 묻지 않는다: 엔터를 누르거나, 입력을 멈추고 0.3초 뒤에 주소(?q=)를 바꾼다.
// - 한글을 조합하는 동안(IME)은 적용하지 않는다(조합이 끝난 뒤 0.3초).
// - 주소는 서버가 만든 "검색어만 뺀 주소"(baseHref, view.ts viewHref: 쪽·고른 줄은 처음으로)에 q 만 붙인다.
// - 오른쪽 ✕ 는 글자를 지우고 바로 검색을 푼다.

const DELAY_MS = 300;
const MAX_LEN = 50; // view.ts parseView 와 같은 길이

export function SearchBox({ value, baseHref }: { value: string; baseHref: string }) {
  const router = useRouter();
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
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
    const q = raw.trim().slice(0, MAX_LEN);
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

  return (
    <div className="relative w-full">
      <input
        ref={input}
        type="search"
        value={text}
        maxLength={MAX_LEN}
        placeholder="품목, 법령, 나라, 단어로 찾기"
        aria-label="품목, 법령, 나라, 단어로 찾기"
        enterKeyHint="search"
        onChange={(e) => {
          setText(e.target.value);
          if (!composing.current) later(e.target.value);
        }}
        onCompositionStart={() => {
          composing.current = true;
          if (timer.current) clearTimeout(timer.current);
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
          if (e.key === "Escape" && text && !e.nativeEvent.isComposing && !composing.current) {
            e.preventDefault();
            setText("");
            apply("");
          }
        }}
        className="w-full rounded-md border border-line bg-white py-1.5 pr-10 pl-3 text-body text-ink outline-none placeholder:text-muted focus:border-brand-sky [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="검색어 지우기"
          title="검색어 지우기"
          onClick={() => {
            setText("");
            apply("");
            input.current?.focus({ preventScroll: true });
          }}
          className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 place-items-center rounded focus-visible:outline-2 focus-visible:outline-brand-sky text-body leading-none text-muted hover:text-ink"
        >
          ×
        </button>
      )}
    </div>
  );
}
