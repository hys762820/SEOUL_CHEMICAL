import Link from "next/link";
import { formatNumber } from "../_lib/format";
import { pageItems, PAGER_BOX, PAGER_CURRENT, PAGER_DISABLED, PAGER_IDLE, PAGER_ROW } from "@/lib/shared/pager";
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

/**
 * 목록 아래 쪽 넘기기. 모양은 팀 공용(UI 통일 7단계, lib/shared/pager.ts): 왼쪽에 '전체 N건 중 31~60번째', 가운데 « ‹ 1 2 3 4 5 … 12 › ».
 * 지금 쪽만 남색, 첫 쪽의 «·‹와 마지막 쪽의 ›·»는 자리를 두고 옅게 둔다. 마우스를 올리면 "첫 쪽"·"이전 쪽"·"다음 쪽"·"끝 쪽" 안내.
 * total 을 모르면(개찰 결과처럼 다음 쪽이 있는지만 아는 목록) more 로 다음 쪽이 있는지 알려 주고, 지금 쪽 다음 쪽까지만 번호를 단다. 끝 쪽(»)은 누를 수 없다.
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
  const known = total !== null;
  const last = known ? lastPageOf(total, size) : more ? page + 1 : page;
  if (last <= 1 && page <= 1) return null;
  const from = (page - 1) * size + 1;
  // 누르면 to 쪽으로 가는 칸. onPick 이 있으면 단추, 없으면 링크다.
  const go = (to: number, text: string | number, name: string, key?: number) =>
    onPick ? (
      <button key={key} type="button" onClick={() => onPick(to)} aria-label={name} title={name} className={PAGER_IDLE}>
        {text}
      </button>
    ) : (
      <Link key={key} href={href ? href(to) : "#"} scroll={false} prefetch={false} aria-label={name} title={name} className={PAGER_IDLE}>
        {text}
      </Link>
    );
  const arrow = (to: number, text: string, name: string, enabled: boolean) =>
    enabled ? (
      go(to, text, name)
    ) : (
      <span aria-disabled="true" aria-label={name} title={name} className={PAGER_DISABLED}>
        {text}
      </span>
    );
  return (
    <PagerScroll page={page}>
      {/* 화면 폭이 아니라 목록 상자의 폭으로 나눈다. 업체 상세처럼 좌우로 나뉜 좁은 표에서는 쪽 번호 아래에 건수를 둔다. */}
      <div className="@container">
      <nav aria-label={label} className="mt-3 flex flex-col items-center gap-2 @xl:grid @xl:grid-cols-[1fr_auto_1fr] @xl:items-center @xl:gap-0">
        <span className="order-2 text-sub text-muted tabular-nums @xl:order-none @xl:justify-self-start">
          {shown > 0 && (
            <>
              {/* 받아 온 끝에서 잘린 목록(cap 이 있음)은 '전체'가 아니라 '앞'이다. */}
              {known ? `${cap ? "앞" : "전체"} ${formatNumber(total)}건 중 ` : ""}
              {formatNumber(from)}~{formatNumber(from + shown - 1)}번째
            </>
          )}
          {cap && page >= last && <span className="ml-1.5 text-faint">{cap}</span>}
        </span>
        {/* 좁은 표에서는 쪽 번호 줄이 넘치지 않게 다음 줄로 넘긴다. */}
        <div className={`order-1 flex-wrap justify-center @xl:order-none ${PAGER_ROW}`}>
          {arrow(1, "«", "첫 쪽", page > 1)}
          {arrow(page - 1, "‹", "이전 쪽", page > 1)}
          {pageItems(page, last).map((n, index) =>
            n === null ? (
              <span key={`gap-${index}`} aria-hidden="true" className={`${PAGER_BOX} text-ink`}>
                …
              </span>
            ) : n === page ? (
              <span key={n} aria-current="page" aria-label={`${n}쪽`} className={PAGER_CURRENT}>
                {n}
              </span>
            ) : (
              go(n, n, `${n}쪽`, n)
            ),
          )}
          {arrow(page + 1, "›", "다음 쪽", page < last)}
          {arrow(last, "»", "끝 쪽", known && page < last)}
        </div>
        <span className="hidden @xl:block" />
      </nav>
      </div>
    </PagerScroll>
  );
}
