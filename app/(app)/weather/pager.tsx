"use client";

import { pageItems } from "@/lib/shared/pager";

/**
 * 기상 알림 탭 공용 쪽 넘김. 모든 메뉴와 같은 모양(2026-12-11 UI 통일 7단계, lib/shared/pager): « ‹ 1 2 3 … 8 › ».
 * 지금 쪽만 남색, 첫 쪽의 «·‹와 마지막 쪽의 ›·»는 자리를 두고 옅게(누를 수 없음). 한 장뿐이면 그리지 않는다.
 * 기상 화면은 weather.css 의 button 기본값이 Tailwind 클래스를 덮어서, 같은 값(32px·남색·옅게)을 weather.css 의 .wpg 로 맞췄다.
 */
export function Pager({ page, pages, onPage, className = "" }: { page: number; pages: number; onPage: (p: number) => void; className?: string }) {
  if (pages <= 1) return null;
  const arrow = (to: number, label: string, text: string, disabled: boolean) => (
    <button type="button" className="wpg-b" aria-label={label} title={label} aria-disabled={disabled || undefined} disabled={disabled} onClick={() => onPage(to)}>
      {text}
    </button>
  );
  return (
    <nav aria-label="쪽 넘김" className={`wpg ${className}`}>
      {arrow(1, "첫 쪽", "«", page <= 1)}
      {arrow(page - 1, "이전 쪽", "‹", page <= 1)}
      {pageItems(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap${i}`} className="wpg-b" aria-hidden="true">
            …
          </span>
        ) : n === page ? (
          <span key={n} className="wpg-b on" aria-current="page" aria-label={`${n}쪽`}>
            {n}
          </span>
        ) : (
          <button key={n} type="button" className="wpg-b" aria-label={`${n}쪽`} onClick={() => onPage(n)}>
            {n}
          </button>
        ),
      )}
      {arrow(page + 1, "다음 쪽", "›", page >= pages)}
      {arrow(pages, "끝 쪽", "»", page >= pages)}
    </nav>
  );
}
