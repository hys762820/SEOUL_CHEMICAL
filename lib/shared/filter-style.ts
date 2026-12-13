// 필터 드롭다운의 모양(2026-12-13 필터 드롭다운 겉모습 통일). 모양만 담는다: 무엇을 거르는지, [적용]을 눌러야 바뀌는지 바로 바뀌는지는 각 화면이 정한다.
// - filterTrigger: 상자형 여러 개 고르기(입찰 품목·묶음)의 여는 단추. 32px, 모서리 8. 고른 것이 있으면 남색 테두리 + 옅은 하늘 바탕.
// - FILTER_PANEL: 펼친 창의 바탕·테두리·모서리·그림자 하나(자리·여백·폭은 부르는 쪽).
// - filterSelect: 하나 고르는 브라우저 선택 상자. 32px, 모서리 8. 전체가 아니면 고른 상태 색.
// 표 머리 메뉴(규제·뉴스 "칸 이름 ▾", 견적 이력 머리글)의 글자 모양은 각 담당 결정이라 여기 두지 않는다. 기상 탭은 아직 적용하지 않았다(추후).

const PICKED = "border-brand-navy bg-brand-sky-pale text-brand-navy";

export function filterTrigger(active: boolean): string {
  return `flex h-8 min-w-[170px] cursor-pointer items-center justify-between gap-3 rounded-lg border px-2.5 text-body font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
    active ? PICKED : "border-line bg-white text-ink"
  }`;
}

export const FILTER_PANEL = "rounded-lg border border-line bg-white shadow-[0_8px_24px_rgba(20,40,80,0.16)]";

export function filterSelect(active: boolean): string {
  return `h-8 cursor-pointer rounded-lg border px-2 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
    active ? `${PICKED} font-bold` : "border-line bg-white text-ink"
  }`;
}
