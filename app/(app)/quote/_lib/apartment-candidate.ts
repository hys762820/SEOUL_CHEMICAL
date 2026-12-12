// 공동주택 공공자료(quote_apartments) 한 줄 → 번호 조회 후보. DB 를 쓰지 않는 순수 함수(테스트용으로 따로 둔다).

import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { splitAddress } from "../_adapters/place-phone/address";
import { formatPhone } from "./format";

export type AptRow = {
  kapt_code: string;
  name: string;
  sido: string | null;
  sigungu: string | null;
  dong: string | null;
  road_address: string | null;
  jibun_address: string | null;
  tel: string | null;
  fax: string | null;
  tel_digits: string | null;
  fax_digits: string | null;
};

/** 표의 한 줄 → 번호 조회 후보(주소는 접수 칸에 맞게 나눈다) */
export function apartmentCandidate(row: AptRow, digits: string): PhoneCandidate {
  const address = row.road_address || row.jibun_address || [row.sido, row.sigungu, row.dong].filter(Boolean).join(" ");
  const { sido, sigungu, rest } = splitAddress(address);
  return {
    name: row.name,
    sido,
    sigungu,
    addressDetail: rest,
    sourceUrl: "",
    source: "apt",
    category: row.fax_digits === digits && row.tel_digits !== digits ? "관리사무소 팩스" : "관리사무소",
    tel: row.tel ? formatPhone(row.tel) : "",
    fax: row.fax ? formatPhone(row.fax) : "",
  };
}
