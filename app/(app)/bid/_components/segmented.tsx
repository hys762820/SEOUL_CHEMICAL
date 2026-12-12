import Link from "next/link";

type Option = { label: string; href: string; active: boolean };

/**
 * 거르기 줄 오른쪽 끝의 '보는 방식' 고르기(정렬, 기간). 이름표와 붙은 단추로 보여 주고, 누르면 바로 바뀐다.
 * 주소는 화면(page.tsx)이 만들어 넘긴다.
 */
export function Segmented({ label, options }: { label: string; options: Option[] }) {
  return (
    <div className="ml-auto flex min-w-0 max-w-full items-center gap-2">
      <span className="text-sub font-semibold text-faint">{label}</span>
      <div role="group" aria-label={label} className="flex min-w-0 flex-wrap divide-x divide-line overflow-hidden rounded-md border border-line">
        {options.map((option) => (
          <Link
            key={option.label}
            href={option.href}
            scroll={false}
            prefetch={false}
            aria-current={option.active ? "true" : undefined}
            className={`flex h-[30px] items-center px-2.5 text-body whitespace-nowrap ${option.active ? "bg-brand-sky-pale font-bold text-brand-navy" : "bg-white font-semibold text-muted hover:text-brand-navy"}`}
          >
            {option.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
