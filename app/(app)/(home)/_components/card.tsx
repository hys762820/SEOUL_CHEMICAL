// 홈 화면 공통 조각. 흰 카드 · 얇은 테두리 · 옅은 그림자. 카드 머리 = 남색 선 아이콘 · 제목 · 오른쪽 작은 기준 글자 · › (2026-12-06 담당자가 준 그림대로).

import Link from "next/link";
import { formatCollectedAt, type DateValue } from "@/lib/shared/date-format";
import { styles } from "./motion-classes";
import { CountUp } from "./motion";

export type IconName = "regulation" | "news" | "bid" | "delivery" | "fx";

// 아이콘은 Lucide(lucide.dev, ISC)의 같은 이름 그림. 왼쪽 메뉴와 같은 그림을 쓴다(2026-12-12 병합 담당 결정).
const ICON: Record<IconName, React.ReactNode> = {
  // Lucide scale(저울): 왼쪽 메뉴 '규제'와 같음
  regulation: (
    <>
      <path d="M12 3v18M19 8l3 8a5 5 0 0 1-6 0zV7" />
      <path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1M5 8l3 8a5 5 0 0 1-6 0zV7M7 21h10" />
    </>
  ),
  // Lucide newspaper
  news: (
    <>
      <path d="M15 18h-5M18 14h-8M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2" />
      <rect width="8" height="4" x="10" y="6" rx="1" />
    </>
  ),
  // Lucide landmark(관공서 건물, 나라장터)
  bid: <path d="M10 18v-7M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949zM14 18v-7M18 18v-7M3 22h18M6 18v-7" />,
  // Lucide arrow-left-right(주고받는 화살표, 환율)
  fx: <path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />,
  // Lucide truck
  delivery: (
    <>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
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
  "flex min-w-0 flex-col rounded-card shadow-card border border-[#e4e8f0] bg-white";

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
        <path d="m9 18 6-6-6-6" />
      </svg>
    </Link>
  );
}

/** 종류별 색 표시를 늘어놓는 줄: 표시 사이를 짧은 세로선으로 나눈다(2026-12-09 담당자 요청) */
// (Tailwind 가 글자 그대로 찾아야 해서 줄여 쓰지 않는다)
export const CHIP_ROW =
  "inline-flex flex-wrap items-center gap-x-[21px] gap-y-1 [&>*]:relative [&>*:not(:first-child)]:before:absolute [&>*:not(:first-child)]:before:top-1/2 [&>*:not(:first-child)]:before:-left-[11.5px] [&>*:not(:first-child)]:before:h-3.5 [&>*:not(:first-child)]:before:w-[1.5px] [&>*:not(:first-child)]:before:-translate-y-1/2 [&>*:not(:first-child)]:before:rounded-full [&>*:not(:first-child)]:before:bg-[#cdd5e1]";

/** 규제 요약 칸 전용: 종류 4개를 두 칸으로 줄맞춤(둘째 칸 시작 위치가 위·아래 같게), 구분 막대 없음(2026-12-11 UI 통일 세부 1안) */
export const CHIP_GRID = "grid grid-cols-[auto_auto] justify-start gap-x-7 gap-y-1";

/** 종류별 표시(규제 종류 · 입찰 오늘/어제): 색 점 · 이름 · 건수. 글자는 검정, 바탕 없음(2026-12-09 담당자 요청). 0건은 회색 */
export function KindChip({ label, count, dot, href, title }: { label: string; count: number; dot: string; href?: string; title?: string }) {
  // 바탕 없이 점 · 이름 · 건수(규제 · 입찰 같게, 2026-12-09 담당자 요청으로 규제도 다시 이 모양). 0건은 회색
  const className = `inline-flex h-[20px] items-center gap-1.5 text-tag font-semibold whitespace-nowrap transition-colors ${count > 0 ? "text-ink" : "text-faint"} ${
    href ? "hover:text-brand-navy hover:underline underline-offset-2" : ""
  }`;
  const body = (
    <>
      <span className={`size-[7px] rounded-full ${count > 0 ? dot : "bg-[#cfd5df]"}`} aria-hidden />
      {label}
      <b className="font-bold tabular-nums">{count}</b>
    </>
  );
  return href ? (
    <Link href={href} className={className} title={title}>
      {body}
    </Link>
  ) : (
    <span className={className} title={title}>
      {body}
    </span>
  );
}

/** 카드 머리의 자동 수집 시각: '마지막 수집 2026-12-11 07:06'(UI 통일 3단계, 시각이 없으면 날짜만) */
export function MetaStamp({ at }: { at: DateValue }) {
  return <span className="tabular-nums">{formatCollectedAt(at)}</span>;
}

/**
 * 다른 화면으로 가는 버튼(팝업 아래 등). 대시보드의 보조 버튼과 같은 모양: 남색 테두리 · 흰 바탕 · 굵은 글자 · 높이 36px,
 * 마우스를 올리면 옅은 하늘 바탕(2026-12-09 담당자 요청: 글자 링크 대신 버튼).
 */
