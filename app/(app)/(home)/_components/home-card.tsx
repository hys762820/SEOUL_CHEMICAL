// 홈의 분야 카드 틀(뼈대 디자인: 반투명 흰 카드, 큰 둥근 모서리, 옅은 그림자).
// 위 줄: 선 아이콘 · 분야 이름 · 작은 알약(건수 등) · 기준 시각 · 오른쪽 바로가기. 아래 내용.
// 한 분야를 못 불러와도 그 카드만 "불러오지 못함"으로 보이고 나머지 카드는 그대로 보인다.

import Link from "next/link";

export type CardIcon = "news" | "regulation" | "bid" | "delivery";

const ICON_PATH: Record<CardIcon, React.ReactNode> = {
  news: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h10M7 12h10M7 16h6" />
    </>
  ),
  regulation: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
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

const CARD = "flex min-w-0 flex-col rounded-2xl border border-white bg-white/90 shadow-[0_8px_30px_rgba(31,42,97,0.07)] backdrop-blur";

function CardIconSvg({ icon }: { icon: CardIcon }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-brand-navy">
      {ICON_PATH[icon]}
    </svg>
  );
}

export function HomeCard({
  icon,
  title,
  pill,
  meta,
  href,
  linkLabel,
  children,
}: {
  icon: CardIcon;
  title: string;
  /** 제목 옆 작은 알약(예: "총 3건") */
  pill?: string;
  /** 제목 아래 작은 글자(예: "12.05 11:17 기준") */
  meta?: React.ReactNode;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className={CARD}>
      <header className="flex items-start gap-2 px-5 pt-4 pb-1 max-[480px]:px-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CardIconSvg icon={icon} />
            <h2 className="text-[17px] font-extrabold tracking-[-0.02em] text-brand-navy">{title}</h2>
            {pill && <span className="rounded-full bg-[#eef2f8] px-2.5 text-[11.5px] leading-[22px] font-bold text-[#4c5a80]">{pill}</span>}
          </div>
          {meta && <p className="mt-1 text-[12px] text-faint">{meta}</p>}
        </div>
        <Link
          href={href}
          className="mt-0.5 inline-flex h-8 flex-none items-center rounded-lg border border-[#dfe5ef] bg-white px-3 text-[12.5px] font-bold whitespace-nowrap text-brand-navy hover:bg-[#f2f6fc] focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {linkLabel} →
        </Link>
      </header>
      <div className="flex-1 px-5 pt-3 pb-5 max-[480px]:px-4">{children}</div>
    </section>
  );
}

/** 카드 배치: 넓으면 2열, 좁으면 1열 */
export function HomeGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid items-start gap-4 min-[960px]:grid-cols-2">{children}</div>;
}

/** 불러오는 동안 */
export function CardLoading({ icon, title }: { icon: CardIcon; title: string }) {
  return (
    <section className={CARD} aria-busy="true">
      <header className="flex items-center gap-2 px-5 pt-4 pb-1 max-[480px]:px-4">
        <CardIconSvg icon={icon} />
        <h2 className="text-[17px] font-extrabold tracking-[-0.02em] text-brand-navy">{title}</h2>
      </header>
      <div className="grid gap-2.5 px-5 pt-3 pb-5 max-[480px]:px-4">
        <div className="h-16 animate-pulse rounded-xl bg-[#eef2f8]" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-[#eef2f8]" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-[#eef2f8]" />
      </div>
    </section>
  );
}

/** 카드 안 "불러오지 못함" 문구 */
export function LoadFailed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-[#f4cccc] bg-[#fdf3f3] px-3.5 py-3 text-[13px] font-semibold text-[#b02a2a]">
      {children}
    </p>
  );
}

/** 카드 안 "없음" 문구 */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-[#f6f8fb] px-3.5 py-3 text-[13px] text-faint">{children}</p>;
}

/** 큰 숫자 칸(시안의 '준비 대상 12곳'처럼 옅은 색 바탕 + 큰 숫자) */
const STAT_TONE = {
  sky: "bg-[linear-gradient(135deg,#e6f3fb_0%,#f3f8fd_100%)]",
  lilac: "bg-[linear-gradient(135deg,#efecfb_0%,#f6f5fd_100%)]",
  mint: "bg-[linear-gradient(135deg,#e7f6ee_0%,#f4faf6_100%)]",
  peach: "bg-[linear-gradient(135deg,#fdf0e4_0%,#fdf7f1_100%)]",
  rose: "bg-[linear-gradient(135deg,#fdebee_0%,#fdf5f6_100%)]",
} as const;

export function Stat({
  label,
  value,
  unit,
  sub,
  tone = "sky",
  alert,
  href,
}: {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone?: keyof typeof STAT_TONE;
  /** 값에 주의가 필요하면(빨강 숫자) */
  alert?: boolean;
  href?: string;
}) {
  const body = (
    <>
      <span className="block text-[12px] font-semibold text-[#4c5a80]">{label}</span>
      <span className={`mt-1 block text-[30px] leading-none font-light tracking-[-0.02em] tabular-nums ${alert ? "text-[#c0362c]" : "text-brand-navy"}`}>
        {value}
        {unit && <span className="ml-1 text-[14px] font-semibold text-[#4c5a80]">{unit}</span>}
      </span>
      {sub && <span className="mt-1.5 block text-[11.5px] text-[#7a86a6]">{sub}</span>}
    </>
  );
  const box = `block min-w-0 rounded-xl border border-white px-4 py-3 ${STAT_TONE[tone]}`;
  return href ? (
    <Link href={href} className={`${box} transition-shadow hover:shadow-[0_4px_14px_rgba(31,42,97,0.1)] focus-visible:outline-2 focus-visible:outline-brand-sky`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
