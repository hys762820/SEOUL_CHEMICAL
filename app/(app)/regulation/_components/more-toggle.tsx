"use client";

// "+N" 단추 하나: 누르면 숨은 태그(children, 서버에서 그린 그대로)를 그 자리에서 펼치고, 단추 글자가 "접기"로 바뀐다. 다시 누르면 접힌다.
// 요약 카드의 "해당 품목" 태그가 쓴다(목록·관련 법령·해외 규제 탭의 관련 품목은 change-item.tsx RelatedTags 안에 같은 동작이 있다).

import { useState, type ReactNode } from "react";

export function MoreToggle({ count, className, label, children }: { count: number; className: string; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && children}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={open ? `${label} 접기` : `${label} ${count}개 더 보기`}
        className={`${className} hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky`}
      >
        {open ? "접기" : `+${count}`}
      </button>
    </>
  );
}
