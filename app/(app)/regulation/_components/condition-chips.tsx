"use client";

// 바뀐 내역의 걸린 조건 칩 줄. 머리줄 메뉴로 거는 조건(구분·변경 내용·적용 여부·일자 정렬)만 칩이 된다: "구분: 법령 ✕".
// ✕(button, aria-label "구분 조건 지우기")를 누르면 그 조건만 풀린 주소로 간다(1쪽). 기간은 기간 버튼, 품목은 품목 선택 상자에만 보인다.
// 칩이 하나도 없으면 줄을 통째로 숨긴다(빈 줄 없음).
// 주소는 서버(changes-tab.tsx)가 view.ts viewHref로 만들어 넘긴다. 색은 globals.css 색만(옅은 남색 바탕 + 남색 글씨), 빨간색 없음.
// 관련 품목 태그(change-item.tsx)와 헷갈리지 않게 칩은 완전히 둥글고(알약) 테두리와 ✕가 있다. 태그는 덜 둥근 네모에 ✕ 없음.

import { useRouter } from "next/navigation";

export type Chip = { label: string; value: string; clearHref: string };

export function ConditionChips({ chips }: { chips: Chip[] }) {
  const router = useRouter();
  if (chips.length === 0) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px]" aria-label="걸린 조건">
      {chips.map((c) => (
        <span
          key={c.label}
          className="inline-flex items-center gap-1 rounded-full border border-brand-navy/20 bg-brand-navy/[0.07] py-0.5 pr-1 pl-2.5 font-semibold text-brand-navy"
        >
          <span>
            {c.label}: {c.value}
          </span>
          <button
            type="button"
            aria-label={`${c.label} 조건 지우기`}
            title={`${c.label} 조건 지우기`}
            onClick={() => router.push(c.clearHref)}
            className="inline-flex size-5 items-center justify-center rounded-full text-[11px] leading-none hover:bg-brand-navy hover:text-white focus-visible:outline-2 focus-visible:outline-brand-sky"
          >
            ✕
          </button>
        </span>
      ))}
    </div>
  );
}
