"use client";

// 제목 옆 작은 (i) 토글과 블록 안에 펼쳐지는 설명(2026-12-10 담당자 요청: 떠 있는 설명 상자가 내용을 가려 거슬린다 → 누르면 블록 안에서 펼쳐 보기).
//   InfoToggle: 옅은 회색 (i). 누르면(키보드 Enter · Space 포함) 펼치고 다시 누르면 접는다. 펼쳐져 있으면 진해진다.
//   InfoPanel: 블록 안 옅은 바탕 칸. 맨 위 요약 한 줄(조금 진하게) + 점 목록. 펼칠 때 높이가 부드럽게 늘어난다.
// 쓰는 쪽이 열림 상태를 갖고(useInfoToggle) 토글은 제목 옆에, 설명 칸은 블록 안 원하는 자리에 둔다.

import { useId, useState } from "react";

export function useInfoToggle() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return {
    open,
    id,
    toggle: () => setOpen((o) => !o),
    close: () => setOpen(false),
  };
}

export function InfoToggle({
  label,
  open,
  controls,
  onToggle,
}: {
  label: string;
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${label} 설명 ${open ? "접기" : "펼치기"}`}
      aria-expanded={open}
      aria-controls={controls}
      title={open ? "설명 접기" : "설명 보기"}
      onClick={onToggle}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[#eef2f8] hover:text-muted focus-visible:outline-2 focus-visible:outline-brand-sky ${open ? "bg-[#eef2f8] text-brand-navy" : "text-[#b4bccb]"}`}
    >
      <svg aria-hidden viewBox="0 0 16 16" width="15" height="15" fill="none">
        <circle cx="8" cy="8" r="6.6" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="8" cy="5.1" r="0.85" fill="currentColor" />
        <path
          d="M8 7.4v3.9"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

export function InfoPanel({
  id,
  open,
  lead,
  lines,
  onClose,
  className = "",
}: {
  id: string;
  open: boolean;
  /** 맨 위 요약 한 줄 */ lead?: string;
  lines: string[];
  onClose: () => void;
  className?: string;
}) {
  // grid-rows 0fr → 1fr 로 높이를 부드럽게 펼친다(접혀 있으면 화면 읽기 · 탭 이동에서도 빠진다)
  return (
    <div
      id={id}
      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      inert={!open}
      aria-hidden={!open}
    >
      {/* 위 여백(pt-2)도 접힐 때 함께 사라지게 안쪽에 둔다 */}
      <div className="min-h-0 overflow-hidden">
        <div className="pt-2">
          <div
            className={`relative rounded-lg bg-[#f6f8fb] py-2.5 pr-9 pl-3.5 text-[12.5px] leading-[1.65] break-keep text-muted ${className}`}
          >
            {lead && <p className="mb-1 font-semibold text-ink">{lead}</p>}
            <ul className="grid gap-0.5">
              {lines.map((line) => (
                <li key={line} className="flex gap-2">
                  <span
                    aria-hidden
                    className="mt-[0.62em] h-1 w-1 shrink-0 rounded-full bg-[#c3cad6]"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              aria-label="설명 접기"
              onClick={onClose}
              className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-faint transition-colors hover:bg-[#e7ecf4] hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-sky"
            >
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                width="12"
                height="12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <path d="M4 4l8 8M12 4l-8 8" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
