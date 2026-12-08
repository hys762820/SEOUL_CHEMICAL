"use client";

// 왼쪽 표의 화살표 키(2026-12-05): 줄(링크, data-row)에 초점이 있을 때 ↑·↓ 로 이전·다음 줄로 초점을 옮기고 그 줄을 고른다(주소 ?sel=).
// Tab·Enter 는 링크라 그대로 된다. 화면 위치는 움직이지 않는다(scroll false).

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export function RowKeys({ children, className = "" }: { children: ReactNode; className?: string }) {
  const router = useRouter();
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-row]")];
    const i = rows.findIndex((r) => r === document.activeElement);
    if (i < 0) return;
    const next = rows[e.key === "ArrowDown" ? i + 1 : i - 1];
    if (!next) return;
    e.preventDefault();
    next.focus();
    router.push(next.getAttribute("href") ?? "", { scroll: false });
  }
  return (
    <div className={className} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}
