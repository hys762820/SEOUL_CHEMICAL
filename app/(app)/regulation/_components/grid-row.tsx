"use client";

// 한눈에 보기 표의 한 줄: 줄 어디를 눌러도 그 품목 상세로 간다(마우스). 키보드는 첫 칸 품목 이름 링크로.

import { useRouter } from "next/navigation";

export function GridRow({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <tr
      className={`cursor-pointer ${className}`}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) return; // 링크는 링크대로
        router.push(href);
      }}
    >
      {children}
    </tr>
  );
}
