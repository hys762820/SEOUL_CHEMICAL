// 공동주택 공공자료를 어디서 받을지 고른다. 키가 없으면 샘플 구현. 서버에서만 부른다.
// 환경 변수: QUOTE_APT_KEY (공공데이터포털 일반 인증키(Decoding). 단지 목록 · 기본 정보 두 서비스 활용신청 필요)

import { createKaptApartments } from "./real";
import { sampleApartments } from "./sample";
import type { ApartmentSource } from "./types";

export function getApartmentSource(): ApartmentSource {
  const key = process.env.QUOTE_APT_KEY?.trim();
  return key ? createKaptApartments(key) : sampleApartments;
}

export type { AptInfo, AptListItem, ApartmentSource } from "./types";
