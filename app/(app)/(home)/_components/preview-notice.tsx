// '예시 화면'(?preview=1) 표시. 제목 줄 시계 옆 작은 노란 표로, 뉴스·입찰·배차가 가짜 값이라는 것을 분명히 알린다.
// 끄기는 제목 줄 오른쪽 '예시 끄기' 버튼(page.tsx). 예전 맨 위 안내 띠는 홈이 한 화면을 넘겨 작은 표로 바꿨다(2026-12-06).

export function PreviewNotice() {
  return (
    <p className="flex items-center gap-1.5 rounded-full border border-[#f3d39a] bg-[#fff7e6] px-2.5 text-[11.5px] leading-[22px] font-semibold whitespace-nowrap text-[#8a5300]">
      <span className="size-1.5 rounded-full bg-[#f0a91a]" aria-hidden="true" />
      예시 화면 · 뉴스·입찰·배차는 가짜 값(가명)
    </p>
  );
}
