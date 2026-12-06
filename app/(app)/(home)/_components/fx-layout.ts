// 관세환율 칸 나눔(서버 조각 fx-strip.tsx 와 브라우저 조각 fx-board.tsx 가 함께 쓴다. "use client" 파일의 글자 값은 서버에서 못 쓰므로 따로 둔다).
// 넓으면 네 칸 한 줄(세로선), 중간 두 칸씩, 좁으면 한 칸씩(가로선).

export const FX_BOARD = "grid grid-cols-4 max-[1280px]:grid-cols-2 max-[560px]:grid-cols-1";
export const FX_CELL =
  "border-line-soft [&:not(:first-child)]:border-l max-[1280px]:[&:nth-child(odd)]:border-l-0 max-[1280px]:[&:nth-child(n+3)]:border-t max-[560px]:!border-l-0 max-[560px]:[&:nth-child(n+2)]:border-t";
