// 통관포털 이용약관 제15·16조: 회사 사용은 관세청 사전 승낙 필요 → 쓰지 않음(2026-12-05, 40단계). 지우지 않고 어디서도 부르지 않는다.
// 실제 구현: 관세청 UNI-PASS OpenAPI HS부호 조회(API018) — MYC_OpenAPI 연계가이드 v4.2 기준.
//   GET https://unipass.customs.go.kr:38010/ext/rest/hsSgnQry/searchHsSgn   (IP 말고 도메인, TLS 1.2 이상)
//   crkyCn=인증키, hsSgn=HS 10자리(완전히 같아야 조회) 또는 prnm=물품명, koenTp=1(한글)/2(영문)
//   koenTp는 hsSgn으로 조회할 때도 필수다(없으면 ntceInfo "한영구분(koenTp)은 필수입력입니다.", tCnt -1. 2026-12-01 실제 응답).
// 응답(XML): <hsSgnSrchRtnVo><ntceInfo/><tCnt>건수</tCnt><hsSgnSrchRsltVo>…</hsSgnSrchRsltVo>…</hsSgnSrchRtnVo>
//   hsSgnSrchRsltVo: hsSgn, korePrnm, englPrnm, txrt, txtpSgn, qtyUt, wghtUt
// 인증키는 요청 주소에만 넣고, 출력·오류에는 crkyCn=*** 로 가린 주소와 키를 지운 본문만 쓴다(공통 도구 callDataGoKr).
// 일시 오류 다시 시도도 공통 도구 규칙 그대로(2초 쉬고 최대 2번). 호출 사이 쉬기(0.3초)는 부르는 쪽이 한다.

import { callDataGoKr, xmlTag } from "../data-go-kr/common";
import type { RawResponse } from "../data-go-kr/common";
import type { HsSgnResult, HsSgnRow, UnipassHsAdapter } from "./types";

const ENDPOINT = "https://unipass.customs.go.kr:38010/ext/rest/hsSgnQry/searchHsSgn";
const API_NAME = "UNI-PASS HS부호 조회 API";

/** 이 응답 모양만 읽는다(패키지 없음). */
export function parseHsSgnXml(raw: RawResponse): HsSgnResult {
  const body = raw.body;
  const tCnt = xmlTag(body, "tCnt");
  const rows: HsSgnRow[] = [...body.matchAll(/<hsSgnSrchRsltVo>([\s\S]*?)<\/hsSgnSrchRsltVo>/g)].map((m) => ({
    hsSgn: xmlTag(m[1], "hsSgn"),
    korePrnm: xmlTag(m[1], "korePrnm"),
    englPrnm: xmlTag(m[1], "englPrnm"),
    txrt: xmlTag(m[1], "txrt"),
    txtpSgn: xmlTag(m[1], "txtpSgn"),
    qtyUt: xmlTag(m[1], "qtyUt"),
    wghtUt: xmlTag(m[1], "wghtUt"),
  }));
  return {
    total: /^\d+$/.test(tCnt) ? Number(tCnt) : null,
    notice: xmlTag(body, "ntceInfo"),
    rows,
    raw,
  };
}

export function createRealAdapter(key: string): UnipassHsAdapter {
  const call = (params: Record<string, string>, label: string) =>
    callDataGoKr({ endpoint: ENDPOINT, keyParam: "crkyCn", key, params, label, apiName: API_NAME });
  return {
    source: "real",
    async searchByCode(hsSgn: string, koenTp: "1" | "2" = "1"): Promise<HsSgnResult> {
      if (!/^\d{10}$/.test(hsSgn)) throw new Error(`HS 10자리 형식이 아닙니다: ${hsSgn}`);
      return parseHsSgnXml(await call({ hsSgn, koenTp }, `hsSgn ${hsSgn}`));
    },
    async searchByName(prnm: string, koenTp: "1" | "2"): Promise<HsSgnResult> {
      return parseHsSgnXml(await call({ prnm, koenTp }, `prnm ${prnm}`));
    },
  };
}
