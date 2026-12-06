// 눈 예보 표시: 강설 예보에 해당 지역(눈 강수확률 70% 이상 또는 대설특보)이 있을 때만
//   - 제목 줄 · 관세환율 카드 위에 눈이 10초 내리다가 사라지고(snow-fall.tsx, 가장 가까운 relative 상자를 덮는다)
//   - 제목 줄의 시계 옆에 작은 알림 '눈 예보 · 강원 90% 외 N곳'(누르면 강설 예보 화면)을 둔다.
// 값은 기상의 public.ts(getWeatherHomeSummary)만 부른다. 샘플(기상청 인증키 없음)·실패면 아무것도 그리지 않는다(진짜 예보로 오해하지 않게).
// 예시 화면(?preview=1)에서는 모습을 볼 수 있게 가명 지역으로 늘 보여 준다.

import Link from "next/link";
import { getWeatherHomeSummary } from "../../weather/_lib/public";
import { SnowFall } from "./snow-fall";

export async function Snow({ preview = false }: { preview?: boolean }) {
  const w = preview ? null : await getWeatherHomeSummary();
  const regions = preview ? [{ name: "예시 지역", maxP: 80, warn: null }] : w && !w.failed && !w.isSample ? w.regions : [];
  if (regions.length === 0) return null;
  const top = regions[0];
  const label = `${top.name} ${top.warn ?? `${top.maxP}%`}${regions.length > 1 ? ` 외 ${regions.length - 1}곳` : ""}`;
  return (
    <>
      <SnowFall />
      <Link
        href="/weather"
        title={`강설 예보 화면으로${w?.issuedLabel ? ` (발표 ${w.issuedLabel})` : ""}`}
        className="relative z-10 flex items-center gap-1.5 rounded-full bg-white px-2.5 text-[11.5px] leading-[22px] font-bold text-brand-navy shadow-[0_1px_2px_rgba(31,42,97,0.08)] ring-1 ring-[#d6deea] transition-colors hover:bg-[#f4f7fb] max-[720px]:hidden"
      >
        <span className="text-brand-sky" aria-hidden="true">
          ❄
        </span>
        눈 예보 · {label}
        {preview && <span className="font-medium text-faint">(예시)</span>}
      </Link>
    </>
  );
}
