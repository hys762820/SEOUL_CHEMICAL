// 베트남 정부 포털 법령 초안 의견수렴 어댑터의 인터페이스(2026-12-10, 11단계). 다른 해외 출처(OverseasSiteAdapter)와 달리
// 의견수렴 기간·첨부를 다룬다. 06:30 해외 확인은 SITES 가 아니라 vn-drafts.ts runDraftCheck 로 부른다(2026-12-11, 105단계).

import type { DraftDetail, DraftListPage } from "./parse";

export type { DraftAttachment, DraftDetail, DraftListItem, DraftListPage } from "./parse";

export interface DraftAdapter {
  readonly mode: "sample" | "real";
  /** 목록 첫 화면 1번(의견수렴 중 전부 + 마감 최근 10건) */
  firstPage(): Promise<DraftListPage>;
  /** 마감 표 다음 쪽 1번(postback, 앞 쪽의 숨은 칸이 필요) */
  nextClosedPage(prev: DraftListPage): Promise<DraftListPage>;
  /** 상세 1번(부처·게시일). 읽을 수 없으면 null, 요청 실패는 throw */
  detail(id: string, url: string): Promise<DraftDetail | null>;
  readonly calls: number;
}
