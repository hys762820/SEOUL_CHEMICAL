"use client";

// 규제 화면 맨 아래 출처 한 줄(모든 탭 공통, site-sources.tsx 가 쓴다). 2026-12-03 국내·해외 출처를 하나로 합침.
//   출처 링크·가공 안내(credits)와 상세 이용조건(children)을 모두 접는다.
// 버튼(aria-expanded)을 누르면 국내·해외 묶음(children)을 펼치고 다시 누르면 접는다. 키보드(Enter·Space)로도 열린다. 휴대폰 폭에서는 자연스럽게 줄바꿈.

import { useId, useState, type ReactNode } from "react";

export function SourceToggle({ children, credits }: { children: ReactNode; credits: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <footer className="mt-6 border-t border-line-soft pt-3 text-[12px] leading-relaxed text-ink" aria-label="출처와 라이선스">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="rounded px-1 font-semibold text-brand-navy hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          출처·라이선스 {open ? "접기 ▴" : "보기 ▾"}
        </button>
        <span>제목은 AI를 사용한 번역입니다.</span>
      </p>
      <div id={id} hidden={!open} className="mt-2 space-y-2 text-[11.5px]">
        {credits}
        {children}
      </div>
    </footer>
  );
}
