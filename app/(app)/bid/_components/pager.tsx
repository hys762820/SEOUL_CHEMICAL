import Link from "next/link";
import { formatNumber } from "../_lib/format";
import { PagerScroll } from "./pager-scroll";

/** 입찰 탭의 공고·개찰·업체 목록은 모두 한 쪽에 이만큼씩 보여 준다(2026-12-11 결정). */
export const PAGE_SIZE = 30;

/** 주소의 쪽 번호(?p=2)를 1 이상의 정수로 읽는다. 마지막 쪽을 알면 그 안으로 줄인다. */
export function parsePage(value: string | undefined, lastPage = Infinity): number {
  const page = Math.floor(Number(value)) || 1;
  return Math.min(Math.max(page, 1), Math.max(lastPage, 1));
}

/** 전체 건수로 마지막 쪽 번호를 구한다. 0건이어도 1쪽이다. */
export const lastPageOf = (total: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(total / size));

/** 보여 줄 쪽 번호. 처음, 끝, 지금 쪽 앞뒤 둘씩을 두고 사이는 null(…)로 줄인다. */
function pageNumbers(page: number, last: number): (number | null)[] {
  const wanted = new Set([1, last, page - 2, page - 1, page, page + 1, page + 2].filter((n) => n >= 1 && n <= last));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

const box = "flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-[13px]";

/**
 * 목록 아래 쪽 넘기기. ‹ 이전 · 1 … 4 5 6 … 12 · 다음 › 와 '전체 N건 중 31~60번째'를 보여 준다.
 * total 을 모르면(개찰 결과처럼 다음 쪽이 있는지만 아는 목록) more 로 다음 쪽이 있는지 알려 주고, 지금 쪽까지만 번호를 단다.
 * 쪽을 넘기면 그 목록의 맨 위로 화면을 옮긴다(PagerScroll).
 * 쪽이 하나뿐이면 아무것도 그리지 않는다. 주소는 href(쪽 번호)가 만든다.
 * 주소를 바꾸지 않고 화면 안에서만 넘길 때(업체 상세처럼 좌우 표를 따로 넘기는 곳)는 href 대신 onPick 을 준다. 그때는 부르는 쪽이 클라이언트 컴포넌트여야 한다.
 */
export function Pager({
  page,
  total,
  more = false,
  shown,
  href,
  onPick,
  size = PAGE_SIZE,
  label = "쪽 넘기기",
  cap,
}: {
  page: number;
  /** 전체 건수. 모르면 null */
  total: number | null;
  /** total 을 모를 때 다음 쪽이 있는지 */
  more?: boolean;
  /** 이 쪽에 실제로 보인 줄 수 */
  shown: number;
  href?: (page: number) => string;
  onPick?: (page: number) => void;
  size?: number;
  label?: string;
  /** 넘겨 볼 수 있는 끝에 닿았을 때 덧붙이는 말(예: 앞 300건까지만 받아 온 목록) */
  cap?: string;
}) {
  const last = total !== null ? lastPageOf(total, size) : more ? page + 1 : page;
  if (last <= 1 && page <= 1) return null;
  const numbers = total !== null ? pageNumbers(page, last) : pageNumbers(page, page).concat(more ? [page + 1] : []);
  const from = (page - 1) * size + 1;
  // 누르면 to 쪽으로 가는 칸. onPick 이 있으면 단추, 없으면 링크다.
  const go = (to: number, className: string, text: string | number, key?: number) =>
    onPick ? (
      <button key={key} type="button" onClick={() => onPick(to)} className={className}>
        {text}
      </button>
    ) : (
      <Link key={key} href={href ? href(to) : "#"} scroll={false} prefetch={false} className={className}>
        {text}
      </Link>
    );
  const arrow = (to: number, text: string, enabled: boolean) =>
    enabled ? (
      go(to, `${box} border-line bg-white font-bold text-brand-navy hover:bg-brand-sky-pale`, text)
    ) : (
      <span aria-disabled className={`${box} border-line-soft bg-white font-bold text-line`}>
        {text}
      </span>
    );
  return (
    <PagerScroll page={page}>
    <nav aria-label={label} className="mt-3 flex flex-wrap items-center gap-1.5">
      {arrow(page - 1, "‹ 이전", page > 1)}
      {numbers.map((n, index) =>
        n === null ? (
          <span key={`gap-${index}`} className="px-1 text-[13px] text-faint">
            …
          </span>
        ) : n === page ? (
          <span key={n} aria-current="page" className={`${box} border-brand-navy bg-brand-navy font-bold text-white`}>
            {n}
          </span>
        ) : (
          go(n, `${box} border-line bg-white font-semibold text-ink hover:bg-brand-sky-pale`, n, n)
        ),
      )}
      {arrow(page + 1, "다음 ›", page < last)}
      {shown > 0 && (
        <span className="ml-1.5 text-[12.5px] text-muted">
          {/* 받아 온 끝에서 잘린 목록(cap 이 있음)은 '전체'가 아니라 '앞'이다. */}
          {total !== null ? `${cap ? "앞" : "전체"} ${formatNumber(total)}건 중 ` : ""}
          {formatNumber(from)}~{formatNumber(from + shown - 1)}번째
        </span>
      )}
      {cap && page >= last && <span className="text-[12.5px] text-faint">{cap}</span>}
    </nav>
    </PagerScroll>
  );
}
