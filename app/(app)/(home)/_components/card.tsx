// 홈 화면 공통 조각. 흰 카드 · 얇은 테두리 · 옅은 그림자 · 그라데이션 아이콘 칸. 색 칸을 줄이고 글자 크기와 가는 구분선으로 정리한다.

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
  bid: (
    <>
      <path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10" />
      <path d="m16 16 6-6M8 8l6-6M9 7l8 8M21 11l-8-8" />
    </>
  ),
  fx: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.8 9.2A3 3 0 0 0 12 8c-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2a3 3 0 0 1-2.8-1.2M12 6v2M12 16v2" />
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

export const SHELL =
  "flex min-w-0 flex-col rounded-[20px] border border-[#e6eaf2] bg-white shadow-[0_1px_2px_rgba(16,24,64,0.04),0_12px_32px_-20px_rgba(16,24,64,0.2)]";

/** 주제 색(옅은 바탕 · 진한 아이콘). 뉴스 주황 · 규제 보라 · 입찰 분홍 · 배차 하늘 — 카드를 한눈에 구분한다(2026-12-05 담당자 요청). */
export const ACCENT: Record<IconName, { bg: string; fg: string }> = {
  news: { bg: "#fff2e0", fg: "#d9760a" },
  regulation: { bg: "#f0ecfd", fg: "#6a4ce2" },
  bid: { bg: "#fdebf1", fg: "#d63f72" },
  delivery: { bg: "#e5f3fb", fg: "#1c86bb" },
  fx: { bg: "#eef2f8", fg: "#1f2a61" },
};

/** 카드 머리의 아이콘 칸(주제 색) */
function IconChip({ name }: { name: IconName }) {
  const tone = ACCENT[name];
  return (
    <span
      className="grid size-8 flex-none place-items-center rounded-[10px] transition-transform duration-300 group-hover/card:-rotate-6 group-hover/card:scale-105"
      style={{ background: tone.bg, color: tone.fg }}
    >
      <Icon name={name} size={16} />
    </span>
  );
}

/** 오른쪽 위 ↗ 바로가기 */
export function OpenLink({ href, label, external = false, tone = "light" }: { href: string; label: string; external?: boolean; tone?: "light" | "dark" }) {
  const color = tone === "dark" ? "text-white/60 hover:bg-white/10 hover:text-white" : "text-faint hover:bg-[#eef2f8] hover:text-brand-navy";
  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      aria-label={`${label} 화면으로`}
      title={`${label} 화면으로`}
      className={`ml-auto grid size-7 flex-none place-items-center rounded-lg transition group-hover/card:translate-x-0.5 group-hover/card:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-brand-sky ${color}`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 17 17 7M8 7h9v9" />
      </svg>
    </Link>
  );
}

/** 카드: 위 줄에 아이콘 · 제목 · 작은 글자(기준), 오른쪽 위 ↗ */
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
      <header className="flex items-center gap-2.5 px-5 pt-3.5">
        <IconChip name={icon} />
        <h2 className="text-[15.5px] font-bold tracking-[-0.025em] text-ink">{title}</h2>
        {meta && <span className="min-w-0 truncate text-[12px] text-faint">{meta}</span>}
        <OpenLink href={href} label={linkLabel} external={external} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-5 pt-2.5 pb-3.5">{children}</div>
    </section>
  );
}

/** 불러오는 동안 */
export function CardSkeleton({ icon, title, className = "" }: { icon: IconName; title: string; className?: string }) {
  return (
    <section className={`${SHELL} ${className}`} aria-busy="true">
      <header className="flex items-center gap-2.5 px-5 pt-3.5">
        <IconChip name={icon} />
        <h2 className="text-[15.5px] font-bold tracking-[-0.025em] text-ink">{title}</h2>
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

/** 카드 아래쪽 묶음(가는 선 위, 작은 제목). 규제 '가장 가까운 기한' · 입찰 '마감 가까운 공고'가 같은 모양을 쓴다. */
export function Foot({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-auto border-t border-line-soft pt-2.5">
      <p className="mb-1 text-[11.5px] font-semibold tracking-[-0.01em] text-faint">{title}</p>
      {children}
    </div>
  );
}

/** 아래쪽 묶음의 한 줄(왼쪽 표시 · 이름 두 줄 · 오른쪽 D-N). 규제와 입찰이 같은 높이·간격을 쓴다. */
export const FOOT_ROW =
  "group -mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky";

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
      <span className={`mt-1 block text-center text-[24px] leading-none font-bold tracking-[-0.02em] tabular-nums ${color}`}>
        <CountUp value={value} />
        <span className="ml-1 text-[12px] font-semibold tracking-normal text-faint">{unit}</span>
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

/** 마감·기한 D-N 알약. 7일 이내는 빨강 + 물결, 그 밖은 회색 */
export function DDay({ days, className = "" }: { days: number; className?: string }) {
  // 모두 같은 알약 모양으로 줄을 맞춘다. 7일 이내는 빨강 + 물결, 그 밖은 회색
  const tone = days <= 7 ? `bg-[#fdecea] text-[#c0362c] ${styles.pulseRed}` : "bg-[#f1f3f7] text-muted";
  return <span className={`flex-none rounded-full px-2.5 text-[12px] leading-[22px] font-bold tabular-nums ${tone} ${className}`}>{days <= 0 ? "D-day" : `D-${days}`}</span>;
}
