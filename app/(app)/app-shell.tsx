"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SettingsButton } from "./settings/_components/settings-button";
import { GlobalBell } from "./weather/_components/global-bell";

/** 왼쪽 메뉴 아이콘. 이름은 Lucide(lucide.dev)의 아이콘 이름과 같다. */
export type SubMenuIcon = LucideMenuIcon | OldMenuIcon;
type LucideMenuIcon =
  | "snowflake"
  | "bell-ring"
  | "history"
  | "newspaper"
  | "tags"
  | "scale"
  | "megaphone"
  | "trophy"
  | "chart-line"
  | "building-2"
  | "inbox"
  | "file-text"
  | "truck"
  | "user-cog"
  | "settings-2";
/** 예전에 직접 그린 아이콘. 다른 브랜치에서 메뉴를 더할 때 깨지지 않게 남겨 둔다. 새 메뉴에는 쓰지 않는다. */
type OldMenuIcon = "snow" | "clock" | "sliders" | "chart" | "news" | "list" | "award" | "doc" | "clipboard";

export type MenuItem = {
  /** 상단 메뉴를 눌렀을 때 가는 주소 */
  href: string;
  label: string;
  /** 이 메뉴에 들어가면 왼쪽에 보이는 메뉴. 첫 줄은 보통 href 와 같은 주소다. */
  sub: { href: string; label: string; icon: SubMenuIcon }[];
};

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

/**
 * 화면 틀: 위쪽에 로고와 상단 메뉴, 메뉴에 들어가면 왼쪽에 그 메뉴의 하위 메뉴.
 * 오른쪽 위 자리(headerRight)에는 로그아웃 버튼 같은 것을 넣는다.
 */