export function GoButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-brand-navy bg-white px-3.5 text-body font-bold whitespace-nowrap text-brand-navy transition-colors hover:bg-brand-sky-pale focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
    >
      {children}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12h14M12 5l7 7-7 7" />
      </svg>
    </Link>
  );
}

/** 카드: 위 줄에 남색 아이콘 · 제목, 오른쪽에 작은 글자(기준) · › */
export function Card({
  icon,
  title,
  meta,
  lead,
  action,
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
  /**
   * 머리와 함께 위 칸에 두는 내용(넓은 화면에서 카드가 두 줄을 차지할 때, 위 칸 아래 끝을 옆 카드 아래 끝에 맞춘다).
   * 주면 카드가 grid-rows-subgrid 가 되어 [머리 + lead] / [children] 두 칸으로 나뉜다. 부르는 쪽이 row-span-2 를 준다.
   */
  lead?: React.ReactNode;
  /** 머리 오른쪽, › 앞에 두는 작은 버튼(예: 배차 카드의 '예시 화면') */
  action?: React.ReactNode;
  href: string;
  linkLabel: string;
  external?: boolean;
  className?: string;
  /** 나타나는 순서(ms) */
  delay?: number;
  children: React.ReactNode;
}) {
  const head = (
    <header className="mx-5 flex items-center gap-2 border-b border-[#eef1f6] pt-[clamp(12px,calc((100dvh_-_730px)/10_+_12px),16px)] pb-3">
      <Icon name={icon} size={18} className="text-brand-navy" />
      <h2 className="text-card font-bold tracking-[-0.025em] text-ink">{title}</h2>
      <span className="ml-auto min-w-0 truncate text-sub text-faint">{meta}</span>
      {action}
      <OpenLink href={href} label={linkLabel} external={external} />
    </header>
  );
  return (
    <section
      className={`group/card ${SHELL} transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[#d3dcec] hover:shadow-[0_1px_2px_rgba(16,24,64,0.04),0_24px_48px_-24px_rgba(16,24,64,0.32)] motion-reduce:hover:translate-y-0 ${styles.reveal} ${lead ? "min-[1100px]:grid min-[1100px]:grid-rows-subgrid" : ""} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {/* 위아래 여백은 화면이 낮으면 조금 줄인다(730px 12px → 16px). 홈이 스크롤 없이 한 화면에 들어오게 */}
      {/* 머리 밑에 구분선(2026-12-08 담당자 요청: 모든 카드 같게) */}
      {lead ? (
        <div className="flex min-h-0 flex-col">
          {head}
          <div className="flex min-h-0 flex-1 flex-col px-5 pt-2.5">{lead}</div>
        </div>
      ) : (
        head
      )}
      <div className={`flex min-h-0 flex-1 flex-col px-5 pb-[clamp(12px,calc((100dvh_-_730px)/10_+_12px),16px)] ${lead ? "pt-0 max-[1099px]:pt-4" : "pt-2.5"}`}>{children}</div>
    </section>
  );
}

/** 불러오는 동안 */
export function CardSkeleton({ icon, title, className = "" }: { icon: IconName; title: string; className?: string }) {
  return (
    <section className={`${SHELL} ${className}`} aria-busy="true">
      <header className="mx-5 flex items-center gap-2 border-b border-[#eef1f6] pt-4 pb-3">
        <Icon name={icon} size={18} className="text-brand-navy" />
        <h2 className="text-card font-bold tracking-[-0.025em] text-ink">{title}</h2>
      </header>
      <div className="grid gap-2.5 px-5 pt-3 pb-4">
        <div className="h-14 animate-pulse rounded-card bg-[#f1f4f9]" />
        <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#f1f4f9]" />
        <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#f1f4f9]" />
      </div>
    </section>
  );
}

/** 카드 안 "불러오지 못함" */
export function LoadFailed({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-card border border-red-200 bg-red-50 px-3 py-2.5 text-body font-semibold text-red-700">
      {children}
    </p>
  );
}

/** 카드 안 "없음": 회색 상자 없이 옅은 글자 한 줄(카드 안 면을 줄여 깔끔하게, 2026-12-06) */
export function Empty({ children, className = "text-center" }: { children: React.ReactNode; className?: string }) {
  return <p className={`py-1.5 text-sub text-faint ${className}`}>{children}</p>;
}

// ---------- 카드 안 공통 부품(2026-12-06 홈 전체 다시 디자인) ----------
// 모든 카드가 같은 순서를 쓴다: 요약 한 줄(Metric) → 가는 선 + 작은 제목(Section) → 같은 높이의 목록 줄(ROW · LEAD).
// 색은 뜻이 있을 때만 글자색으로 쓴다(긴급 · 마감 임박 · 실패 · 미전달). 알약 · 바탕 상자는 쓰지 않는다.

export const TONE = {
  bad: "text-red-700",
  warn: "text-[#b86200]",
  good: "text-[#1f8a4c]",
  accent: "text-brand-sky",
} as const;

/** 요약 한 줄: 왼쪽 이름 · 아래 작은 설명, 오른쪽 큰 숫자 */
export function Metric({
  label,
  detail,
  value,
  unit,
  muted = false,
  grow = false,
}: {
  label: string;
  detail?: React.ReactNode;
  value: number;
  unit: string;
  /** 0 등 눈에 띌 필요 없는 값이면 숫자를 옅게 */
  muted?: boolean;
  /** 규제 · 입찰 요약처럼 크게. 높이는 고정(2026-12-10 담당자 요청: 목록 줄 수와 상관없이 두 카드가 같은 크기).
   *  2026-12-11: 규제 내역이 두 줄(두 칸 줄맞춤)이라 그게 넘치지 않는 높이로 올리고, 큰 숫자를 안쪽으로 들여 내역과 붙지 않게 */
  grow?: boolean;
}) {
  // 연한 하늘 바탕 칸 안에서 숫자를 크게 · 남색으로(2026-12-08 담당자 요청: 9건 · 2건이 잘 보이게, 오늘 배차 요약 칸과 같은 바탕)
  return (
    <div
      className={`flex items-center rounded-card bg-gradient-to-br from-[#f3f8fd] to-[#eef3fa] ${
        grow ? "h-[91px] flex-none gap-6 py-2.5 pr-7 pl-5" : "gap-4 px-4 py-[clamp(4px,calc((100dvh_-_760px)/20_+_4px),10px)]"
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className={`font-bold tracking-[-0.01em] text-ink ${grow ? "text-body" : "text-body"}`}>{label}</p>
        {detail && <p className={`truncate text-muted ${grow ? "mt-1.5 text-body" : "mt-0.5 text-body"}`}>{detail}</p>}
      </div>
      <p
        className={`flex-none leading-none font-bold tracking-[-0.03em] tabular-nums ${grow ? "text-num" : "text-num"} ${
          muted ? "text-[#b4bacb]" : "text-brand-navy"
        }`}
      >
        <CountUp value={value} />
        <span className={`ml-1 font-bold tracking-normal text-muted ${grow ? "text-body" : "text-body"}`}>{unit}</span>
      </p>
    </div>
  );
}

/** 가는 선 + 작은 제목(오른쪽에 옅은 보조 글자) */
export function Section({ title, right, className = "", children }: { title?: string; right?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={`border-t border-line-soft ${title || right !== undefined ? "mt-2.5 pt-2.5" : "mt-2 pt-1"} ${className}`}>
      {/* 작은 제목이 없으면(규제 · 입찰 목록) 선만 긋고 여백도 조금 줄인다 */}
      {(title || right !== undefined) && (
        <p className="mb-0.5 flex items-center justify-between text-sub font-semibold text-faint">
          {title}
          {right !== undefined && <span className="font-normal tabular-nums">{right}</span>}
        </p>
      )}
      {children}
    </div>
  );
}

/** 목록 한 줄(모든 카드 공통). 줄 높이는 화면 높이에 맞춘다 */
export const ROW =
  "group -mx-2 flex items-center gap-3 rounded-lg px-2 py-[clamp(5px,calc((100dvh_-_750px)/20_+_5px),9px)] transition-colors hover:bg-[#f6f8fc] focus-visible:outline-2 focus-visible:outline-brand-sky";
/** 목록 줄 맨 왼쪽 칸(D-N · 중요도 · 시각 · 기사 등, 같은 너비) */
export const LEAD = "w-12 flex-none text-center text-body font-bold tabular-nums"; // 2026-12-09: 가운데 정렬 · 가장 굵게(긴급 · 주의 · D-N)
/** 목록 줄 가운데 이름 */
export const ROW_TITLE = "min-w-0 flex-1 truncate text-body font-semibold tracking-[-0.01em] text-ink group-hover:text-brand-navy";
/** 목록 줄 오른쪽 옅은 글자 */
export const ROW_SIDE = "flex-none max-w-[38%] truncate text-sub text-faint tabular-nums";

/** 줄 사이 가는 선(첫 줄 위에는 없음). 줄을 숨겨도 마지막 줄 아래에 선이 남지 않게 divide-y 대신 쓴다 */
export const LIST_ITEM = "border-line-soft [&:not(:first-child)]:border-t";
/** 목록 줄 수를 화면 높이에 맞춘다(스크롤 없이 한 화면): 1000px 아래 2줄, 1060px 아래 3줄, 그 위 4줄 */
export const LAST_ROW_SHORT = "[@media(max-height:1000px)]:nth-3:hidden [@media(max-height:1060px)]:nth-4:hidden";

/** D-N 글자: 7일 이내 빨강, 그 밖 남색 */
export function Due({ days }: { days: number | null }) {
  if (days === null) return <span className={`${LEAD} text-faint`}>—</span>;
  // 2026-12-09 담당자 요청: 조금 더 굵고 크게(12 → 13px, 가장 굵게, 숫자 폭 고정)
  return (
    <span className={`w-12 flex-none text-center text-body font-bold tracking-[-0.01em] tabular-nums ${days <= 7 ? TONE.bad : "text-brand-navy"}`}>
      {days <= 0 ? "D-day" : `D-${days}`}
    </span>
  );
}
