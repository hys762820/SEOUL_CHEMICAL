// 국가법령정보 OPEN API 어댑터 고르기.
// REGULATION_LAW_OC(국가법령정보 OC 값)가 있으면 실제 API, 없으면 샘플 구현.

import { createRealLawAdapter } from "./real";
import { createSampleLawAdapter } from "./sample";
import type { LawAdapter } from "./types";

export type { AdmrulDetail, BodyText, DownloadedFile, HistoryRange, LawAdapter, LawKind, LawVersion } from "./types";

export function getLawAdapter(): LawAdapter {
  const oc = process.env.REGULATION_LAW_OC?.trim();
  return oc ? createRealLawAdapter(oc) : createSampleLawAdapter();
}

/** 국가법령정보센터 원문 주소(OC 없이 열리는 공개 주소, 2026-11-30 확인). */
export function lawPageUrl(kind: "law" | "admrul", name: string): string {
  return kind === "law"
    ? `https://www.law.go.kr/법령/${encodeURIComponent(name)}`
    : `https://www.law.go.kr/행정규칙/${encodeURIComponent(name.replace(/\s+/g, ""))}`;
}

/**
 * 그 판의 원문·신구법 비교 공개 주소(OC 없음, 2026-12-01 확인: HTTP 200, 본문에 그 공포·발령 번호가 있음).
 *   법령      https://www.law.go.kr/법령/<이름 공백 없이>/(<공포번호>,<공포일자 YYYYMMDD>)
 *   신구법    https://www.law.go.kr/법령/신구법비교/<이름 공백 없이>/(<공포번호>,<공포일자>)   ← 법령만
 *   행정규칙  https://www.law.go.kr/행정규칙/<이름 공백 없이>/(<발령번호>,<발령일자>)
 * 번호·날짜가 틀려도 HTTP 200으로 "한글주소" 안내 쪽이 열리니, 번호·날짜는 API·DB가 준 값만 쓴다.
 */
export function lawVersionUrls(
  kind: "law" | "admrul",
  name: string,
  promulgationNo: string,
  promulgatedOn: string, // YYYY-MM-DD
): { page: string; compare: string | null } {
  const n = encodeURIComponent(name.replace(/\s+/g, ""));
  const v = encodeURIComponent(`(${promulgationNo},${promulgatedOn.replaceAll("-", "")})`);
  // new URL(...).href: 한글 "법령"까지 모두 %로 바꿔, 메일 프로그램이 링크를 중간에서 끊지 않게 한다.
  const href = (path: string) => new URL(path, "https://www.law.go.kr").href;
  return kind === "law"
    ? { page: href(`/법령/${n}/${v}`), compare: href(`/법령/신구법비교/${n}/${v}`) }
    : { page: href(`/행정규칙/${n}/${v}`), compare: null };
}
