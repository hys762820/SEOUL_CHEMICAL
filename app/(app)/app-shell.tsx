"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { SettingsButton } from "./settings/_components/settings-button";
import { GlobalBell } from "./weather/_components/global-bell";

export type SubMenuIcon = "snow" | "clock" | "sliders" | "chart" | "news" | "list" | "award" | "doc" | "truck" | "clipboard";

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

const ICON_PATHS: Record<SubMenuIcon, React.ReactNode> = {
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
  truck: (
    <>
      <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z" />
      <circle cx="7.5" cy="17.5" r="1.8" />
      <circle cx="17.5" cy="17.5" r="1.8" />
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
