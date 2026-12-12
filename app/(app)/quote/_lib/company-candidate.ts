// 기업 공시 정보(quote_companies) 한 줄 → 번호 조회 후보. DB 를 쓰지 않는 순수 함수(테스트용으로 따로 둔다).

import type { PhoneCandidate } from "../_adapters/phone-lookup/types";
import { splitAddress } from "../_adapters/place-phone/address";
import { formatPhone } from "./format";

export type CompanyRow = {
  corp_code: string;
  name: string;
  address: string | null;
  tel: string | null;
  fax: string | null;
  tel_digits: string | null;
  fax_digits: string | null;
};

/**
 * DART 주소는 시 · 군 뒤 띄어쓰기가 빠진 것이 있다("경상북도 구미시공단동 170").
 * 둘째 낱말이 '…시/군' + 두 글자 이상이면 나눈다("수원시영통구" → "수원시 영통구").
 */
export function spaceAddress(address: string): string {
  const words = address.replace(/\s+/g, " ").trim().split(" ");
  const m = words[1]?.match(/^([가-힣]{1,4}?[시군])([가-힣]{2,}.*)$/);
  if (m) words.splice(1, 1, m[1], m[2]);
  return words.join(" ");
}

/** 표의 한 줄 → 번호 조회 후보(주소는 접수 칸에 맞게 나눈다) */
export function companyCandidate(row: CompanyRow, digits: string): PhoneCandidate {
  const { sido, sigungu, rest } = splitAddress(spaceAddress(row.address ?? ""));
  return {
    name: row.name,
    sido,
    sigungu,
    addressDetail: rest,
    sourceUrl: "",
    source: "dart",
    category: row.fax_digits === digits && row.tel_digits !== digits ? "본사 팩스" : "본사 대표번호",
    tel: row.tel ? formatPhone(row.tel) : "",
    fax: row.fax ? formatPhone(row.fax) : "",
  };
}
