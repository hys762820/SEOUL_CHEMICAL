import Link from "next/link";

const LINKS = [
  { href: "/bid", label: "입찰 공고" },
  { href: "/bid/result", label: "개찰 결과" },
  { href: "/bid/trend", label: "단가 추세" },
  { href: "/bid/items", label: "품목 관리" },
];

/** 입찰 분야 안의 화면 이동. 왼쪽 메뉴(공용)에는 아직 두 화면만 있어 여기에 둔다. */
export function BidNav({ current }: { current: string }) {
  return (
    <nav aria-label="입찰 화면" className="mb-3 flex flex-wrap gap-1.5 text-[13px]">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.href === current ? "page" : undefined}
          className={`rounded-md px-2.5 py-1 font-semibold ${link.href === current ? "bg-brand-sky-pale text-brand-navy" : "text-muted hover:text-brand-navy"}`}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
