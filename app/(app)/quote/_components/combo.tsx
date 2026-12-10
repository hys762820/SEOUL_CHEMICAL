"use client";

// 바로 입력할 수도 있고 목록에서 고를 수도 있는 칸. 칸을 누르면 전체 목록이 보인다.

import { useEffect, useId, useRef, useState } from "react";
import { inputClass } from "./fields";

export function Combo({
  label,
  value,
  options,
  onChange,
  placeholder,
  invalid,
  floating = false,
}: {
  /** 화면 낭독기에 읽어 주는 이름 */
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  /**
   * 목록을 화면 기준(fixed)으로 칸 바로 아래에 띄운다. 칸이 스크롤 상자의 아래쪽에 있어 상자 안 목록이 잘릴 때
   * (예: 접수 03의 결제방식. 2026-12-09 담당자 요청: 위로 열면 위 칸을 가려서 아래로, 잘리지 않게)
   */
  floating?: boolean;
}) {
  const [open, setOpen] = useState(false);
  /** 직접 친 뒤에만 목록을 걸러 낸다. 칸을 누르면 전체를 보여 준다. */
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const shown = typed && value.trim() ? options.filter((o) => o.includes(value.trim())) : [...options];
  const visible = open && shown.length > 0;

  // floating: 목록을 띄우는 동안 칸 위치를 따라간다(스크롤 · 창 크기 변경)
  useEffect(() => {
    if (!floating || !visible) return;
    const place = () => {
      const r = box.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 4, left: r.left, width: r.width });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [floating, visible]);

  function show() {
    setOpen(true);
    setTyped(false);
    setActive(-1);
  }

  function choose(option: string) {
    onChange(option);
    setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <input
        className={`${inputClass} pr-9`}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-label={label}
        aria-invalid={invalid}
        aria-expanded={visible}
        aria-controls={id}
        aria-activedescendant={visible && active >= 0 ? `${id}-${active}` : undefined}
        onFocus={show}
        onClick={() => !open && show()}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setTyped(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!visible) return show();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i < 0 && step < 0 ? shown.length - 1 : (i + step + shown.length) % shown.length));
          } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
            if (visible && active >= 0 && shown[active]) {
              e.preventDefault();
              choose(shown[active]);
            } else {
              setOpen(false);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-faint">
        ▾
      </span>
      {visible && (
        <ul
          id={id}
          role="listbox"
          className={`z-30 max-h-60 overflow-y-auto rounded-lg border border-line bg-white shadow-lg ${floating ? "fixed" : "absolute mt-1 w-full"}`}
          style={floating && pos ? { top: pos.top, left: pos.left, width: pos.width } : floating ? { visibility: "hidden" } : undefined}
        >
          {shown.map((option, index) => (
            <li
              key={option}
              id={`${id}-${index}`}
              role="option"
              aria-selected={option === value}
              className={`cursor-pointer px-3 py-2 ${index === active ? "bg-brand-sky-pale" : ""} ${option === value ? "font-bold" : ""}`}
              // 입력 칸의 blur 보다 먼저 처리한다.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(option);
              }}
              onMouseEnter={() => setActive(index)}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
