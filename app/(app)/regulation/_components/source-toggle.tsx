"use client";

// 해외 규제 탭 맨 아래 출처: 늘 보이는 한 줄 + [출처·라이선스 보기 ▾]로 나라별 출처·라이선스 문구를 펼친다(다시 누르면 접힘).
// 펼칠 내용(children)은 overseas-tab.tsx 의 나라별 문구 그대로. 버튼이라 키보드(Enter·Space)로도 열린다. 휴대폰 폭에서는 자연스럽게 줄바꿈.

import { useId, useState, type ReactNode } from "react";

export function SourceToggle({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="mt-5 border-t border-line-soft pt-3 text-[12px] leading-relaxed text-ink" aria-label="출처와 라이선스">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span>출처: 각 나라 정부 공식 사이트</span>
        <span aria-hidden="true">·</span>
        <span>제목은 AI 자동 번역(원자료 가공)</span>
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
      <div id={id} hidden={!open} className="mt-2 space-y-1 text-[11.5px]">
        {children}
      </div>
    </section>
  );
}
