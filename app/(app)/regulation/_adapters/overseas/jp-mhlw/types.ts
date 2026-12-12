// 일본 후생노동성 "직장 화학물질 대책" 新着 어댑터 인터페이스(2026-12-10, 91단계).

import type { MhlwDetail, MhlwNews } from "./parse";

export type { MhlwDetail, MhlwNews } from "./parse";

export interface MhlwAdapter {
  readonly mode: "sample" | "real";
  /** 직장 화학물질 대책 화면 1번 → 新着 줄 */
  shinchaku(): Promise<MhlwNews[]>;
  /** 연결 화면(HTML) 1번. PDF·후생성 밖 주소는 부르지 않는다. 못 읽으면 null */
  detail(url: string): Promise<MhlwDetail | null>;
  readonly calls: number;
}
