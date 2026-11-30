import type { Applies } from "../_lib/applicability";

// 해당 여부 표시. globals.css의 색 이름만 쓴다(빨간색이 없어 '항상'·'확인 필요'는 가장 진한 남색 계열).
const STYLE: Record<Applies, string> = {
  항상: "bg-brand-navy text-white",
  "확인 필요": "border border-brand-navy bg-white text-brand-navy",
  "용도에 따라": "bg-brand-sky-pale text-brand-sky",
  "해당 없음(다른 물질)": "bg-line-soft text-faint",
};

export function AppliesBadge({ applies }: { applies: Applies }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${STYLE[applies]}`}>
      {applies}
    </span>
  );
}
