import { APPLIES_MEANING } from "../_lib/applicability";
import type { Applies } from "../_lib/applicability";

// 해당 여부 표시. 색만이 아니라 모양으로도 나눈다(globals.css 색 이름만, 빨간색 없음).
//   항상         채운 진한 남색 + 흰 글씨
//   확인 필요    진한 남색 두꺼운 테두리 + 굵은 글씨
//   공통 적용    회색 바탕(테두리 없음) + 진한 글씨
//   용도에 따라  하늘색 테두리만 + 하늘색 글씨
//   해당 없음    회색 점선 테두리 + 흐린 글씨
const STYLE: Record<Applies, string> = {
  항상: "border border-brand-navy bg-brand-navy font-semibold text-white",
  "확인 필요": "border-2 border-brand-navy bg-white font-extrabold text-brand-navy",
  "공통 적용": "border border-line bg-line font-bold text-ink",
  "용도에 따라": "border border-brand-sky bg-white font-semibold text-brand-sky",
  "해당 없음(다른 물질)": "border border-dashed border-faint bg-white font-normal text-faint",
};

export function AppliesBadge({ applies }: { applies: Applies }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-[11.5px] leading-tight whitespace-nowrap ${STYLE[applies]}`}
      title={APPLIES_MEANING[applies]}
    >
      {applies}
    </span>
  );
}
