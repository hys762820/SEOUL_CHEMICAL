// '예시 화면' 켜고 끄기 버튼('오늘 배차' 카드 머리). 2026-12-09 담당자 요청: 작게, 카드 머리의 '예시' 글자와 겹치지 않게.
//   꺼져 있으면 눈 그림만 있는 작은 버튼(마우스를 올리면 설명), 켜져 있으면 [오늘 · 예정 · 없음] 작은 단추 + 노란 '예시 끄기'.
//   2026-12-10: 배차 상황 세 가지(오늘 배차 있음 · 오늘은 없고 예정 있음 · 일정 없음)를 예시로 바꿔 보게 ?preview=1 · upcoming · none.

import Link from "next/link";

export type PreviewCase = "today" | "upcoming" | "none";

/** 주소의 preview 값 → 예시 모습(예시가 아니면 null) */
export function previewCaseOf(value: string | string[] | undefined): PreviewCase | null {
  return value === "1" ? "today" : value === "upcoming" ? "upcoming" : value === "none" ? "none" : null;
}

const CASES: { key: PreviewCase; param: string; label: string; title: string }[] = [
  { key: "today", param: "1", label: "오늘", title: "예시: 오늘 배차가 있을 때" },
  { key: "upcoming", param: "upcoming", label: "예정", title: "예시: 오늘은 없고 이후 예정된 배차가 있을 때" },
  { key: "none", param: "none", label: "없음", title: "예시: 예정된 배차가 없을 때" },
];

export function PreviewToggle({ preview }: { preview: PreviewCase | null }) {
  return (
    <>
      {preview && (
        <span role="group" aria-label="예시 배차 상황" className="inline-flex h-6 flex-none items-center rounded-md bg-[#f1f4f9] p-0.5">
          {CASES.map((c) => (
            <Link
              key={c.key}
              href={`/?preview=${c.param}`}
              title={c.title}
              aria-current={preview === c.key ? "true" : undefined}
              className={`inline-flex h-5 items-center rounded px-1.5 text-tag font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand-sky ${
                preview === c.key ? "bg-white text-brand-navy shadow-[0_1px_2px_rgba(16,24,64,0.12)]" : "text-faint hover:text-ink"
              }`}
            >
              {c.label}
            </Link>
          ))}
        </span>
      )}
      <Link
        href={preview ? "/" : "/?preview=1"}
        title={preview ? "예시 화면 끄기(배차 · 눈 예보를 실제 값으로)" : "예시 화면 켜기(배차 · 눈 예보를 가짜 값으로 보기)"}
        aria-label={preview ? "예시 화면 끄기" : "예시 화면 켜기"}
        className={`inline-flex h-6 flex-none items-center gap-1 rounded-md text-tag font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
          preview ? "bg-[#fff4de] px-1.5 text-[#8a5300] hover:bg-[#ffecc4]" : "w-6 justify-center text-faint hover:bg-[#eef2f8] hover:text-brand-navy"
        }`}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        {preview && "예시 끄기"}
      </Link>
    </>
  );
}
