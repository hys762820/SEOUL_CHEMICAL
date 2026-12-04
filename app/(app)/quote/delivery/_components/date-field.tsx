"use client";

import { useRef } from "react";

/** 브라우저 달력 높이 (여유 포함) */
const CALENDAR_H = 340;

/**
 * 날짜 칸: 누르면 달력이 열리고, 열린 채로 한 번 더 누르면 닫힌다.
 * 달력이 늘 칸 아래에 뜨게, 아래 자리가 모자라면 열기 전에 화면을 내린다.
 */
export function DateField(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onClick">) {
  const open = useRef(false);
  const close = () => {
    open.current = false;
  };
  return (
    <input
      {...props}
      type="date"
      onClick={(e) => {
        e.preventDefault();
        const el = e.currentTarget;
        if (open.current) {
          open.current = false;
          el.blur();
          return;
        }
        // 달력은 브라우저가 띄운다: 아래 자리가 모자라면 위로 뜨므로, 열기 전에 아래 자리를 만든다
        const room = () => window.innerHeight - el.getBoundingClientRect().bottom;
        if (room() < CALENDAR_H) {
          el.scrollIntoView({ block: "center", behavior: "instant" });
          const short = CALENDAR_H - room();
          if (short > 0) window.scrollBy({ top: short, behavior: "instant" });
        }
        try {
          el.showPicker();
          open.current = true;
        } catch {
          // 달력을 못 여는 브라우저면 그냥 칸에 적게 둔다
        }
      }}
      onChange={(e) => {
        close();
        props.onChange?.(e);
      }}
      onBlur={close}
      onKeyDown={(e) => {
        if (e.key === "Escape" || e.key === "Enter") close();
      }}
    />
  );
}
