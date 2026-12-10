// 이 파일은 "열어도 본문을 다 읽을 수 없는 유료 기사"를 알아보는 역할을 한다. (2026-12-09)
// 배포 사이트 기사 링크 236개를 실제 브라우저로 열어 확인했더니, 아래 언론사는 제목·첫 문단(또는 요약)만 보이고 본문은 유료 회원 전용이었다.
//   - bne IntelliNews(요약만), Bloomberg(첫 문단만), Times of India 유료판(toi-plus), Finimize(가입해야 이어 읽기)
// 기사를 빼지는 않는다(소식 자체는 쓸모가 있다). 언론사 이름 옆에 "(유료)"를 붙이고,
// 주요 소식에서 같은 중요도면 무료 기사를 먼저 둔다(briefing.ts).
// 새 유료 언론사를 찾으면 아래 목록에 더하면 된다.

/** 본문이 유료인 언론사 주소(이 주소이거나 그 하위 주소) */
export const PAYWALL_HOSTS = [
  "bloomberg.com",
  "intellinews.com",
  "finimize.com",
  "wsj.com",
  "ft.com",
  "economist.com",
  "barrons.com",
  "asia.nikkei.com",
  "argusmedia.com",
  "icis.com",
];

/** 같은 언론사 안에서 유료판만 따로 있는 주소 조각 (Times of India 유료판, Economic Times 유료판) */
export const PAYWALL_PATHS = ["/toi-plus/", "/prime/"];

/** 이 기사 링크가 유료 기사인지 */
export function isPaywalled(url: string): boolean {
  let host = "";
  let path = "";
  try {
    const u = new URL(url);
    host = u.hostname.toLowerCase();
    path = u.pathname.toLowerCase();
  } catch {
    return false;
  }
  if (PAYWALL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  return PAYWALL_PATHS.some((p) => path.includes(p));
}

/** 화면에 보일 언론사 글자: 유료 기사면 뒤에 "(유료)"를 붙인다 */
export function pressText(a: { press?: string; url: string }): string {
  const press = a.press || "언론사 정보 없음";
  return isPaywalled(a.url) ? `${press} (유료)` : press;
}
