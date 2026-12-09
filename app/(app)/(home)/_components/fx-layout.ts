// 관세환율 칸 나눔(서버 조각 fx-strip.tsx 와 브라우저 조각 fx-board.tsx 가 함께 쓴다. "use client" 파일의 글자 값은 서버에서 못 쓰므로 따로 둔다).
// 카드 너비로 나눈다(2026-12-08: 환율 카드가 화면 2/3 너비가 되어 화면 폭 대신 카드 폭 기준, 카드에 @container).
// 넓으면 네 칸 한 줄(세로선), 중간 두 칸씩, 좁으면 한 칸씩(가로선).

// 2026-12-09: 흰 카드 없이 제목 줄에 한 줄로 나란히(사이에 짧은 세로선). 좁으면 줄을 바꾼다.
export const FX_BOARD = "flex flex-wrap items-center gap-y-1";
export const FX_CELL = "relative [&:not(:first-child)]:before:absolute [&:not(:first-child)]:before:left-0 [&:not(:first-child)]:before:top-1/2 [&:not(:first-child)]:before:h-4 [&:not(:first-child)]:before:w-px [&:not(:first-child)]:before:-translate-y-1/2 [&:not(:first-child)]:before:bg-[#d6dde8]";
