// 배차 권역. 같은 권역 안에서만 한 차에 묶는다.
// 접수내역 엑셀(2026.9~11)의 주소 분포와 미팅 기준(시흥끼리, 서울끼리, 평택·화성끼리, 근교 3~15km)으로 나눴다.
// 권역을 바꾸려면 이 표만 고치면 된다.

import type { LatLng } from "./types";

export type Region = {
  id: string;
  name: string;
  /** 지도 색 */
  color: string;
  /** 좌표가 없을 때 쓰는 권역 중심 (샘플 좌표용) */
  center: LatLng;
  /** 시·도 (카카오 주소 결과의 1단계 이름 앞 두 글자: 서울, 경기, 인천, 충북 …) */
  sido: string[];
  /** 시·군·구. 비어 있으면 그 시·도 전체 */
  sgg: string[];
};

export const DEPOT = {
  name: "서울케미칼 2공장·물류센터",
  address: "경기도 시흥시 정왕동 2592",
  coord: { lat: 37.3329134, lng: 126.6918602 },
};

export const REGIONS: Region[] = [
  { id: "siheung", name: "시흥·안산", color: "#e8590c", center: { lat: 37.35, lng: 126.79 }, sido: ["경기"], sgg: ["시흥시", "안산시"] },
  { id: "anyang", name: "안양·광명", color: "#5f3dc4", center: { lat: 37.39, lng: 126.93 }, sido: ["경기"], sgg: ["광명시", "안양시", "군포시", "의왕시", "과천시"] },
  {
    id: "incheon-s",
    name: "인천 남부",
    color: "#0b7285",
    center: { lat: 37.42, lng: 126.68 },
    sido: ["인천"],
    // 2026.7 개편 전후 이름을 모두 둔다 (중구·동구 → 제물포구·영종구)
    sgg: ["연수구", "남동구", "미추홀구", "중구", "동구", "제물포구", "영종구", "옹진군"],
  },
  {
    id: "incheon-n",
    name: "인천 북부·김포·부천",
    color: "#1971c2",
    center: { lat: 37.53, lng: 126.70 },
    // 서구 → 서해구·검단구
    sido: ["인천", "경기"],
    sgg: ["부평구", "계양구", "서구", "서해구", "검단구", "강화군", "김포시", "부천시"],
  },
  { id: "pyeongtaek", name: "평택·화성·오산·안성", color: "#c2255c", center: { lat: 37.10, lng: 127.02 }, sido: ["경기"], sgg: ["평택시", "화성시", "오산시", "안성시"] },
  { id: "suwon", name: "수원·용인", color: "#2b8a3e", center: { lat: 37.27, lng: 127.10 }, sido: ["경기"], sgg: ["수원시", "용인시"] },
  { id: "seongnam", name: "성남·광주·하남·이천", color: "#a61e4d", center: { lat: 37.40, lng: 127.25 }, sido: ["경기"], sgg: ["성남시", "광주시", "하남시", "이천시", "양평군", "여주시"] },
  { id: "seoul-sw", name: "서울 서남", color: "#f08c00", center: { lat: 37.50, lng: 126.88 }, sido: ["서울"], sgg: ["강서구", "양천구", "구로구", "금천구", "영등포구", "관악구", "동작구"] },
  { id: "seoul-nw", name: "서울 도심·서북", color: "#364fc7", center: { lat: 37.57, lng: 126.95 }, sido: ["서울"], sgg: ["마포구", "서대문구", "은평구", "용산구", "종로구", "중구", "성동구"] },
  { id: "seoul-ne", name: "서울 동북", color: "#087f5b", center: { lat: 37.62, lng: 127.06 }, sido: ["서울"], sgg: ["노원구", "도봉구", "강북구", "중랑구", "성북구", "동대문구", "광진구"] },
  { id: "seoul-se", name: "서울 동남", color: "#862e9c", center: { lat: 37.50, lng: 127.08 }, sido: ["서울"], sgg: ["강남구", "서초구", "송파구", "강동구"] },
  { id: "goyang", name: "고양·파주", color: "#66a80f", center: { lat: 37.68, lng: 126.80 }, sido: ["경기"], sgg: ["고양시", "파주시"] },
  { id: "uijeongbu", name: "의정부·양주·포천", color: "#d9480f", center: { lat: 37.78, lng: 127.10 }, sido: ["경기"], sgg: ["의정부시", "양주시", "포천시", "동두천시", "연천군"] },
  { id: "namyangju", name: "남양주·구리·가평", color: "#1098ad", center: { lat: 37.64, lng: 127.22 }, sido: ["경기"], sgg: ["남양주시", "구리시", "가평군"] },
  { id: "far", name: "충청·강원 (원거리)", color: "#495057", center: { lat: 36.80, lng: 127.50 }, sido: ["충북", "충남", "세종", "대전", "강원"], sgg: [] },
];

export const REGION_BY_ID: Record<string, Region> = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

