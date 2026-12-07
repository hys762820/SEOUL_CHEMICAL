// 실제 구현: 구글 Places API (New) 텍스트 검색에 국제 형식 번호(+82…)를 넣어 그 번호를 쓰는 장소를 찾는다.
// (https://developers.google.com/maps/documentation/places/web-service/text-search) 번호가 정확히 같은 곳만 남긴다.
// 호출마다 요금이 있다(구글 클라우드 무료 사용량 안). 결과는 저장하지 않는다.

import { phoneDigits } from "../../_lib/format";
import type { PhoneCandidate } from "../phone-lookup/types";
import { splitAddress } from "./address";
import type { PlacePhoneSearch } from "./types";

const TIMEOUT_MS = 6000;
const FIELDS = ["places.displayName", "places.formattedAddress", "places.nationalPhoneNumber", "places.internationalPhoneNumber", "places.googleMapsUri", "places.primaryTypeDisplayName"].join(",");

type Place = {
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  googleMapsUri?: string;
  primaryTypeDisplayName?: { text?: string };
};

/** 02-123-4567 → +82 2-123-4567 (앞 0 을 떼고 나라 번호를 붙인다) */
export function toInternational(digits: string): string {
  return `+82${digits.replace(/^0/, "")}`;
}

/** 구글이 주는 번호(국내 · 국제 형식)를 숫자만 남긴 국내 번호로 */
function nationalDigits(place: Place): string {
  if (place.nationalPhoneNumber) return phoneDigits(place.nationalPhoneNumber);
  const intl = phoneDigits(place.internationalPhoneNumber ?? "");
  return intl.startsWith("82") ? `0${intl.slice(2)}` : intl;
}

export function createGooglePlacePhone(apiKey: string): PlacePhoneSearch {
  return {
    source: "google",
    async find(digits) {
      const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: { "content-type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": FIELDS },
        body: JSON.stringify({ textQuery: toInternational(digits), languageCode: "ko", regionCode: "KR", pageSize: 10 }),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`구글 번호 검색 실패 (${res.status})`);
      const data = (await res.json()) as { places?: Place[] };
      // 1588 같은 대표번호는 구글이 앞에 0 을 붙이지 않으므로 둘 다 비교한다
      return (data.places ?? [])
        .filter((p) => {
          const n = nationalDigits(p);
          return n === digits || n === `0${digits}` || n.replace(/^0/, "") === digits;
        })
        .map((p): PhoneCandidate => {
          const { sido, sigungu, rest } = splitAddress(p.formattedAddress ?? "");
          return {
            name: p.displayName?.text ?? "",
            sido,
            sigungu,
            addressDetail: rest,
            sourceUrl: p.googleMapsUri ?? "",
            source: "google",
            category: p.primaryTypeDisplayName?.text ?? "",
          };
        })
        .filter((c) => c.name);
    },
  };
}
