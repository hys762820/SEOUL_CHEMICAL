// 탭 모양(UI 통일 5단계, 팀 합의): 규제 모양 + 켜진 탭 굵게·3px 남색 밑줄·옅은 회색 바탕(#f1f3f7). 꺼진 탭은 회색 보통 글자

/** 탭 줄. 넘치면 줄바꿈 없이 가로로 밀린다(밑줄 선이 끊기지 않게). */
export const TAB_LIST = "flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line";

/** 탭 하나. 켜진 탭: 굵은 남색 글자 + 3px 남색 밑줄 + 옅은 회색 바탕. 꺼진 탭: 회색 보통 글자, 마우스를 올리면 진하게. */
export function tabClass(active: boolean): string {
  const base =
    "-mb-px inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap border-b-3 px-3.5 py-2 text-body focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sky";
  return active
    ? `${base} rounded-t-lg border-brand-navy bg-[#f1f3f7] font-bold text-brand-navy`
    : `${base} border-transparent font-normal text-faint hover:text-ink`;
}
