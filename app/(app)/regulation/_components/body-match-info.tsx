"use client";

// 해외 규제 탭 관련 품목 칸의 (i)(중국 2곳 본문 검색, 20-2단계. 베트남 제목 규제 단어, 2026-12-04: titleOnly, 앞뒤 문장 대신 제목). 마우스를 올리거나 누르면(키보드 Enter·Space 포함) 상자, Esc·바깥 누르면 닫힘.
// - rule(규제 단어로만 걸림): 안내 문장 + 걸린 단어(한국어 뜻) + 앞뒤 문장
// - name(본문에서 품목 이름을 찾음): "본문에서 찾음" + 이름 + 앞뒤 문장
// 모양·동작은 "적용 여부" (i)(applies-info.tsx)와 같다.

import { useEffect, useId, useRef, useState } from "react";
import { popPosition, usePopSide } from "./pop-side";

type Hit = { word: string; ko: string | null; snippet: string };

export function BodyMatchInfo({
  kind,
  hits,
  lang = "zh",
  titleOnly = false,
}: {
  kind: "name" | "rule";
  hits: Hit[];
  lang?: string; // 앞뒤 문장(베트남은 제목) 언어
  titleOnly?: boolean; // 제목만 보고 잡음(베트남)
}) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const pop = usePopSide(box, 300); // (i) 오른쪽 옆, 자리가 모자라면 왼쪽 옆(휴대폰 폭은 아래)
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      setPinned(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const first = hits[0];
  return (
    <span
      ref={box}
      className="relative inline-flex h-[1lh] items-center align-top"
      onMouseEnter={() => {
        pop.measure();
        setOpen(true);
      }}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={kind === "rule" ? "관련 품목 확인 필요 설명" : "본문에서 찾은 품목 설명"}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          const next = !(open && pinned);
          if (next) pop.measure();
          setOpen(next);
          setPinned(next);
        }}
        className="ml-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-faint text-[10px] leading-none font-bold text-ink hover:border-brand-navy hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        <span aria-hidden className="flex flex-col items-center gap-px">
          <span className="block h-[2px] w-[2px] rounded-full bg-current" />
          <span className="block h-[5px] w-[2px] rounded-[1px] bg-current" />
        </span>
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          className={`absolute z-20 block w-[300px] ${popPosition(pop.side)} rounded-lg border border-line bg-white p-2.5 text-left text-[12px] font-normal whitespace-normal text-ink shadow-md`}
        >
          {kind === "rule" ? (
            <span className="block">
              {titleOnly ? "제목에" : "제목·본문에"} 우리 품목 이름은 없고 &apos;{first ? `${first.word}${first.ko ? `(${first.ko})` : ""}` : "규제 단어"}&apos; 같은
              규제 단어가 있어 보여 줍니다. 관련 품목은 원문에서 확인해 주세요.
            </span>
          ) : (
            <span className="block font-semibold text-brand-navy">본문에서 찾음</span>
          )}
          {hits.map((h) => (
            <span key={h.word} className="mt-1.5 block border-t border-line pt-1.5">
              <span className="block font-semibold">
                {h.word}
                {h.ko ? ` · ${h.ko}` : ""}
              </span>
              {h.snippet && (
                <span lang={lang} className="block break-words">
                  {h.snippet}
                </span>
              )}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
