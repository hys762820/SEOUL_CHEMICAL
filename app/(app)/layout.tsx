import { signOut } from "@/app/auth/actions";
import { isAuthBypassed, isDeployBypassed } from "@/lib/auth/dev-bypass";
import { AppShell, type MenuItem } from "./app-shell";

// 메뉴. 상단 메뉴 한 줄에 왼쪽 메뉴(sub)를 함께 적는다.
// 새 화면의 주소는 병합 담당자가 해당 메뉴의 sub 에 한 줄씩 추가하고, 그 주소에 page.tsx 를 만든다.
// 예: { href: "/weather/history", label: "발송 이력", icon: "history" },
// 아이콘 이름은 Lucide(lucide.dev) 이름이다. 쓸 수 있는 이름은 app-shell.tsx 의 SubMenuIcon 에 있다.
const MENU: MenuItem[] = [
  {
    href: "/weather",
    label: "기상알림",
    sub: [
      { href: "/weather", label: "강설 예보", icon: "snowflake" },
      { href: "/weather/settings", label: "알림 설정", icon: "bell-ring" },
      { href: "/weather/history", label: "발송 이력", icon: "history" },
    ],
  },
  {
    href: "/news",
    label: "시장동향",
    sub: [
      { href: "/news", label: "뉴스", icon: "newspaper" },
      { href: "/news/settings", label: "품목·키워드", icon: "tags" },
      { href: "/regulation", label: "규제", icon: "scale" },
    ],
  },
  {
    href: "/bid",
    label: "나라장터 입찰",
    sub: [
      { href: "/bid", label: "입찰 공고", icon: "megaphone" },
      { href: "/bid/result", label: "개찰 결과", icon: "trophy" },
      { href: "/bid/trend", label: "낙찰 단가", icon: "chart-line" },
      { href: "/bid/company", label: "업체 분석", icon: "building-2" },
    ],
  },
  {
    href: "/quote",
    label: "견적",
    sub: [
      { href: "/quote", label: "접수", icon: "inbox" },
      { href: "/quote/template", label: "견적서", icon: "file-text" },
      { href: "/quote/history", label: "이력관리", icon: "history" },
    ],
  },
  {
    href: "/quote/delivery",
    label: "배차",
    sub: [
      { href: "/quote/delivery", label: "배차", icon: "truck" },
      { href: "/quote/delivery/admin", label: "관리자 모드", icon: "user-cog" },
      { href: "/quote/delivery/ops", label: "운영 관리", icon: "settings-2" },
    ],
  },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppShell
        menu={MENU}
        headerRight={
          // 배포 사이트를 로그인 없이 연 상태(AUTH_BYPASS_DEPLOY): 로그아웃할 세션도 없고 표시도 하지 않는다
          isDeployBypassed() ? null : isAuthBypassed() ? (
            // 로컬 개발 서버에서 로그인을 건너뛴 상태. 로그아웃할 세션이 없으므로 표시만 한다.
            <span className="rounded-md border border-[#e0a100] bg-[#fff7e0] px-3 py-1 text-[12.5px] font-semibold text-[#7a5200]">
              로그인 생략 중
            </span>
          ) : (
          <form action={signOut}>
            <button
              type="submit"
              className="cursor-pointer rounded-md border border-line bg-white px-3 py-1 text-[12.5px] font-semibold text-muted hover:bg-[#eef1f7] hover:text-brand-navy focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
            >
              로그아웃
            </button>
          </form>
          )
        }
      >
        {children}
      </AppShell>
    </>
  );
}
