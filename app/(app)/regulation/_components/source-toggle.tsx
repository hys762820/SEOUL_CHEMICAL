"use client";

// 규제 화면 맨 아래 출처 한 줄(모든 탭 공통, site-sources.tsx 가 쓴다). 2026-12-03 국내·해외 출처를 하나로 합침.
//   "출처: 한국·각 나라 정부 공식 사이트 · 해외 제목은 AI 번역(원자료 가공) · [출처·라이선스 보기 ▾]"
//   그 아래 "이 화면의 정보는 참고용이며 법적 효력이 없습니다. …"는 접지 않고 늘 보인다.
// 버튼(aria-expanded)을 누르면 국내·해외 묶음(children)을 펼치고 다시 누르면 접는다. 키보드(Enter·Space)로도 열린다. 휴대폰 폭에서는 자연스럽게 줄바꿈.

import { useId, useState, type ReactNode } from "react";

export function SourceToggle({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <footer className="mt-6 border-t border-line-soft pt-3 text-[12px] leading-relaxed text-ink" aria-label="출처와 라이선스">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span>출처: 한국·각 나라 정부 공식 사이트</span>
        <span aria-hidden="true">·</span>
        <span>해외 제목은 AI 번역(원자료 가공)</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="rounded px-1 font-semibold text-brand-navy hover:bg-canvas focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          출처·라이선스 {open ? "접기 ▴" : "보기 ▾"}
        </button>
      </p>
      <p className="mt-0.5 text-[11.5px]">이 화면의 정보는 참고용이며 법적 효력이 없습니다. 최종 확인은 관보와 담당 기관에서 하세요.</p>
      <div id={id} hidden={!open} className="mt-2 space-y-2 text-[11.5px]">
        {children}
      </div>
    </footer>
  );
}
