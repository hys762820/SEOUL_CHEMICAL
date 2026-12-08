// 기업 공시 정보를 어디서 받을지 고른다. 키가 없으면 샘플 구현. 서버에서만 부른다.
// 환경 변수: QUOTE_DART_KEY (OpenDART 인증키, opendart.fss.or.kr 에서 신청)

import { createDartCompanies } from "./real";
import { sampleCompanies } from "./sample";
import type { CompanySource } from "./types";

export function getCompanySource(): CompanySource {
  const key = process.env.QUOTE_DART_KEY?.trim();
  return key ? createDartCompanies(key) : sampleCompanies;
}

export type { CompanySource, CorpInfo, CorpListItem } from "./types";
