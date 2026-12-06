// 홈 차트 색. 원형 차트·진행 원 그림은 motion.tsx(움직이는 조각)에 있다.
// 색 순서(검증함): 파랑(회사 하늘색) → 보라 → 청록 → 주황. 색약·일반 시각 구분 통과, 흰 바탕 대비가 낮은 색이 있어 범례에 글자로 함께 쓴다.

/** 품목 색 순서(고정). 5번째부터는 '그 밖' 회색으로 묶는다 */
export const SERIES = ["#1c96cc", "#6a4ce2", "#00b894", "#f47230"] as const;
export const OTHER = "#c3cad8";

export type Slice = { label: string; value: number; color: string };
