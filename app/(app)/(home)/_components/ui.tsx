// 홈 화면 공통 조각. 다른 화면(Panel)과 같은 흰 카드·얇은 테두리로 맞춘다.

import Link from "next/link";

export type IconName = "market" | "regulation" | "news" | "bid" | "delivery";

const ICON: Record<IconName, React.ReactNode> = {
  market: (
    <>
      <path d="M3 3v18h18" />
      <path d="m7 15 4-4 3 3 5-6" />
    </>
  ),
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

export function Icon({ name, size = 18, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`flex-none ${className}`}>
      {ICON[name]}
    </svg>
  );
}

/** 카드: 흰 바탕, 얇은 테두리. 위 줄에 아이콘·제목·작은 글자, 오른쪽 위 ↗ 바로가기 */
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
    <section className={`flex min-w-0 flex-col rounded-2xl border border-line bg-white ${className}`}>
      <header className="flex items-center gap-2 px-5 pt-4 max-[480px]:px-4">
        <Icon name={icon} className="text-brand-navy" />
        <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
        {meta && <span className="truncate text-[12px] text-faint">{meta}</span>}
        <Link
          href={href}
          aria-label={`${linkLabel} 화면으로`}
          title={`${linkLabel} 화면으로`}
          className="ml-auto grid size-8 flex-none place-items-center rounded-lg text-faint hover:bg-[#eef2f8] hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17 17 7M8 7h9v9" />
          </svg>
        </Link>
      </header>
      <div className="flex-1 px-5 pt-3 pb-5 max-[480px]:px-4">{children}</div>
    </section>
  );
}

/** 불러오는 동안 */
export function CardSkeleton({ icon, title, className = "" }: { icon: IconName; title: string; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-2xl border border-line bg-white ${className}`} aria-busy="true">
      <header className="flex items-center gap-2 px-5 pt-4 max-[480px]:px-4">
        <Icon name={icon} className="text-brand-navy" />
        <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
      </header>
      <div className="grid gap-2.5 px-5 pt-3 pb-5 max-[480px]:px-4">
        <div className="h-20 animate-pulse rounded-xl bg-[#f1f4f9]" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-[#f1f4f9]" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-[#f1f4f9]" />
      </div>
    </section>
  );
}

/** 카드 안 작은 소제목(구분선 위·아래 묶음의 이름) */
export function SubHead({ icon, children, right }: { icon?: IconName; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-1.5">
      {icon && <Icon name={icon} size={15} className="text-muted" />}
      <h3 className="text-[13px] font-bold text-muted">{children}</h3>
      {right && <span className="ml-auto text-[12px] text-faint">{right}</span>}
    </div>
  );
}

/** 카드 안 "불러오지 못함" */
export function LoadFailed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-[#f4cccc] bg-[#fdf3f3] px-3.5 py-3 text-[13px] font-semibold text-[#b02a2a]">
      {children}
    </p>
  );
}

/** 카드 안 "없음" */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-[#f6f8fb] px-3.5 py-3 text-[13px] text-faint">{children}</p>;
}

/** 마감·기한 D-N 표시. 7일 이내는 빨강, 그 밖은 하늘색 */
export function DDay({ days, className = "" }: { days: number; className?: string }) {
  const tone = days <= 7 ? "text-[#c0362c]" : "text-brand-sky";
  return <span className={`flex-none text-[13px] font-extrabold tabular-nums ${tone} ${className}`}>{days <= 0 ? "D-day" : `D-${days}`}</span>;
}

/** 카드 배치: 넓으면 2열(같은 줄의 카드는 높이를 맞춘다). 2열을 다 쓰는 카드는 col-span-2 */
export function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 min-[1000px]:grid-cols-2">{children}</div>;
}
