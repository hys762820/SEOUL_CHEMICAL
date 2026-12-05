// 홈의 분야 카드 틀: 위 줄(분야 이름 · 기준 시각 · 바로가기), 아래 내용.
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

/** 분야마다 아이콘 색(옅은 바탕 + 진한 선) */
const ICON_TONE: Record<CardIcon, string> = {
  news: "bg-[#ebf2fe] text-[#1e4fb8]",
  regulation: "bg-[#f3effd] text-[#5a3fc0]",
  bid: "bg-[#e9f7ee] text-[#1e7a3e]",
  delivery: "bg-[#fff3e3] text-[#b45d06]",
};

export function HomeCard({
  icon,
  title,
  meta,
  href,
  linkLabel,
  children,
}: {
  icon: CardIcon;
  title: string;
  /** 제목 옆 작은 글자(예: "12.05 11:17 기준") */
  meta?: React.ReactNode;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-line bg-white">
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line-soft px-5 py-3.5 max-[480px]:px-4">
        <span className={`grid size-8 flex-none place-items-center rounded-lg ${ICON_TONE[icon]}`}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICON_PATH[icon]}
          </svg>
        </span>
        <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
        {meta && <span className="text-[12px] text-faint">{meta}</span>}
        <Link
          href={href}
          className="ml-auto rounded-md px-1.5 py-0.5 text-[12.5px] font-semibold whitespace-nowrap text-muted hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-sky"
        >
          {linkLabel} →
        </Link>
      </header>
      <div className="flex-1 px-5 py-4 max-[480px]:px-4">{children}</div>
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
    <section className="flex min-w-0 flex-col rounded-xl border border-line bg-white" aria-busy="true">
      <header className="flex items-center gap-2.5 border-b border-line-soft px-5 py-3.5 max-[480px]:px-4">
        <span className={`grid size-8 flex-none place-items-center rounded-lg ${ICON_TONE[icon]}`}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICON_PATH[icon]}
          </svg>
        </span>
        <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
      </header>
      <div className="grid gap-2.5 px-5 py-4 max-[480px]:px-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-[#eef1f6]" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-[#eef1f6]" />
        <div className="h-4 w-3/5 animate-pulse rounded bg-[#eef1f6]" />
      </div>
    </section>
  );
}

/** 카드 안 "불러오지 못함" 문구 */
export function LoadFailed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-[#f4cccc] bg-[#fdf3f3] px-3 py-2.5 text-[13px] font-semibold text-[#b02a2a]">
      {children}
    </p>
  );
}

/** 카드 안 "없음" 문구 */
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-3 text-[13px] text-faint">{children}</p>;
}

/** 숫자 한 칸(큰 숫자 + 이름) */
export function Stat({
  label,
  value,
  unit,
  sub,
  tone = "plain",
  href,
}: {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone?: "plain" | "warn" | "bad";
  href?: string;
}) {
  const color = tone === "bad" ? "text-[#c0362c]" : tone === "warn" ? "text-[#b45d06]" : "text-ink";
  const body = (
    <>
      <span className="block text-[12px] font-semibold text-muted">{label}</span>
      <span className={`mt-0.5 block text-[22px] leading-tight font-extrabold tabular-nums ${color}`}>
        {value}
        {unit && <span className="ml-0.5 text-[13px] font-bold text-muted">{unit}</span>}
      </span>
      {sub && <span className="mt-0.5 block text-[11.5px] text-faint">{sub}</span>}
    </>
  );
  const box = "block min-w-0 rounded-lg border border-line-soft bg-[#fafbfd] px-3 py-2.5";
  return href ? (
    <Link href={href} className={`${box} hover:border-[#c9d6ea] hover:bg-[#f3f7fd] focus-visible:outline-2 focus-visible:outline-brand-sky`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}
