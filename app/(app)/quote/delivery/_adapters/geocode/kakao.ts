import type { Geocoder, GeoResult } from "./types";

// 카카오 로컬 API: 주소 검색 (https://developers.kakao.com/docs/latest/ko/local/dev-guide#address-coord)
// 약관상 결과를 저장해서 다시 쓰면 안 된다. 배차할 때마다 새로 조회한다.

type KakaoAddressDoc = {
  address_name: string;
  x: string;
  y: string;
  address?: { region_1depth_name: string; region_2depth_name: string } | null;
  road_address?: { region_1depth_name: string; region_2depth_name: string } | null;
};

// 카카오 로컬은 초당 호출 수 제한이 있다. 요청 사이를 띄우고, 제한에 걸리면 잠시 쉬었다가 다시 부른다.
const MIN_GAP_MS = 125; // 초당 약 8번
let nextSlot = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function throttled(): Promise<void> {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + MIN_GAP_MS;
  if (wait > 0) await sleep(wait);
}

export function kakaoGeocoder(restKey: string): Geocoder {
  return {
    name: "카카오 로컬",
    storable: false,
    async geocode(address: string): Promise<GeoResult | null> {
      const url = new URL("https://dapi.kakao.com/v2/local/search/address.json");
      url.searchParams.set("query", address);
      url.searchParams.set("analyze_type", "similar");
      url.searchParams.set("size", "1");
      let res: Response | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        await throttled();
        res = await fetch(url, { headers: { Authorization: `KakaoAK ${restKey}` }, cache: "no-store" });
        if (res.ok) break;
        const body = await res.clone().text().catch(() => "");
        const limited = res.status === 429 || /limit has been exceeded/i.test(body);
        if (!limited) break;
        await sleep(800 * (attempt + 1));
      }
      if (!res || !res.ok) {
        const body = res ? await res.text().catch(() => "") : "";
        throw new Error(`카카오 주소 검색 실패 (${res?.status ?? "-"}) ${body.slice(0, 120)}`);
      }
      const data = (await res.json()) as { documents: KakaoAddressDoc[] };
      const doc = data.documents[0];
      if (!doc) return null;
      const region = doc.address ?? doc.road_address;
      return {
        coord: { lat: Number(doc.y), lng: Number(doc.x) },
        sido: region?.region_1depth_name ?? "",
        sgg: region?.region_2depth_name ?? "",
        matched: doc.address_name,
      };
    },
  };
}

export type PlaceHit = { placeName: string; roadAddress: string; address: string; sido: string; sgg: string };

type KakaoPlaceDoc = { place_name: string; road_address_name: string; address_name: string };

/**
 * 카카오 로컬 키워드(장소) 검색. 업체·단지 이름으로 실제 주소를 찾는다.
 * (https://developers.kakao.com/docs/latest/ko/local/dev-guide#search-by-keyword) 결과는 저장하지 않는다.
 */
export async function kakaoPlaceSearch(restKey: string, query: string): Promise<PlaceHit[]> {
  const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
  url.searchParams.set("query", query);
  url.searchParams.set("size", "5");
  await throttled();
  const res = await fetch(url, { headers: { Authorization: `KakaoAK ${restKey}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`카카오 장소 검색 실패 (${res.status})`);
  const data = (await res.json()) as { documents: KakaoPlaceDoc[] };
  return data.documents.map((d) => {
    const [sido = "", sgg = "", gu = ""] = d.address_name.split(" ");
    // "경기 용인시 기흥구 …" 처럼 시 아래 구가 있으면 "용인시 기흥구"
    const sggFull = /구$/.test(gu) && /시$/.test(sgg) ? `${sgg} ${gu}` : sgg;
    return { placeName: d.place_name, roadAddress: d.road_address_name, address: d.address_name, sido, sgg: sggFull };
  });
}
