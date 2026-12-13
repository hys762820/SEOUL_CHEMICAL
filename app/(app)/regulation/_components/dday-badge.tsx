// D-N 배지 색 한 곳(2026-12-13): 속 채움 없이 흰 바탕에 선만. 오늘~7일 이내는 하늘, 8일부터는 남색. 지난 날짜는 부르는 쪽의 회색 배지 그대로.
// 글자가 함께 있는 배지("예고 중 · D-5", "의견수렴 중 D-5", "부과 중 · D-5")도 이 색을 쓴다.

const SOON_DAYS = 7;

/** 선·글씨 색. days = 오늘 0, 모르면(null) 남색 */
export function ddayTone(days: number | null): string {
  return `border bg-white ${days != null && days <= SOON_DAYS ? "border-brand-sky text-[#13739f]" : "border-brand-navy text-brand-navy"}`;
}

/** "D-5"(당일은 "오늘"). small = 변경 내역 목록 날짜 옆 작은 배지 */
export function DdayBadge({ days, small = false }: { days: number; small?: boolean }) {
  const size = small ? "px-1.5 text-tag leading-[14px]" : "w-fit px-2 py-0.5 text-body";
  return <span className={`inline-block rounded-full font-semibold whitespace-nowrap ${size} ${ddayTone(days)}`}>{days === 0 ? "오늘" : `D-${days}`}</span>;
}
