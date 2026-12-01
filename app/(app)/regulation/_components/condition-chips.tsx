"use client";

// 바뀐 내역의 걸린 조건 칩 줄. 조건마다 둥근 칩 "구분: 법령 ✕". ✕(button, aria-label "구분 조건 지우기")를 누르면 그 조건만 풀린 주소로 간다(1쪽).
// 기간이 "전체 기간"(?period=all)이면 기간 칩 자리에 칩 대신 작은 글씨 "전체 기간"만 보인다.
// 칩 줄은 조건(기간 포함)이 하나도 없으면 숨긴다(이때는 "전체 기간" 글씨만 남는다).
// 주소는 서버(changes-tab.tsx)가 view.ts viewHref로 만들어 넘긴다. 색은 globals.css 색만(옅은 남색 바탕 + 남색 글씨), 빨간색 없음.
// 관련 품목 태그(change-item.tsx)와 헷갈리지 않게 칩은 완전히 둥글고(알약) 테두리와 ✕가 있다. 태그는 덜 둥근 네모에 ✕ 없음.

import { useRouter } from "next/navigation";

export type Chip = { label: string; value: string; clearHref: string };

export function ConditionChips({ chips, allPeriod }: { chips: Chip[]; allPeriod: boolean }) {
  const router = useRouter();
  if (chips.length === 0 && !allPeriod) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[12px]" aria-label="걸린 조건">
      {allPeriod && <span className="px-1 text-faint">전체 기간</span>}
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
