// '예시 화면'(?preview=1) 안내 띠. 뉴스·입찰·배차가 가짜 값이라는 것을 분명히 알린다.

import Link from "next/link";

export function PreviewNotice() {
  return (
    <p className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#f3d39a] bg-[#fff7e6]/95 px-3 py-1.5 text-[12.5px] font-semibold text-[#8a5300]">
      예시 화면입니다. 업계 주요 뉴스·나라장터 입찰·오늘 배차는 가짜 값(가명)으로 보여 줍니다.
      <Link href="/" className="ml-auto rounded-md px-2 py-0.5 text-[12px] font-bold text-[#6b4000] underline-offset-2 hover:underline">
        실제 화면으로 →
      </Link>
    </p>
  );
}
