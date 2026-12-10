// 관세환율 줄의 작은 국기(미국 · 중국 · 인도 · 베트남). 윈도우는 국기 이모지가 글자로 보여서 그림으로 그린다(장식, 나라 이름은 글자로 따로 쓴다).

import type { FxCode } from "../_adapters/customs-fx/types";

/** 다섯 꼭지 별(가운데 cx,cy, 바깥 반지름 r) */
function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rad = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.4;
    pts.push(`${(cx + rr * Math.cos(rad)).toFixed(2)},${(cy + rr * Math.sin(rad)).toFixed(2)}`);
  }
  return pts.join(" ");
}

const FLAG: Record<FxCode, React.ReactNode> = {
  USD: (
    <>
      <rect width="24" height="16" fill="#fff" />
      {[0, 2.46, 4.92, 7.38, 9.84, 12.3, 14.76].map((y) => (
        <rect key={y} y={y} width="24" height="1.23" fill="#c8102e" />
      ))}
      <rect width="10.4" height="8.6" fill="#1f3a93" />
      {/* 별: 6개 줄과 5개 줄을 번갈아 9줄(작은 점으로). 2026-12-08 담당자 요청: 별이 없어 이상해 보임 */}
      {Array.from({ length: 9 }, (_, row) =>
        Array.from({ length: row % 2 === 0 ? 6 : 5 }, (_, col) => (
          <circle key={`${row}-${col}`} cx={(row % 2 === 0 ? 0.87 : 1.73) + col * 1.73} cy={0.6 + row * 0.92} r="0.3" fill="#fff" />
        )),
      )}
    </>
  ),
  CNY: (
    <>
      <rect width="24" height="16" fill="#de2910" />
      <polygon points={star(4.6, 4.2, 2.8)} fill="#ffde00" />
      <polygon points={star(9, 1.7, 0.85)} fill="#ffde00" />
      <polygon points={star(10.8, 3.4, 0.85)} fill="#ffde00" />
      <polygon points={star(10.8, 5.8, 0.85)} fill="#ffde00" />
      <polygon points={star(9, 7.4, 0.85)} fill="#ffde00" />
    </>
  ),
  INR: (
    <>
      <rect width="24" height="5.34" fill="#ff9933" />
      <rect y="5.33" width="24" height="5.34" fill="#fff" />
      <rect y="10.66" width="24" height="5.34" fill="#138808" />
      <circle cx="12" cy="8" r="1.9" fill="none" stroke="#000080" strokeWidth="0.6" />
    </>
  ),
  VND: (
    <>
      <rect width="24" height="16" fill="#da251d" />
      <polygon points={star(12, 8.3, 4.6)} fill="#ffcd00" />
    </>
  ),
};

export function Flag({ code }: { code: FxCode }) {
  return (
    <svg width="28" height="19" viewBox="0 0 24 16" aria-hidden="true" className="flex-none overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgba(31,42,97,0.12)]">
      {FLAG[code]}
    </svg>
  );
}
