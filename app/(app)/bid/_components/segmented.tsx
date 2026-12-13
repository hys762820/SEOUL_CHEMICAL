import Link from "next/link";

type Option = { label: string; href: string; active: boolean };

/**
 * 거르기 줄 오른쪽 끝의 '보는 방식' 고르기(정렬, 기간). 이름표와 붙은 단추로 보여 주고, 누르면 바로 바뀐다.
 * 주소는 화면(page.tsx)이 만들어 넘긴다.
 * 모양은 기간 고르기(period-picker.tsx)와 같다: 높이 32px, 켜진 단추는 남색 바탕 흰 글자(2026-12-13, 예전 옅은 하늘색).
 */
export function Segmented({ label, options }: { label: string; options: Option[] }) {
  return (
    <div className="ml-auto flex min-w-0 max-w-full items-center gap-2">
      <span className="text-sub font-semibold text-faint">{label}</span>
      <div role="group" aria-label={label} className="flex min-w-0 flex-wrap divide-x divide-line overflow-hidden rounded-lg border border-line bg-white">
        {options.map((option) => (
          <Link
            key={option.label}
            href={option.href}
            scroll={false}
            prefetch={false}
            aria-current={option.active ? "true" : undefined}
            className={`flex h-8 items-center px-3 text-body font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-brand-sky ${option.active ? "bg-brand-navy text-white" : "bg-white text-ink hover:bg-canvas"}`}
          >
            {option.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
