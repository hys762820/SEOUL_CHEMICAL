// 국가법령정보 OPEN API 어댑터 고르기.
// REGULATION_LAW_OC(국가법령정보 OC 값)가 있으면 실제 API, 없으면 샘플 구현.

import { createRealLawAdapter } from "./real";
import { createSampleLawAdapter } from "./sample";
import type { LawAdapter } from "./types";

export type { AdmrulDetail, DownloadedFile, HistoryRange, LawAdapter, LawKind, LawVersion } from "./types";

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
