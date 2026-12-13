import { appliesTexts } from "../_lib/applicability";
import type { Applies } from "../_lib/applicability";
import { AppliesBadge } from "./applies-badge";
import { InfoTip } from "./info-tip";

type Props = { applies: Applies; lawName: string | null; note?: string | null };

/**
 * 상세의 "적용 여부"(2026-12-13). 변경 내역·예고·감시 중인 법령 상세가 같이 쓴다. 무엇을 보일지는 applicability.ts appliesTexts 한 곳에서 정한다.
 *   AppliesExtra  제목 오른쪽: 배지 + 더 볼 글이 있을 때만 (i)
 *   AppliesValue  제목 아래 한 줄: "용도에 따라" 문장(없으면 배지 뜻)
 * 지정 고시의 "우리 제품 적용"은 글만 다르고 모양이 같아 아래 BadgeExtra·ShortValue 를 바로 쓴다.
 */
export function AppliesExtra({ applies, lawName, note }: Props) {
  return <BadgeExtra applies={applies} label="적용 여부" tip={appliesTexts(applies, lawName, note).tip} />;
}

export function AppliesValue({ applies, lawName, note }: Props) {
  return <ShortValue text={appliesTexts(applies, lawName, note).value} />;
}

export function BadgeExtra({ applies, label, tip }: { applies: Applies; label: string; tip: string | null }) {
  return (
    // 배지가 제목 줄보다 조금 높아, 위아래로 당겨 옆 칸의 값과 줄을 맞춘다. 좁은 화면에서도 한 줄에 들어가게 오른쪽은 칸 여백을 조금 쓴다
    <span className="-my-1 -mr-2 inline-flex items-center">
      <AppliesBadge applies={applies} />
      {tip && <InfoTip label={label} text={tip} />}
    </span>
  );
}

export function ShortValue({ text }: { text: string }) {
  return <span className="block min-w-0 leading-relaxed font-semibold text-balance break-keep text-ink">{text}</span>;
}
