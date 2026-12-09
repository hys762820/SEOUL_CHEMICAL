// 실제 구현: 카카오 로컬 주소 검색 + 키워드 검색을 함께 불러 후보를 만든다.
// (https://developers.kakao.com/docs/latest/ko/local/dev-guide) 키는 번호 찾기 · 배차와 같은 KAKAO_REST_KEY.
// "시흥 정왕동 ○○아파트"처럼 장소 이름으로 쳐도(키워드), "정왕대로 123"처럼 주소로 쳐도(주소) 찾게 둘 다 부른다.
// 결과는 저장하지 않는다(카카오 약관: 검색 결과를 쌓아 두지 않는다).

import { shortSido } from "../place-phone/address";
import type { AddressHit, AddressSearch } from "./types";

const TIMEOUT_MS = 6000;
const LIMIT = 10;

type Region = { region_1depth_name?: string; region_2depth_name?: string; region_3depth_name?: string; zone_no?: string; building_name?: string; address_name?: string; road_name?: string; main_building_no?: string; sub_building_no?: string };
type AddressDoc = { address_name: string; road_address: Region | null; address: Region | null };
type KeywordDoc = { place_name: string; road_address_name: string; address_name: string };

/** "경기 시흥시 정왕대로 123" → 접수 칸. 시 아래 구가 있으면 구 칸으로 나눈다("용인시 기흥구 …" → 용인시 · 기흥구) */
export function splitForReceipt(address: string): Pick<AddressHit, "sido" | "sigungu" | "district" | "rest"> {
  const words = address.replace(/^대한민국\s*/, "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { sido: "", sigungu: "", district: "", rest: "" };
  const sido = shortSido(words[0]);
  // 세종은 시/군/구가 없다
  if (sido === "세종" && !/[시군구]$/.test(words[1] ?? "")) return { sido, sigungu: "", district: "", rest: words.slice(1).join(" ") };
  const sigungu = /[시군구]$/.test(words[1] ?? "") ? words[1] : "";
  let i = sigungu ? 2 : 1;
  let district = "";
  if (/시$/.test(sigungu) && /구$/.test(words[2] ?? "")) {
    district = words[2];
    i = 3;
  }
  return { sido, sigungu, district, rest: words.slice(i).join(" ") };
}

function hit(title: string, road: string, jibun: string, zip: string): AddressHit {
  return { title: title.trim(), roadAddress: road.trim(), jibunAddress: jibun.trim(), zip: zip.trim(), ...splitForReceipt(road || jibun) };
}

export function createKakaoAddressSearch(restKey: string): AddressSearch {
  const get = async <T,>(path: string, query: string): Promise<T[]> => {
    const url = new URL(`https://dapi.kakao.com/v2/local/search/${path}.json`);
    url.searchParams.set("query", query);
    url.searchParams.set("size", String(LIMIT));
    const res = await fetch(url, { headers: { Authorization: `KakaoAK ${restKey}` }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`카카오 주소 검색 실패 (${res.status})`);
    return ((await res.json()) as { documents?: T[] }).documents ?? [];
  };

  return {
    async search(query) {
      // 한쪽이 실패해도 다른 쪽 결과는 쓴다
      const [byAddress, byKeyword] = await Promise.allSettled([get<AddressDoc>("address", query), get<KeywordDoc>("keyword", query)]);
      if (byAddress.status === "rejected" && byKeyword.status === "rejected") throw byAddress.reason;

      const list: AddressHit[] = [];
      for (const d of byAddress.status === "fulfilled" ? byAddress.value : []) {
        const road = d.road_address?.address_name ?? "";
        list.push(hit(d.road_address?.building_name ?? "", road || d.address_name, d.address?.address_name ?? d.address_name, d.road_address?.zone_no ?? ""));
      }
      for (const d of byKeyword.status === "fulfilled" ? byKeyword.value : []) {
        if (!d.road_address_name && !d.address_name) continue;
        list.push(hit(d.place_name, d.road_address_name || d.address_name, d.address_name, ""));
      }
      // 같은 주소 · 같은 이름은 하나만
      const seen = new Set<string>();
      return list
        .filter((h) => {
          const key = `${h.title}|${h.roadAddress}`;
          if (!h.roadAddress || seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, LIMIT * 2);
    },
  };
}
