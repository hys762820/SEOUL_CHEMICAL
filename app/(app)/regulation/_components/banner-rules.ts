// 화면 맨 위 안내 띠에 무엇을 띄울지 정한다(표시는 notice-banners.tsx).
//  - HS 코드 확인 필요 N건 (지금 조회할 코드가 HS 목록에 없음) → 누르면 그 품목들
//  - 새 HS부호 파일이 올라왔어요 / 새 표준품명 파일이 올라왔어요 (매일 실행이 포털 수정일로 찾은 것, 표준품명은 2026-12-05 40단계)
//  - HS 코드 점검: 없는 번호 (매일 HS 점검(UNI-PASS)이 찾던 것. 2026-12-05 40단계에 UNI-PASS 를 없애 더 나오지 않는다)
//  - 감시 목록에 없는 법령 (세관장확인 지금 기준에 나오지만 법령 감시 목록에 없는 법령. 품목을 더하면 생길 수 있다)
//  - 매년 1월: HS부호 개정 확인 시기 / 2028년 1월: 국제 HS 2028 개정 안내 추가

import { hsGoneAdvice } from "../_lib/hs-check";

export type Banner = { key: string; text: string; href?: string; strong?: boolean };

export function buildBanners(opts: {
  hsIssueCount: number;
  newHsFileModified: string | null;
  newStdFileModified?: string | null; // 새 표준품명 파일(2026-12-05 40단계)
  now: Date;
  hsApiMissing?: { text: string; custom: boolean }[]; // text = "코드(번호. 품명)", custom = 추가 품목
  unwatchedLaws?: string[]; // 법령 이름
}): Banner[] {
  const banners: Banner[] = [];
  if (opts.hsApiMissing?.length) {
    banners.push({
      key: "hs-api-missing",
      text: `HS 코드 점검: 없는 번호 ${opts.hsApiMissing.map((m) => m.text).join(", ")} — ${hsGoneAdvice(opts.hsApiMissing)}`,
      href: "/regulation?tab=items",
      strong: true,
    });
  }
  if (opts.unwatchedLaws?.length) {
    banners.push({
      key: "unwatched-laws",
      text: `감시 목록에 없는 법령: ${opts.unwatchedLaws.join(", ")} — 품목의 세관장확인 요건에 나오지만 법령 개정을 매일 확인하지 않는 법령이에요.`,
      strong: true,
    });
  }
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
      text: `새 HS부호 파일이 올라왔어요 (수정일 ${opts.newHsFileModified}). 목록을 갱신해 주세요.`,
    });
  }
  if (opts.newStdFileModified) {
    banners.push({
      key: "new-std-file",
      text: `새 표준품명 파일이 올라왔어요 (수정일 ${opts.newStdFileModified}). 목록을 갱신해 주세요.`,
    });
  }
  const [year, month] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" })
    .format(opts.now)
    .split("-");
  if (month === "01") {
    banners.push({
      key: "january",
      text: "HS부호 개정 확인 시기예요. 새 HS부호 파일을 받아 목록을 갱신해 주세요.",
    });
    if (year === "2028") {
      banners.push({
        key: "hs2028",
        text: "국제 HS 2028 개정으로 앞 6자리가 바뀔 수 있어요. 관리 품목 전체를 점검해 주세요.",
        strong: true,
      });
    }
  }
  return banners;
}
