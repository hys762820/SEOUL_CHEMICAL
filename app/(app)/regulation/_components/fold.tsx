"use client";

// 오른쪽 상세의 접는 칸(2026-12-12): "판 비교 보기 ▾"를 누르면 그 아래에 내용(children, 서버에서 그린 그대로)이 펼쳐지고 "판 비교 접기 ▴"로 바뀐다.
// 단추 모양은 요약 카드의 "+N" 단추와 같다. 기본은 닫힘, defaultOpen 은 메일 링크로 지난 판을 열 때만.

import { useState, type ReactNode } from "react";

export function Fold({ label, defaultOpen = false, children }: { label: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-block rounded bg-brand-sky-pale px-2 py-0.5 text-body leading-snug font-semibold text-brand-navy hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky"
      >
        {label} {open ? "접기" : "보기"} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {open && <div className="mt-2 mb-4 border-l-2 border-line pl-3">{children}</div>}
    </div>
  );
}
