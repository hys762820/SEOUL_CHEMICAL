// 실제 구현: 카카오 로컬 키워드 검색에 전화번호를 넣어 그 번호를 쓰는 장소를 찾는다.
// (https://developers.kakao.com/docs/latest/ko/local/dev-guide#search-by-keyword) 번호가 정확히 같은 곳만 남긴다.
// 키는 배차가 쓰는 KAKAO_REST_KEY 와 같다. 결과는 저장하지 않는다(직원이 고를 후보로만 보여 줌).

import { phoneDigits } from "../../_lib/format";
import type { PhoneCandidate } from "../phone-lookup/types";
import { splitAddress } from "./address";
import type { PlacePhoneSearch } from "./types";

const TIMEOUT_MS = 6000;

type KakaoDoc = { place_name: string; phone: string; road_address_name: string; address_name: string; category_name: string; place_url: string };

export function createKakaoPlacePhone(restKey: string): PlacePhoneSearch {
  return {
    source: "kakao",
    async find(digits) {
      const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
      url.searchParams.set("query", digits);
      url.searchParams.set("size", "15");
      const res = await fetch(url, { headers: { Authorization: `KakaoAK ${restKey}` }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`카카오 번호 검색 실패 (${res.status})`);
      const data = (await res.json()) as { documents?: KakaoDoc[] };
      return (data.documents ?? [])
        .filter((d) => phoneDigits(d.phone ?? "") === digits)
        .map((d): PhoneCandidate => {
          const { sido, sigungu, rest } = splitAddress(d.road_address_name || d.address_name);
          return {
            name: d.place_name,
            sido,
            sigungu,
            addressDetail: rest,
            sourceUrl: d.place_url ?? "",
            source: "kakao",
            // "산업 > 화학 > 화학제품" → 마지막 두 단계
            category: (d.category_name ?? "").split(">").map((w) => w.trim()).filter(Boolean).slice(-2).join(" · "),
          };
        });
    },
  };
}
