// 샘플 구현(QUOTE_DART_KEY 없음). 가명 회사 2곳과 가짜 번호만 준다.

import type { CompanySource, CorpInfo, CorpListItem } from "./types";

const LIST: CorpListItem[] = [
  { corpCode: "S0000101", name: "가나상사", stockCode: "000001" },
  { corpCode: "S0000102", name: "다라산업", stockCode: "" },
];

const INFO: Record<string, CorpInfo> = {
  S0000101: { corpCode: "S0000101", name: "가나상사(주)", address: "서울특별시 가나구 가나로 11", tel: "02-0000-0011", fax: "02-0000-0012" },
  S0000102: { corpCode: "S0000102", name: "다라산업(주)", address: "경기도 다라시 다라로 22", tel: "031-000-0013", fax: "" },
};

export const sampleCompanies: CompanySource = {
  isSample: true,
  async list() {
    return LIST;
  },
  async info(corpCode) {
    return INFO[corpCode] ?? null;
  },
};
