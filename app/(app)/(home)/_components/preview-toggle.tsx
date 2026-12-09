// '예시 화면' 켜고 끄기 버튼('오늘 배차' 카드 머리). 2026-12-09 담당자 요청: 작게, 카드 머리의 '예시' 글자와 겹치지 않게.
//   꺼져 있으면 눈 그림만 있는 작은 버튼(마우스를 올리면 설명), 켜져 있으면 노란 '예시 끄기'. 누르면 주소의 ?preview=1 을 붙이거나 뗀다.

import Link from "next/link";

export function PreviewToggle({ preview }: { preview: boolean }) {
  return (
    <Link
      href={preview ? "/" : "/?preview=1"}
      title={preview ? "예시 화면 끄기(배차 · 눈 예보를 실제 값으로)" : "예시 화면 켜기(배차 · 눈 예보를 가짜 값으로 보기)"}
      aria-label={preview ? "예시 화면 끄기" : "예시 화면 켜기"}
      className={`inline-flex h-6 flex-none items-center gap-1 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
        preview ? "bg-[#fff4de] px-1.5 text-[#8a5300] hover:bg-[#ffecc4]" : "w-6 justify-center text-faint hover:bg-[#eef2f8] hover:text-brand-navy"
      }`}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
      {preview && "예시 끄기"}
    </Link>
  );
}
