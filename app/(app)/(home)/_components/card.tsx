// 홈 화면 공통 조각. 다른 화면(Panel)과 같은 흰 카드·얇은 테두리. 한 화면에 다 보이도록 여백을 작게 잡는다.

import Link from "next/link";

export type IconName = "regulation" | "news" | "bid" | "delivery";

const ICON: Record<IconName, React.ReactNode> = {
  regulation: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  news: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h10M7 12h10M7 16h6" />
    </>
  ),
  bid: (
    <>
      <path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10" />
      <path d="m16 16 6-6M8 8l6-6M9 7l8 8M21 11l-8-8" />
    </>
  ),
  delivery: (
    <>
      <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" />
      <circle cx="7" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </>
  ),
};

export function Icon({ name, size = 17, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      {ICON[name]}
    </svg>
  );
}

const SHELL = "flex min-w-0 flex-col rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(31,42,97,0.05)]";

/** 카드: 위 줄에 아이콘·제목·작은 글자, 오른쪽 위 ↗ 바로가기 */
export function Card({
  icon,
  title,
  meta,
  href,
  linkLabel,
  className = "",
  children,
}: {
  icon: IconName;
  title: string;
  meta?: React.ReactNode;
  href: string;
  linkLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${SHELL} ${className}`}>
      <header className="flex items-center gap-2 px-4 pt-3">
        <Icon name={icon} className="text-brand-navy" />
        <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
        {meta && <span className="min-w-0 truncate text-[11.5px] text-faint">{meta}</span>}
        <Link
          href={href}
          aria-label={`${linkLabel} 화면으로`}
          title={`${linkLabel} 화면으로`}
          className="ml-auto grid size-7 flex-none place-items-center rounded-lg text-faint hover:bg-[#eef2f8] hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </Link>
      </header>
      <div className="flex flex-1 flex-col px-4 pt-2.5 pb-3.5">{children}</div>
    </section>
  );
}

/** 불러오는 동안 */
export function CardSkeleton({ icon, title, className = "" }: { icon: IconName; title: string; className?: string }) {
  return (
    <section className={`${SHELL} ${className}`} aria-busy="true">
      <header className="flex items-center gap-2 px-4 pt-3">
        <Icon name={icon} className="text-brand-navy" />
        <h2 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
      </header>
      <div className="grid gap-2 px-4 pt-2.5 pb-3.5">
        <div className="h-16 animate-pulse rounded-xl bg-[#f1f4f9]" />
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#f1f4f9]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#f1f4f9]" />
      </div>
    </section>
  );
}

/** 카드 안 "불러오지 못함" */
export function LoadFailed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-[#f4cccc] bg-[#fdf3f3] px-3 py-2.5 text-[12.5px] font-semibold text-[#b02a2a]">
      {children}
    </p>
  );
}

/** 카드 안 "없음" */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-[#f6f8fb] px-3 py-2.5 text-[12.5px] text-faint">{children}</p>;
}

/** 마감·기한 D-N. 7일 이내는 빨강, 그 밖은 하늘색 */
export function DDay({ days, className = "" }: { days: number; className?: string }) {
  const tone = days <= 7 ? "text-[#c0362c]" : "text-brand-sky";
  return <span className={`flex-none text-[12.5px] font-extrabold tabular-nums ${tone} ${className}`}>{days <= 0 ? "D-day" : `D-${days}`}</span>;
}

/** 카드 배치: 넓으면 3열(뉴스 · 규제 · 입찰), 아래 배차는 한 줄 전체. 같은 줄 카드는 높이를 맞춘다 */
export function Grid({ children }: { children: React.ReactNode }) {
  // z-[1]: 날씨 배경 위로 올라오되, 위쪽 메뉴(z-10, 스크롤해도 붙어 있음)보다는 아래
  return <div className="relative z-[1] -mt-10 grid gap-3 max-[720px]:-mt-6 min-[1100px]:grid-cols-3">{children}</div>;
}

/** 한 줄 전체를 쓰는 카드 */
export const FULL_ROW = "min-[1100px]:col-span-3";
