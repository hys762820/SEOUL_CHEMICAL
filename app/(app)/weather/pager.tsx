"use client";

/**
 * 기상 알림 탭 공용 페이지 넘기기 (A안: ‹ 이전 / 2 / 6 / 다음 › 큰 버튼).
 * 첫 장이면 '이전', 마지막 장이면 '다음'이 흐려진다. 한 장뿐이면 그리지 않는다.
 */
export function Pager({ page, pages, onPage, className = "" }: { page: number; pages: number; onPage: (p: number) => void; className?: string }) {
  if (pages <= 1) return null;
  return (
    <div className={`wpager ${className}`}>
      <button type="button" className="wp-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ‹ 이전
      </button>
      <span className="wp-mid" aria-live="polite">
        <b>{page}</b> / {pages}
      </span>
      <button type="button" className="wp-btn pri" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        다음 ›
      </button>
    </div>
  );
}
