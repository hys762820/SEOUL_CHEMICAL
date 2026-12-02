import type { FuelPrice, FuelProvider } from "./types";

// 한국석유공사 오피넷 오픈API: 전국 주유소 평균가격 (avgAllPrice.do)
// https://www.opinet.co.kr/user/custapi/openApiInfoDtl.do?apiId=4
// - 일반 API 무료, 하루 300회. 하루 몇 번만 부르도록 서버에서 3시간 동안 기억한다 (DB 에는 저장하지 않음).
// - 화면에 출처 "한국석유공사 오피넷"을 표시한다 (오피넷 저작권 정책).
// - 상업적(회사 업무) 이용은 석유공사에 확인 중. 답을 받기 전에는 개발·시험용으로만 키를 넣는다.

const URL_BASE = "https://www.opinet.co.kr/api/avgAllPrice.do";
const DIESEL_CODE = "D047"; // 자동차용 경유
const TTL_MS = 3 * 60 * 60 * 1000;

type OilRow = { TRADE_DT?: string; PRODCD?: string; PRODNM?: string; PRICE?: string | number; DIFF?: string | number };

/** 응답(JSON)에서 경유 줄을 찾는다. 못 찾으면 null */
export function parseOpinetDiesel(json: unknown): FuelPrice | null {
  const oil = (json as { RESULT?: { OIL?: OilRow[] } })?.RESULT?.OIL;
  if (!Array.isArray(oil)) return null;
  const row = oil.find((r) => r.PRODCD === DIESEL_CODE) ?? oil.find((r) => (r.PRODNM ?? "").includes("경유") && !(r.PRODNM ?? "").includes("등유"));
  const price = Number(row?.PRICE);
  if (!row || !Number.isFinite(price) || price <= 0) return null;
  const d = String(row.TRADE_DT ?? "");
  const diff = Number(row.DIFF);
  return {
    dieselWon: Math.round(price),
    date: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : "",
    diffWon: Number.isFinite(diff) ? diff : null,
    source: "한국석유공사 오피넷 (전국 주유소 평균)",
    live: true,
  };
}

let cache: { at: number; value: FuelPrice } | null = null;

export function opinetFuel(key: string): FuelProvider {
  return {
    name: "오피넷 (한국석유공사)",
    async dieselPrice() {
      if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
      const url = new URL(URL_BASE);
      url.searchParams.set("out", "json");
      // 안내 문서의 이름은 certkey, 실제 예시는 code 를 쓴다. 둘 다 보낸다.
      url.searchParams.set("certkey", key);
      url.searchParams.set("code", key);
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`오피넷 응답 오류 (HTTP ${res.status})`);
      const value = parseOpinetDiesel(await res.json().catch(() => null));
      if (!value) throw new Error("오피넷 응답에서 경유 가격을 찾지 못했습니다 (키를 확인하세요)");
      cache = { at: Date.now(), value };
      return value;
    },
  };
}
