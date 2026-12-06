// 홈 화면 공통 조각. 흰 카드 · 얇은 테두리 · 옅은 그림자. 카드 머리 = 남색 선 아이콘 · 제목 · 오른쪽 작은 기준 글자 · › (2026-12-06 담당자가 준 그림대로).

import Link from "next/link";
import { styles } from "./motion-classes";
import { CountUp } from "./motion";

export type IconName = "regulation" | "news" | "bid" | "delivery" | "fx";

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
  // 관공서 건물(나라장터)
  bid: <path d="M3 10h18L12 4zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />,
  // 주고받는 화살표(환율)
  fx: <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />,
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

export const SHELL =
  "flex min-w-0 flex-col rounded-2xl border border-[#e4e8f0] bg-white shadow-[0_1px_2px_rgba(16,24,64,0.04),0_10px_28px_-22px_rgba(16,24,64,0.22)]";

/** 카드 머리 오른쪽 › 바로가기 */
function OpenLink({ href, label, external = false }: { href: string; label: string; external?: boolean }) {
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      aria-label={`${label} 화면으로`}
      title={`${label} 화면으로`}
      className="-mr-1.5 grid size-7 flex-none place-items-center rounded-lg text-faint transition group-hover/card:translate-x-0.5 group-hover/card:text-brand-navy hover:bg-[#eef2f8] focus-visible:outline-2 focus-visible:outline-brand-sky"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m9 6 6 6-6 6" />
      </svg>
    </Link>
  );
}

/** 카드: 위 줄에 남색 아이콘 · 제목, 오른쪽에 작은 글자(기준) · › */
export function Card({
  icon,
  title,
  meta,
  href,
  linkLabel,
  external = false,
  className = "",
  delay = 0,
  children,
}: {
  icon: IconName;
  title: string;
  meta?: React.ReactNode;
  href: string;
  linkLabel: string;
  external?: boolean;
  className?: string;
  /** 나타나는 순서(ms) */
  delay?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`group/card ${SHELL} transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[#d3dcec] hover:shadow-[0_1px_2px_rgba(16,24,64,0.04),0_24px_48px_-24px_rgba(16,24,64,0.32)] motion-reduce:hover:translate-y-0 ${styles.reveal} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* 위아래 여백은 화면이 낮으면 조금 줄인다(730px 12px → 16px). 홈이 스크롤 없이 한 화면에 들어오게 */}
      <header className="flex items-center gap-2 px-5 pt-[clamp(12px,calc((100dvh_-_730px)/10_+_12px),16px)]">
        <Icon name={icon} size={18} className="text-brand-navy" />
        <h2 className="text-[16px] font-bold tracking-[-0.025em] text-ink">{title}</h2>
        <span className="ml-auto min-w-0 truncate text-[11.5px] text-faint">{meta}</span>
        <OpenLink href={href} label={linkLabel} external={external} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-2.5 pb-[clamp(12px,calc((100dvh_-_730px)/10_+_12px),16px)]">{children}</div>
    </section>
  );
}

/** 불러오는 동안 */
export function CardSkeleton({ icon, title, className = "" }: { icon: IconName; title: string; className?: string }) {
  return (
    <section className={`${SHELL} ${className}`} aria-busy="true">
      <header className="flex items-center gap-2 px-5 pt-4">
        <Icon name={icon} size={18} className="text-brand-navy" />
        <h2 className="text-[16px] font-bold tracking-[-0.025em] text-ink">{title}</h2>
      </header>
      <div className="grid gap-2.5 px-5 pt-3 pb-4">
        <div className="h-14 animate-pulse rounded-xl bg-[#f1f4f9]" />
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

/** 카드 안 "없음": 회색 상자 없이 옅은 글자 한 줄(카드 안 면을 줄여 깔끔하게, 2026-12-06) */
export function Empty({ children, className = "text-center" }: { children: React.ReactNode; className?: string }) {
  return <p className={`py-1.5 text-[12.5px] text-faint ${className}`}>{children}</p>;
}

/** 숫자 한 칸(가는 세로선으로 나눈 줄 안에서 쓴다, 가운데 정렬). tone: 빨강(문제) · 주황(확인 필요) · 하늘(강조) */
export function Stat({
  label,
  value,
  unit,
  tone,
  href,
  dot,
}: {
  label: string;
  value: number;
  unit: string;
  tone?: "bad" | "warn" | "accent";
  href?: string;
  /** 이름 앞 작은 색 점 */
  dot?: string;
}) {
  const color = tone === "bad" ? "text-[#d0352b]" : tone === "warn" ? "text-[#c26a00]" : tone === "accent" ? "text-brand-sky" : "text-ink";
  const body = (
    <>
      <span className="flex items-center justify-center gap-1.5 truncate text-[12px] font-medium text-muted">
        {dot && <span className="size-1.5 flex-none rounded-full" style={{ background: dot }} aria-hidden="true" />}
        {(tone === "bad" || tone === "warn") && <span className={`size-1.5 flex-none rounded-full ${tone === "bad" ? "bg-[#e0453b]" : "bg-[#f0a91a]"}`} aria-hidden="true" />}
        {label}
      </span>
      <span className={`mt-1.5 block text-center text-[22px] leading-none font-bold tracking-[-0.02em] tabular-nums ${color}`}>
        <CountUp value={value} />
        <span className="ml-1 text-[12px] font-semibold tracking-normal text-muted">{unit}</span>
      </span>
    </>
  );
  // 칸 안에서 이름·숫자를 가운데에 둔다(2026-12-06 담당자 요청: 왼쪽에 치우쳐 보임)
  const box = "block min-w-0 px-2 text-center";
  return href ? (
    <Link href={href} className={`${box} rounded-md transition-opacity hover:opacity-70 focus-visible:outline-2 focus-visible:outline-brand-sky`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** 숫자 칸 묶음(가는 세로선) */
export function Stats({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`grid auto-cols-fr grid-flow-col divide-x divide-line-soft ${className}`}>{children}</div>;
}

/** 카드 아래 목록 공통 줄(규제 '다가오는 기한' · 입찰 '마감 가까운 공고') */
export const LIST_ROW =
  "group -mx-2 flex items-center gap-2.5 rounded-lg px-2 py-[clamp(5px,calc((100dvh_-_750px)/20_+_5px),8px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky";
/** 목록 줄 수를 화면 높이에 맞춘다(스크롤 없이 한 화면): 1000px 아래 2줄, 1060px 아래 3줄, 그 위 4줄 */
export const LAST_ROW_SHORT = "[@media(max-height:1000px)]:nth-3:hidden [@media(max-height:1060px)]:nth-4:hidden";

/** D-N 작은 표: 7일 이내 빨강 + 물결, 그 밖 남색 */
export function DBadge({ days }: { days: number }) {
  const tone = days <= 7 ? `bg-[#fdecea] text-[#c0362c] ${styles.pulseRed}` : "bg-[#eef2f8] text-brand-navy";
  return <span className={`w-12 flex-none rounded-md text-center text-[11px] leading-[20px] font-bold tabular-nums ${tone}`}>{days <= 0 ? "D-day" : `D-${days}`}</span>;
}
