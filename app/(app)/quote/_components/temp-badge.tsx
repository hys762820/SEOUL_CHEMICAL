// 회사 요청으로 넣은 임의의 단가 표시. 표의 한 줄 높이(20px) 안에 들어가야 숫자가 다른 열과 같은 높이에 놓인다.

export function TempBadge() {
  return (
    <span className="inline-block flex-none rounded border border-[#e0a100] bg-[#fff7e0] px-1 text-[11px] leading-[16px] font-bold whitespace-nowrap text-[#7a5200]">
      임의단가
    </span>
  );
}
