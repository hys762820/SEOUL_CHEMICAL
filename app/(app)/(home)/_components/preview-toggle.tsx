// '예시 화면' 켜고 끄기 버튼(2026-12-06 담당자 요청). 2026-12-09 담당자 요청으로 제목 줄에서 빼고 '오늘 배차' 카드 머리에 둔다.
// 켜져 있으면 노란 '예시 켜짐 · 끄기'. 누르면 주소의 ?preview=1 을 붙이거나 뗀다.

import Link from "next/link";

export function PreviewToggle({ preview }: { preview: boolean }) {
  return (
    <Link
      href={preview ? "/" : "/?preview=1"}
      title={preview ? "지금은 뉴스·입찰·배차·눈 예보가 가짜 값(가명)입니다. 누르면 실제 값으로" : "뉴스·입찰·배차·눈 예보를 가짜 값(가명)으로 채운 예시 화면 보기"}
      className={`inline-flex h-7 flex-none items-center gap-1 rounded-md px-2 text-[11.5px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
        preview ? "bg-[#fff4de] text-[#8a5300] hover:bg-[#ffecc4]" : "text-muted ring-1 ring-[#dfe5ee] hover:bg-[#eef2f8] hover:text-brand-navy"
      }`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      {preview ? "예시 켜짐 · 끄기" : "예시 화면"}
    </Link>
  );
}
