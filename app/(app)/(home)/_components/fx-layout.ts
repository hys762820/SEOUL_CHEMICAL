// 관세환율 칸 나눔(서버 조각 fx-strip.tsx 와 브라우저 조각 fx-board.tsx 가 함께 쓴다. "use client" 파일의 글자 값은 서버에서 못 쓰므로 따로 둔다).
// 카드 너비로 나눈다(2026-12-08: 환율 카드가 화면 2/3 너비가 되어 화면 폭 대신 카드 폭 기준, 카드에 @container).
// 넓으면 네 칸 한 줄(세로선), 중간 두 칸씩, 좁으면 한 칸씩(가로선).

export const FX_BOARD = "grid grid-cols-4 @max-[820px]:grid-cols-2 @max-[420px]:grid-cols-1";
export const FX_CELL =
  "border-line-soft [&:not(:first-child)]:border-l @max-[820px]:[&:nth-child(odd)]:border-l-0 @max-[820px]:[&:nth-child(n+3)]:border-t @max-[420px]:!border-l-0 @max-[420px]:[&:nth-child(n+2)]:border-t";
