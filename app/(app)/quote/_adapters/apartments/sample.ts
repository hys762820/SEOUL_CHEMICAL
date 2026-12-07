// 샘플 구현(QUOTE_APT_KEY 없음). 가명 단지 2곳과 가짜 번호만 준다.

import type { AptInfo, AptListItem, ApartmentSource } from "./types";

const LIST: AptListItem[] = [
  { kaptCode: "S0000001", name: "가나1단지아파트", sido: "서울특별시", sigungu: "가나구", dong: "가나동", bjdCode: "" },
  { kaptCode: "S0000002", name: "다라마을아파트", sido: "경기도", sigungu: "다라시", dong: "다라동", bjdCode: "" },
];

const INFO: Record<string, AptInfo> = {
  S0000001: { kaptCode: "S0000001", name: "가나1단지아파트", roadAddress: "서울특별시 가나구 가나로 1", jibunAddress: "", tel: "02-0000-0001", fax: "02-0000-0002" },
  S0000002: { kaptCode: "S0000002", name: "다라마을아파트", roadAddress: "경기도 다라시 다라로 2", jibunAddress: "", tel: "031-000-0003", fax: "031-000-0004" },
};

export const sampleApartments: ApartmentSource = {
  isSample: true,
  async listPage(pageNo) {
    return { items: pageNo === 1 ? LIST : [], total: LIST.length };
  },
  async info(kaptCode) {
    return INFO[kaptCode] ?? null;
  },
};
