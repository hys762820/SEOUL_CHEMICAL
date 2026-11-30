// 화면 맨 위 안내 띠에 무엇을 띄울지 정한다(표시는 notice-banners.tsx).
//  - HS 코드 확인 필요 N건 (지금 조회할 코드가 HS 목록에 없음) → 누르면 그 품목들
//  - 새 HS부호 파일이 올라왔어요 (매일 실행이 포털 수정일로 찾은 것)
//  - 매년 1월: HS부호 개정 확인 시기 / 2028년 1월: 국제 HS 2028 개정 안내 추가

export type Banner = { key: string; text: string; href?: string; strong?: boolean };

export function buildBanners(opts: { hsIssueCount: number; newHsFileModified: string | null; now: Date }): Banner[] {
  const banners: Banner[] = [];
  if (opts.hsIssueCount > 0) {
    banners.push({
      key: "hs-issues",
      text: `HS 코드 확인 필요 ${opts.hsIssueCount}건 — HS 목록에 없는 코드를 조회하고 있어요. 눌러서 품목을 확인해 주세요.`,
      href: "/regulation?tab=items&hs=issues",
      strong: true,
    });
  }
  if (opts.newHsFileModified) {
    banners.push({
      key: "new-hs-file",
      text: `새 HS부호 파일이 올라왔어요 (수정일 ${opts.newHsFileModified}). 목록을 갱신해 주세요. (방법: regulation.md)`,
    });
  }
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" })
    .format(opts.now)
    .split("-");
  if (month === "01") {
    banners.push({
      key: "january",
      text: "HS부호 개정 확인 시기예요. 새 HS부호 파일을 받아 목록을 갱신해 주세요. (방법: regulation.md)",
    });
    if (year === "2028") {
      banners.push({
        key: "hs2028",
        text: "국제 HS 2028 개정으로 앞 6자리가 바뀔 수 있어요. 28종 전체를 점검해 주세요.",
        strong: true,
      });
    }
  }
  return banners;
}