export function AppShell({
  menu,
  headerRight,
  children,
}: {
  menu: MenuItem[];
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  // 지금 주소가 어느 상단 메뉴에 속하는지: 메뉴 주소나 하위 메뉴 주소 아래에 있으면 그 메뉴다.
  // 여러 메뉴가 맞으면 가장 길게 맞는 주소의 메뉴 (/quote/delivery 는 /quote 가 아니라 배차)
  const matchLen = (item: MenuItem) =>
    Math.max(-1, ...[item.href, ...item.sub.map((s) => s.href)].filter((href) => under(pathname, href)).map((href) => href.length));
  const current = menu.reduce<MenuItem | undefined>((best, item) => (matchLen(item) > (best ? matchLen(best) : -1) ? item : best), undefined);
  // 왼쪽 메뉴는 가장 길게 맞는 주소 하나만 켠다. (/news/settings 에서 /news 가 같이 켜지지 않게)
  const subActive = current?.sub
    .filter((item) => under(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="flex min-h-screen flex-1 flex-col bg-canvas font-pretendard text-[14px] leading-[1.55] tracking-[-0.01em] text-ink antialiased">
      {/* 왼쪽 여백(24px)은 왼쪽 메뉴의 아이콘 시작 위치와 같다. 높이(64px)는 아래 왼쪽 메뉴의 top-16 과 맞춘다. */}
      <header className="sticky top-0 z-10 flex min-h-16 flex-wrap items-center gap-10 border-b border-line bg-white px-6 max-[720px]:gap-0 max-[720px]:px-4 max-[720px]:pt-2">
        <Link href="/" aria-label="서울케미칼 홈" className="flex items-center rounded-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky">
          <Image src="/brand/seoul-chemical-color.svg" alt="서울케미칼" width={100} height={38} priority />
        </Link>
        <nav aria-label="상단 메뉴" className="flex flex-wrap gap-7 max-[720px]:w-full max-[720px]:flex-nowrap max-[720px]:gap-4 max-[720px]:overflow-x-auto">
          {menu.map((item) => {
            const active = item === current;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`border-b-[3px] px-0.5 py-[19px] text-[14.5px] whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky max-[720px]:py-2.5 ${
                  active ? "border-brand-sky font-extrabold text-brand-navy" : "border-transparent font-semibold text-muted hover:text-brand-navy"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        {headerRight && <div className="ml-auto flex items-center gap-3 max-[720px]:hidden">{headerRight}</div>}
      </header>

      <div className="flex flex-1 max-[720px]:block">
        {current && (
          // 왼쪽 메뉴: 화면 왼쪽 끝에 붙고, 오른쪽 선으로 본문과 나뉜다. 좁은 화면에서는 본문 위의 가로 줄이 된다.
          // 여닫을 때 너비가 0.2초 동안 부드럽게 바뀐다(움직임 줄이기 설정이면 바로 바뀐다). 넘치는 메뉴 글자는 잘라 낸다
          // (overflow-x-clip 은 스크롤 상자를 만들지 않아 아래 sticky 가 그대로 동작한다).
          <aside
            className={`min-w-0 flex-none overflow-x-clip border-r border-line bg-white transition-[width] duration-200 ease-out motion-reduce:transition-none max-[720px]:w-auto max-[720px]:border-r-0 max-[720px]:border-b ${
              collapsed ? "w-14" : "w-[200px]"
            }`}
          >
            {/* 세로로만 내려 본다. 가로는 숨겨 여닫는 동안 가로 스크롤 막대가 생기지 않게 한다. */}
            <div className="sticky top-16 flex h-[calc(100vh-4rem)] flex-col overflow-x-hidden overflow-y-auto max-[720px]:static max-[720px]:h-auto max-[720px]:flex-row max-[720px]:items-center">
              {/* 여닫는 화살표. 좁은 화면에서는 메뉴를 늘 펼쳐 두므로 숨긴다. */}
              {/* 펼치면 오른쪽 끝, 접으면(56px) 아이콘과 같은 가운데 줄에 둔다. */}
              <div className={`flex pt-2.5 max-[720px]:hidden ${collapsed ? "justify-center" : "justify-end pr-1.5"}`}>
                <button
                  type="button"
                  aria-controls="sub-menu"
                  aria-expanded={!collapsed}
                  aria-label={`${current.label} 메뉴 ${collapsed ? "펼치기" : "접기"}`}
                  title={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
                  onClick={() => setCollapsed((value) => !value)}
                  // 눌렀을 때 파란 테두리를 두지 않는다. 키보드로 왔을 때는 옅은 바탕으로 자리를 알린다.
                  className="grid size-7 cursor-pointer place-items-center rounded-md text-faint outline-none hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:bg-[#e3e8f2] focus-visible:text-brand-navy"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={collapsed ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6"} />
                  </svg>
                </button>
              </div>
              <nav
                id="sub-menu"
                aria-label={`${current.label} 메뉴`}
                // 접으면 아이콘만 가운데에 남긴다(이름은 마우스를 올리면 보이고, 화면 읽기 프로그램에는 그대로 읽힌다). 2026-12-05 담당자 요청.
                // 좁은 화면에서는 늘 펼친 모양이다.
                className={`grid gap-1 pt-1.5 pb-4 max-[720px]:flex max-[720px]:w-auto max-[720px]:min-w-0 max-[720px]:flex-1 max-[720px]:overflow-x-auto max-[720px]:px-4 max-[720px]:py-2 ${
                  collapsed ? "w-14 px-2" : "w-[200px] px-3"
                }`}
              >
                {current.sub.map((item) => {
                  const active = item.href === subActive;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`flex items-center gap-2.5 rounded-[9px] font-semibold whitespace-nowrap focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-brand-sky max-[720px]:px-2.5 max-[720px]:py-[7px] ${
                        collapsed ? "mx-auto size-10 justify-center px-0 max-[720px]:mx-0 max-[720px]:size-auto max-[720px]:justify-start" : "px-3 py-2.5"
                      } ${active ? "bg-brand-navy text-white" : "text-muted hover:bg-[#eef1f7] hover:text-brand-navy"}`}
                    >
                      {/* 접으면 아이콘을 톱니바퀴(24px)와 어울리게 22px 로 키운다 */}
                      <SubIcon name={item.icon} size={collapsed ? 22 : 17} />
                      <span className={collapsed ? "min-[721px]:sr-only" : undefined}>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
              {/* 환경설정(톱니바퀴): 넓으면 화면 왼쪽 아래 구석에 고정(버튼 쪽에서 정한다), 좁으면 메뉴 줄 오른쪽 끝.
                  팝업과 저장은 app/(app)/settings/ (2026-12-04 팀 합의, 접수및견적 담당). 지금은 각 탭에 영향 없음. */}
              <div className="flex-none max-[720px]:pr-2">
                {/* 접으면 톱니바퀴도 접힌 메뉴(56px) 가운데에 놓인다. */}
                <SettingsButton compact={collapsed} />
              </div>
            </div>
          </aside>
        )}
        <main className="min-w-0 flex-1 px-8 py-6 max-[720px]:px-4 max-[720px]:py-3.5">
          <div className="mx-auto w-full max-w-[1480px]">{children}</div>
        </main>
      </div>
      {/* 기상 내부 알림 종 버튼: 기상알림 밖의 모든 탭에서도 같은 자리(오른쪽 위)에 보인다. 기상알림 안에서는 기상 화면의 종이 보인다 (2026-12-05, 기상 담당) */}
      <GlobalBell />
    </div>
  );
}

// Lucide 아이콘(ISC). 그림은 lucide.dev 의 같은 이름 아이콘을 옮겼다(2026-12-12, 병합 담당 승인).
const ICON_PATHS: Record<SubMenuIcon, React.ReactNode> = {
  snowflake: (
    <>
      <path d="m10 20-1.25-2.5L6 18M10 4 8.75 6.5 6 6M14 20l1.25-2.5L18 18M14 4l1.25 2.5L18 6" />
      <path d="m17 21-3-6h-4M17 3l-3 6 1.5 3M2 12h6.5L10 9M20 10l-1.5 2 1.5 2" />
      <path d="M22 12h-6.5L14 15M4 10l1.5 2L4 14M7 21l3-6-1.5-3M7 3l3 6h4" />
    </>
  ),
  "bell-ring": (
    <path d="M10.268 21a2 2 0 0 0 3.464 0M22 8c0-2.3-.8-4.3-2-6M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326M4 2C2.8 3.7 2 5.7 2 8" />
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5M12 7v5l4 2" />
    </>
  ),
  newspaper: (
    <>
      <path d="M15 18h-5M18 14h-8M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2" />
      <rect width="8" height="4" x="10" y="6" rx="1" />
    </>
  ),
  tags: (
    <>
      <path d="M13.172 2a2 2 0 0 1 1.414.586l6.71 6.71a2.4 2.4 0 0 1 0 3.408l-4.592 4.592a2.4 2.4 0 0 1-3.408 0l-6.71-6.71A2 2 0 0 1 6 9.172V3a1 1 0 0 1 1-1zM2 7v6.172a2 2 0 0 0 .586 1.414l6.71 6.71a2.4 2.4 0 0 0 3.191.193" />
      <circle cx="10.5" cy="6.5" r=".5" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3v18M19 8l3 8a5 5 0 0 1-6 0zV7" />
      <path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1M5 8l3 8a5 5 0 0 1-6 0zV7M7 21h10" />
    </>
  ),
  megaphone: (
    <>
      <path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
      <path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14M8 6v8" />
    </>
  ),
  trophy: (
    <>
      <path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16" />
      <path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" />
      <path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" />
    </>
  ),
  "chart-line": (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <path d="m19 9-5 5-4-4-3 3" />
    </>
  ),
  "building-2": (
    <>
      <path d="M10 12h4M10 8h4M14 21v-3a2 2 0 0 0-4 0v3" />
      <path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" />
      <path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
    </>
  ),
  inbox: (
    <>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11" />
    </>
  ),
  "file-text": (
    <>
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5M10 9H8M16 13H8M16 17H8" />
    </>
  ),
  truck: (
    <>
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </>
  ),
  "user-cog": (
    <>
      <path d="M10 15H6a4 4 0 0 0-4 4v2M14.305 16.53l.923-.382M15.228 13.852l-.923-.383M16.852 12.228l-.383-.923M16.852 17.772l-.383.924M19.148 12.228l.383-.923M19.53 18.696l-.382-.924M20.772 13.852l.924-.383M20.772 16.148l.924.383" />
      <circle cx="18" cy="15" r="3" />
      <circle cx="9" cy="7" r="4" />
    </>
  ),
  "settings-2": (
    <>
      <path d="M14 17H5M19 7h-9" />
      <circle cx="17" cy="17" r="3" />
      <circle cx="7" cy="7" r="3" />
    </>
  ),
  // 아래는 예전에 직접 그린 아이콘(OldMenuIcon)
  snow: <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18" />
      <path d="m7 15 4-4 3 3 5-6" />
    </>
  ),
  news: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 8h10M7 12h10M7 16h6" />
    </>
  ),
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  award: (
    <>
      <circle cx="12" cy="9" r="5" />
      <path d="m9 13.5-1.5 7L12 18l4.5 2.5-1.5-7" />
    </>
  ),
  doc: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  clipboard: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
      <path d="m9 14 2 2 4-4" />
    </>
  ),
};

function SubIcon({ name, size = 17 }: { name: SubMenuIcon; size?: number }) {
  return (
    <svg className="flex-none" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}
