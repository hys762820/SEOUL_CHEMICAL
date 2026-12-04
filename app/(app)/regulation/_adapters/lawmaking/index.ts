// 국민참여입법센터(입법예고·행정예고) 어댑터 고르기.
// REGULATION_LAWMAKING_OC(정보공개 신청 계정 ID 의 @ 앞부분)가 있으면 실제 API, 없으면 샘플 구현.

import { createRealLawmakingAdapter } from "./real";
import { createSampleLawmakingAdapter } from "./sample";
import type { LawmakingAdapter, NoticeKind } from "./types";

export type { LawmakingAdapter, LawNotice, NoticeDetail, NoticeKind, NoticeListQuery, NoticeStatus } from "./types";
export { LawmakingAccessError } from "./types";

export function getLawmakingAdapter(): LawmakingAdapter {
  const oc = process.env.REGULATION_LAWMAKING_OC?.trim();
  return oc ? createRealLawmakingAdapter(oc) : createSampleLawmakingAdapter();
}

/**
 * 국민참여입법센터 예고 화면(키 없이 열리는 공개 주소, 2026-12-04 확인: HTTP 200, 본문에 예고명).
 *   입법예고 https://opinion.lawmaking.go.kr/gcom/ogLmPp/{일련번호}
 *   행정예고 https://opinion.lawmaking.go.kr/gcom/admpp/{일련번호}
 */
export function noticePageUrl(kind: NoticeKind, seq: string): string {
  return `https://opinion.lawmaking.go.kr/gcom/${kind === "입법" ? "ogLmPp" : "admpp"}/${encodeURIComponent(seq)}`;
}
