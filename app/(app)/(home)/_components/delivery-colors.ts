// 오늘 배차 카드의 색(원형 진행 · 기사 막대 · 배송 시간대 · 상태 표시가 함께 쓴다).
// 2026-12-09 담당자 요청: 연두 · 분홍 · 하늘 · 남색으로 예쁜 조합. 완료 하늘 · 배송중 연두 · 실패 분홍 · 남음 옅은 회청색, 글자는 남색.
// 서버 · 브라우저 조각이 함께 쓰므로 "use client" 없이 값만 둔다.

export const DELIVERY_COLOR = {
  done: "#2b9fd9",
  driving: "#7cc242",
  failed: "#e8507f",
  pending: "#c9d2e0",
  track: "#e9eef5",
} as const;

/** 상태 표시(작은 글자 칸) 바탕 · 글자색 */
export const DELIVERY_TAG = {
  done: "bg-[#e8f4fb] text-[#1d7fb3]",
  driving: "bg-[#eef8e4] text-[#4c8a1c]",
  failed: "bg-[#fdebf1] text-[#c2346a]",
  pending: "bg-[#f1f3f7] text-muted",
  unsent: "bg-[#fff4e2] text-[#a86200]",
} as const;
