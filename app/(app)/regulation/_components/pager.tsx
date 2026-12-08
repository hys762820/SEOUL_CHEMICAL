import Link from "next/link";
import { viewHref } from "./view";
import type { ViewState } from "./view";

// 규제 화면의 쪽으로 나뉘는 목록(변경 내역·해외 규제·관련 법령)이 같이 쓰는 쪽 넘김(2026-12-03 정리). 한 쪽 10줄 고정.
// 한 줄: 왼쪽 "전체 123건", 가운데 « ‹ 쪽 번호 › ». 세로 가운데 맞춤. 목록 표와 사이에 선 없이 여백만.
// - 화살표와 숫자는 같은 크기·굵기·너비(정사각 32px), 같은 간격. 지금 쪽만 남색 바탕 흰 글씨(둥근 모서리), 나머지는 글자만(마우스를 올리면 옅은 바탕).
// - «(첫 쪽)·»(끝 쪽)는 ‹·›와 같은 모양(2026-12-08). 마우스를 올리면 "첫 쪽"·"이전 쪽"·"다음 쪽"·"끝 쪽" 안내.
// - 첫 쪽의 «·‹, 마지막 쪽의 ›·»는 자리를 두고 옅게, 누를 수 없음(aria-disabled).
// - 쪽이 5개보다 많으면 "1 2 3 4 5 … 13" / "1 … 5 6 7 … 13" / "1 … 9 10 11 12 13".
// - 쪽 링크는 목록 표 맨 위(#list, 각 탭의 목록 상자 id)로 간다. 화면 맨 위로 튀지 않는다.
// - 1쪽뿐이면 쪽 번호·화살표 없이 "전체 N건"만. 목록이 비면 부르는 쪽에서 숨긴다.
// - 휴대폰 폭: 윗줄 쪽 번호, 아랫줄 "전체 N건"(둘 다 가운데).

/** 목록 표 맨 위 자리 이름(쪽을 넘기면 여기로) */
export const LIST_ANCHOR = "list";

const WIDE = 5;

/** 보여 줄 쪽 번호(null = …). 쪽이 5개 이하면 전부 */
export function pageItems(page: number, count: number): (number | null)[] {
  if (count <= WIDE) return Array.from({ length: count }, (_, i) => i + 1);
  let keep: number[];
  if (page <= 3) keep = [1, 2, 3, 4, 5, count];
  else if (page >= count - 2) keep = [1, count - 4, count - 3, count - 2, count - 1, count];
  else keep = [1, page - 1, page, page + 1, count];
  const out: (number | null)[] = [];
  let prev = 0;
  for (const n of keep) {
    if (n - prev > 1) out.push(null); // 비는 곳은 늘 …
    out.push(n);
    prev = n;
  }
  return out;
}

const BOX = "inline-flex h-8 w-8 items-center justify-center rounded-md text-[14px] font-semibold tabular-nums";
const href = (view: ViewState, page: number) => `${viewHref(view, { page })}#${LIST_ANCHOR}`;

function Arrow({ view, page, label, text, disabled }: { view: ViewState; page: number; label: string; text: string; disabled: boolean }) {
  // 마우스를 올리면 안내(title). 누를 수 없을 때는 옅게(2026-12-08)
  return disabled ? (
    <span aria-disabled="true" aria-label={label} title={label} className={`${BOX} cursor-default text-ink opacity-30`}>
      {text}
    </span>
  ) : (
    <Link href={href(view, page)} aria-label={label} title={label} className={`${BOX} text-ink hover:bg-canvas`}>
      {text}
    </Link>
  );
}

export function Pager({
  view,
  page,
  pageCount,
  total,
  className = "mt-4",
}: {
  view: ViewState;
  page: number;
  pageCount: number;
  total: number;
  className?: string; // 왼쪽 표 상자 맨 아래에 붙일 때는 바깥 여백 없이("")
}) {
  return (
    <nav
      aria-label="쪽 넘김"
      className={`${className} flex flex-col items-center gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-0`}
    >
      <span className="order-2 text-[13px] text-ink tabular-nums sm:order-none sm:justify-self-start">전체 {total}건</span>
      {pageCount > 1 ? (
        <div className="order-1 flex items-center gap-1 sm:order-none">
          <Arrow view={view} page={1} label="첫 쪽" text="«" disabled={page <= 1} />
          <Arrow view={view} page={page - 1} label="이전 쪽" text="‹" disabled={page <= 1} />
          {pageItems(page, pageCount).map((n, i) =>
            n === null ? (
              <span key={`gap${i}`} aria-hidden="true" className={`${BOX} text-ink`}>
                …
              </span>
            ) : n === page ? (
              <span key={n} aria-current="page" aria-label={`${n}쪽`} className={`${BOX} bg-brand-navy text-white`}>
                {n}
              </span>
            ) : (
              <Link key={n} href={href(view, n)} aria-label={`${n}쪽`} className={`${BOX} text-ink hover:bg-canvas`}>
                {n}
              </Link>
            ),
          )}
          <Arrow view={view} page={page + 1} label="다음 쪽" text="›" disabled={page >= pageCount} />
          <Arrow view={view} page={pageCount} label="끝 쪽" text="»" disabled={page >= pageCount} />
        </div>
      ) : (
        <span className="hidden sm:block" />
      )}
      <span className="hidden sm:block" />
    </nav>
  );
}
