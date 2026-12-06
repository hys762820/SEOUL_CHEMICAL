// 통관포털 이용약관 제15·16조: 회사 사용은 관세청 사전 승낙 필요 → 쓰지 않음(2026-12-05, 40단계). 지우지 않고 어디서도 부르지 않는다.
// 관세청 UNI-PASS OpenAPI HS부호 조회(API018) 어댑터의 인터페이스. (시험 중: 화면·매일 비교에는 아직 쓰지 않는다)

import type { RawResponse } from "../data-go-kr/common";

/** 응답의 hsSgnSrchRsltVo 한 줄. 같은 HS에 세종부호별로 여러 줄이 올 수 있다. */
export type HsSgnRow = {
  hsSgn: string; // HS부호 10자리
  korePrnm: string; // 한글품명
  englPrnm: string; // 영문품명
  txrt: string; // 세율
  txtpSgn: string; // 세종부호 (예: A 기본세율, FAS1 …)
  qtyUt: string; // 수량단위
  wghtUt: string; // 중량단위
};

export type HsSgnResult = {
  total: number | null; // tCnt (없으면 null)
  notice: string; // ntceInfo 안내(오류 안내). 비어 있으면 정상
  rows: HsSgnRow[];
  raw: RawResponse; // 응답 원문(인증키 없음)
};

export interface UnipassHsAdapter {
  readonly source: "sample" | "real";
  /** HS 10자리로 조회(완전히 같아야 조회됨). koenTp(기본 1 한글)도 필수다. */
  searchByCode(hsSgn: string, koenTp?: "1" | "2"): Promise<HsSgnResult>;
  /** 물품명으로 조회. koenTp 1 한글, 2 영문. */
  searchByName(prnm: string, koenTp: "1" | "2"): Promise<HsSgnResult>;
}
