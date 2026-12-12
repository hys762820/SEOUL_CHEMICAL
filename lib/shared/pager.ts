// 쪽 넘김 모양(UI 통일 7단계, 팀 합의): « ‹ 1 2 3 … 8 › ». 지금 쪽만 남색, 끝 화살표 «·» 늘 있음, 못 누를 땐 옅게
// 기준은 규제 쪽 넘김(regulation/_components/pager.tsx). 각 메뉴는 누르는 방식(Link 주소·onClick·?page=)은 그대로 두고 이 값만 쓴다.
// - 화살표와 숫자는 같은 크기 정사각 32px, 간격 gap-1. 마우스를 올리면 "첫 쪽"·"이전 쪽"·"다음 쪽"·"끝 쪽" 안내(title).
// - 첫 쪽의 «·‹, 마지막 쪽의 ›·»는 자리를 두고 옅게, 누를 수 없음(aria-disabled).

const WIDE = 5;

/** 보여 줄 쪽 번호(1부터, null = …). 쪽이 5개 이하면 전부, 많으면 "1 2 3 4 5 … 13" / "1 … 5 6 7 … 13" / "1 … 9 10 11 12 13". */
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

/** 쪽 넘김 한 줄(« ‹ 숫자 › ») */
export const PAGER_ROW = "flex items-center gap-1";
/** 화살표·숫자·… 공통: 정사각 32px */
export const PAGER_BOX = "inline-flex h-8 w-8 items-center justify-center rounded-md text-body font-semibold tabular-nums";
/** 지금 쪽 */
export const PAGER_CURRENT = `${PAGER_BOX} bg-brand-navy text-white`;
/** 누를 수 있는 쪽·화살표 */
export const PAGER_IDLE = `${PAGER_BOX} cursor-pointer text-ink hover:bg-canvas`;
/** 누를 수 없는 화살표(자리는 두고 옅게) */
export const PAGER_DISABLED = `${PAGER_BOX} cursor-default text-ink opacity-30`;
