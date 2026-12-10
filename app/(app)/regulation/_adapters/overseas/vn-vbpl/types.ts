// 베트남 국가 법률 데이터베이스(vbpl.vn) 보조 확인 어댑터의 인터페이스(2026-12-10, 12단계).
// 새 문서를 찾는 출처가 아니라, 이미 저장한 베트남 문서(vn-congbao·vn-vanban)의 효력 상태·시행일을 확인한다.

import type { SitemapEntry, VbplDoc } from "./parse";

export type { SitemapEntry, VbplDoc } from "./parse";

export interface VbplAdapter {
  readonly mode: "sample" | "real";
  /** 중앙 사이트맵 전부(색인 1번 + 중앙 파일 2번) */
  centralSitemap(): Promise<SitemapEntry[]>;
  /** 상세 화면 1번. initialDoc 을 못 읽으면 null, 요청 실패는 throw */
  detail(url: string): Promise<VbplDoc | null>;
  readonly calls: number;
}
