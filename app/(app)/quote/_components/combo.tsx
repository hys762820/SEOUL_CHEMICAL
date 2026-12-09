"use client";

// 바로 입력할 수도 있고 목록에서 고를 수도 있는 칸. 칸을 누르면 전체 목록이 보인다.

import { useId, useState } from "react";
import { inputClass } from "./fields";

export function Combo({
  label,
  value,
  options,
  onChange,
  placeholder,
  invalid,
  up = false,
}: {
  /** 화면 낭독기에 읽어 주는 이름 */
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  /** 목록을 칸 위로 연다(칸이 화면 · 상자 아래쪽에 있어 아래 목록이 잘릴 때) */
  up?: boolean;
}) {
  const [open, setOpen] = useState(false);
  /** 직접 친 뒤에만 목록을 걸러 낸다. 칸을 누르면 전체를 보여 준다. */
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();

  const shown = typed && value.trim() ? options.filter((o) => o.includes(value.trim())) : [...options];
  const visible = open && shown.length > 0;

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
    <div className="relative">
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
        <ul id={id} role="listbox" className={`absolute z-20 max-h-60 w-full overflow-y-auto rounded-lg border border-line bg-white shadow-lg ${up ? "bottom-full mb-1" : "mt-1"}`}>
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
