// 필터 단추 오른쪽 ▾ 그림(2026-12-13 필터 드롭다운 겉모습 통일). 글자 색을 따른다.
export function ChevronIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${className}`}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