const SIDO_ALIASES: [string, string][] = [
  ["서울", "서울"],
  ["인천", "인천"],
  ["경기", "경기"],
  ["충청북", "충북"],
  ["충북", "충북"],
  ["충청남", "충남"],
  ["충남", "충남"],
  ["세종", "세종"],
  ["대전", "대전"],
  ["강원", "강원"],
  ["제주", "제주"],
  ["전남", "전남"],
  ["전라남", "전남"],
  ["전북", "전북"],
  ["전라북", "전북"],
  ["경북", "경북"],
  ["경상북", "경북"],
  ["경남", "경남"],
  ["경상남", "경남"],
  ["부산", "부산"],
  ["대구", "대구"],
  ["울산", "울산"],
  ["광주광역", "광주"],
];

export function normalizeSido(text: string): string | null {
  const t = text.replace(/\s/g, "");
  for (const [prefix, sido] of SIDO_ALIASES) if (t.startsWith(prefix)) return sido;
  return null;
}

/**
 * 시·도와 시·군·구 이름으로 권역을 찾는다. 카카오 주소 결과(region_1depth_name, region_2depth_name)를 넣는다.
 * 2단계 이름은 "수원시 영통구"처럼 구까지 붙어 올 수 있어 앞 단어로 맞춘다.
 */
export function regionFromAdmin(sidoText: string, sggText: string): string | null {
  const sido = normalizeSido(sidoText);
  if (!sido) return null;
  const sgg = sggText.trim().split(/\s+/)[0] ?? "";
  for (const r of REGIONS) {
    if (!r.sido.includes(sido)) continue;
    if (r.sgg.length === 0) return r.id;
    if (sgg && r.sgg.includes(sgg)) {
      // 인천 중구·서구, 서울 중구처럼 이름이 겹치는 곳은 시·도로 이미 걸렀다.
      return r.id;
    }
  }
  return null;
}

// 주소 글자만 있을 때 쓰는 별칭. "경기 화성", "경기도화성시", "동탄" 같은 표기를 맞춘다.
const SGG_ALIASES: Record<string, string> = { 동탄: "화성시", 요인시: "용인시", 일산: "고양시", 분당: "성남시", 영통: "수원시" };

/**
 * 주소 글자로 권역을 찾는다. 좌표 변환 결과가 없을 때(샘플 모드, 변환 실패) 쓴다.
 * 시·도가 안 적힌 주소("강남구 청담동")는 서울 구 이름을 먼저 본다.
 */
export function regionFromText(...texts: string[]): string | null {
  for (const raw of texts) {
    const text = raw.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const compact = text.replace(/\s/g, "");
    let sido = normalizeSido(compact);
    // "시흥시 배곧동", "강남구 청담동"처럼 시·도 없이 시작하는 주소
    const candidates = REGIONS.filter((r) => !sido || r.sido.includes(sido));
    for (const [alias, sgg] of Object.entries(SGG_ALIASES)) {
      if (compact.includes(alias)) {
        const r = REGIONS.find((x) => x.sgg.includes(sgg));
        if (r) return r.id;
      }
    }
    // 긴 이름부터 맞춘다 (서구 < 서해구, 중구 < 제물포구 …)
    const pairs = candidates
      .flatMap((r) => r.sgg.map((s) => ({ r, s })))
      .sort((a, b) => b.s.length - a.s.length);
    for (const { r, s } of pairs) {
      const stem = s.replace(/(시|군)$/, ""); // 화성시 → 화성, 가평군 → 가평. 구는 그대로 (중구, 서구가 흔한 글자라)
      const hit = s.endsWith("구") ? compact.includes(s) : compact.includes(s) || compact.includes(stem);
      if (!hit) continue;
      if (!sido) {
        // 시·도 없이 구 이름만 있으면 서울로 본다. 인천 구 이름만 있는 주소는 드물다.
        if (s.endsWith("구") && !r.sido.includes("서울")) continue;
        sido = r.sido[0];
      }
      return r.id;
    }
    if (sido) {
      const whole = REGIONS.find((r) => r.sido.includes(sido!) && r.sgg.length === 0);
      if (whole) return whole.id;
    }
  }
  return null;
}

/** 시·도가 배차 권역 밖인지 (제주, 경북 등) */
export function isOutOfServiceSido(text: string): boolean {
  const sido = normalizeSido(text);
  if (!sido) return false;
  return !REGIONS.some((r) => r.sido.includes(sido));
}

/** 인천 2026.7 행정구역 개편 전후 이름. 새 이름으로 못 찾으면 옛 이름으로, 옛 이름이면 새 이름으로 다시 찾는다. */
const INCHEON_RENAMES: [string, string][] = [
  ["서해구", "서구"],
  ["검단구", "서구"],
  ["제물포구", "중구"],
  ["영종구", "중구"],
];

export function incheonAlternatives(address: string): string[] {
  if (!/인천/.test(address)) return [];
  const out: string[] = [];
  for (const [neu, old] of INCHEON_RENAMES) {
    if (address.includes(neu)) out.push(address.replace(neu, old));
  }
  // "남동구"는 건드리지 않게 "인천(광역시) 동구"만 바꾼다.
  const dong = /(인천(?:광역시|시)?\s*)동구/;
  if (dong.test(address)) out.push(address.replace(dong, "$1제물포구"));
  return out;
}
