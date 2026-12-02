// HS 10자리 목록(hs-codes.json, update-hs-list.mjs로 만든다)을 읽는 도구.
// 공개 자료(관세청_HS부호)에서 우리 품목의 6자리 아래 코드만 뽑아 둔 것이다.

import hsList from "./hs-codes.json" with { type: "json" };

export type HsCodeRow = { code: string; nameKo: string; hs6: string };

export type HsList = {
  source: string; // 원본 파일 이름
  sourceModified: string | null; // 원본 파일의 포털 수정일 YYYY-MM-DD
  savedAt: string;
  rows: HsCodeRow[];
};

export const HS_LIST: HsList = hsList as HsList;

/** 코드 → 행. 시험할 때는 list를 바꿔 넘긴다. */
export function hsIndex(list: HsList = HS_LIST): Map<string, HsCodeRow> {
  return new Map(list.rows.map((r) => [r.code, r]));
}

/** 같은 앞 6자리 아래 코드 목록(코드 순). */
export function codesUnder(hs6: string, list: HsList = HS_LIST): HsCodeRow[] {
  return list.rows.filter((r) => r.hs6 === hs6);
}

/** 수정일 a가 b보다 새로우면 true (YYYY-MM-DD 비교). b가 없으면 false. */
export function isNewer(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a > b);
}
