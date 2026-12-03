import Link from "next/link";
import { PAGE_SIZES, viewHref } from "./view";
import type { ViewState } from "./view";

// 규제 화면의 쪽으로 나뉘는 목록(바뀐 내역·해외 규제·관련 법령)이 같이 쓰는 쪽 넘김. 목록 아래 가운데 정렬.
//   «  ‹  1 2 3 4 5  ›  »    1 / 66    10개씩 20개씩 50개씩
// - « 맨 앞 쪽, ‹ 이전 쪽, › 다음 쪽, » 맨 끝 쪽. 쪽 번호는 최대 5개, 지금 쪽이 가운데(앞뒤 끝에서는 1~5, 62~66처럼 채움).
// - 지금 쪽만 진한 남색 바탕에 흰 글씨. 버튼에 테두리·그림자 없음, 마우스를 올리면 옅은 바탕만.
// - 첫 쪽의 «‹, 마지막 쪽의 ›»는 누를 수 없음(자리는 그대로, aria-disabled, 글자는 읽을 수 있는 색).
// - 한 쪽 줄 수 10/20/50(?size=, 기본 10은 주소에 쓰지 않음). 고른 것은 굵게. 바꾸면 1쪽으로(view.ts viewHref).
// - 1쪽뿐이면 화살표·쪽 번호·"1 / 1"을 숨기고 줄 수 선택만. 목록이 비면 쓰지 않는다(부르는 쪽에서 total 0 이면 숨김).
// - 휴대폰 폭: 윗줄 화살표·쪽 번호, 아랫줄 "1 / 66"·줄 수 선택(둘 다 가운데). 넓은 화면은 한 줄.

const MAX_NUMBERS = 5;

/** 보여 줄 쪽 번호(최대 5개, 지금 쪽이 가운데). 앞뒤 끝에서는 5개를 채운다 */
export function pageWindow(page: number, count: number): number[] {
  const n = Math.min(MAX_NUMBERS, count);
  const start = Math.max(1, Math.min(page - Math.floor(MAX_NUMBERS / 2), count - n + 1));
  return Array.from({ length: n }, (_, i) => start + i);
}

const BTN = "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-[13.5px] font-semibold tabular-nums";

function Arrow({ view, page, label, text, disabled }: { view: ViewState; page: number; label: string; text: string; disabled: boolean }) {
  if (disabled) {
    return (
      <span aria-disabled="true" aria-label={label} className={`${BTN} cursor-default text-ink`}>
        {text}
      </span>
    );
  }
  return (
    <Link href={viewHref(view, { page })} aria-label={label} className={`${BTN} text-ink hover:bg-canvas`}>
      {text}
    </Link>
  );
}

export function Pager({ view, page, pageCount, size }: { view: ViewState; page: number; pageCount: number; size: number }) {
  const many = pageCount > 1;
  return (
    <nav aria-label="쪽 넘김" className="mt-3 flex flex-col items-center gap-1.5 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
      {many && (
        <div className="flex items-center gap-0.5">
          <Arrow view={view} page={1} label="맨 앞 쪽" text="«" disabled={page <= 1} />
          <Arrow view={view} page={page - 1} label="이전 쪽" text="‹" disabled={page <= 1} />
          {pageWindow(page, pageCount).map((n) =>
            n === page ? (
              <span key={n} aria-current="page" aria-label={`${n}쪽`} className={`${BTN} bg-brand-navy text-white`}>
                {n}
              </span>
            ) : (
              <Link key={n} href={viewHref(view, { page: n })} aria-label={`${n}쪽`} className={`${BTN} text-ink hover:bg-canvas`}>
                {n}
              </Link>
            ),
          )}
          <Arrow view={view} page={page + 1} label="다음 쪽" text="›" disabled={page >= pageCount} />
          <Arrow view={view} page={pageCount} label="맨 끝 쪽" text="»" disabled={page >= pageCount} />
        </div>
      )}
      <div className="flex items-center gap-4 text-[13px] text-ink">
        {many && (
          <span className="tabular-nums" aria-label={`전체 ${pageCount}쪽 중 ${page}쪽`}>
            {page} / {pageCount}
          </span>
        )}
        <span className="flex items-center gap-0.5" role="group" aria-label="한 쪽에 보일 줄 수">
          {PAGE_SIZES.map((s) =>
            s === size ? (
              <span key={s} aria-current="true" className="rounded-md px-1.5 py-1 font-bold text-brand-navy">
                {s}개씩
              </span>
            ) : (
              <Link key={s} href={viewHref(view, { size: s })} className="rounded-md px-1.5 py-1 text-ink hover:bg-canvas">
                {s}개씩
              </Link>
            ),
          )}
        </span>
      </div>
    </nav>
  );
}
