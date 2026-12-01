// 이 파일은 KOTRA 단신속보 기사를 알아보고 빨간 "속보" 표시를 붙이는 역할을 한다.
// 뉴스 목록(news-board)과 꼭 볼 소식(news-overview)이 함께 쓴다.

import type { NewsArticle } from "../_lib/collect";

/** KOTRA 단신속보뉴스에서 온 기사인지 (수집할 때 언론사를 "KOTRA 단신속보"로 저장한다) */
export function isBreaking(a: Pick<NewsArticle, "press">): boolean {
  return a.press === "KOTRA 단신속보";
}

/** 속보 표시: 빨간 바탕에 흰 굵은 글씨, 깜빡이는 점으로 눈에 띄게 한다 */
export function BreakingBadge({ small = false }: { small?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded bg-[#c62828] font-extrabold tracking-wide text-white shadow-sm ${
        small ? "mr-1 px-1.5 py-px align-[1px] text-[12px]" : "px-2 py-0.5 text-[13px]"
      }`}
    >
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" aria-hidden="true" />
      속보
    </span>
  );
}
