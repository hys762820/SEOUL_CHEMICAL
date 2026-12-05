// 홈 카드 배치(넓은 화면 1100px 이상):
//   1줄: 알아둘 소식 | 규제 | 나라장터 입찰
//   2줄: 오늘 배차(3칸 전체) — 화면 아래 끝까지 늘어나 아래 빈 곳을 채운다.
// 화면 높이에서 위쪽 메뉴(64) + 날씨(280) - 겹침(40) + 아래 여백(24) = 328px 을 뺀 만큼을 카드 묶음의 최소 높이로 둔다.
// 좁은 화면은 1열로 쌓는다. 위쪽 메뉴(sticky, z-10)보다 아래에 오도록 z 를 주지 않는다(relative 만으로 날씨 배경 위에 온다).

export function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative -mt-10 grid gap-3 max-[720px]:-mt-6 min-[1100px]:min-h-[calc(100dvh-328px)] min-[1100px]:grid-cols-3 min-[1100px]:grid-rows-[auto_1fr]">
      {children}
    </div>
  );
}

/** 2줄의 배차 카드(3칸 전체) */
export const SPAN_ALL = "min-[1100px]:col-span-3";
