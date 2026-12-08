import { createRealG2bClient } from "./real";
import { createSampleG2bClient } from "./sample";
import type { G2bClient } from "./types";

export type { G2bAward, G2bBasis, G2bCatalogItem, G2bClient, G2bContract, G2bFile, G2bLicense, G2bLimits, G2bNotice, G2bNoticeItem, G2bOpening, G2bRank, NoticeQuery } from "./types";

/** 공공데이터포털 인증키(DATA_GO_KR_SERVICE_KEY)가 있으면 실제 구현, 없으면 샘플 구현을 쓴다. */
export function getG2bMode(): "sample" | "real" {
  return process.env.DATA_GO_KR_SERVICE_KEY?.trim() ? "real" : "sample";
}

export function getG2bClient(): G2bClient {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  return key ? createRealG2bClient(key) : createSampleG2bClient();
}
