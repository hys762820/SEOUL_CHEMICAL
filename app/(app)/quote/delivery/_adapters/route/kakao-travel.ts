import type { TravelCost, TravelProvider } from "./types";
import { MANY_RADIUS_M } from "./types";

// 카카오모빌리티로 두 곳 사이 실제 이동 시간을 받는다 (실시간 교통, priority=TIME).
// - 한 곳 → 한 곳: 자동차 길찾기 (https://developers.kakaomobility.com/docs/navi-api/directions/)
// - 한 곳 → 여러 곳: 다중 목적지 길찾기. 출발지에서 반경 10km 안의 목적지만 된다 (넘으면 그 목적지만 실패).
// 결과는 저장하지 않는다. 배차 계획을 열 때마다 새로 받아 그 화면에서만 쓴다.
// 상업적으로 쓰려면(회사로 이관 후) 카카오모빌리티와 제휴 계약이 필요하다.

const BASE = "https://apis-navi.kakaomobility.com/v1";

async function call(restKey: string, url: string, init?: { method: "POST"; body: unknown }): Promise<unknown> {
  const send = () =>
    fetch(url, {
      method: init?.method ?? "GET",
      headers: { Authorization: `KakaoAK ${restKey}`, ...(init ? { "Content-Type": "application/json" } : {}) },
      body: init ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  // 호출 수 제한에 걸리면 잠시 쉬었다가 다시 부른다.
  let res = await send();
  for (let attempt = 1; attempt < 4 && res.status === 429; attempt++) {
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    res = await send();
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`카카오 길찾기 실패 (${res.status}) ${body.slice(0, 120)}`);
  }
  return res.json();
}

type Summary = { distance: number; duration: number };
type RouteOut = { result_code: number; key?: string; summary?: Summary };

export function kakaoTravel(restKey: string): TravelProvider {
  return {
    name: "카카오모빌리티 (실시간 교통)",
    async oneToOne(from, to) {
      const url = `${BASE}/directions?origin=${from.lng},${from.lat}&destination=${to.lng},${to.lat}&priority=TIME&summary=true`;
      const data = (await call(restKey, url)) as { routes?: RouteOut[] };
      const r = data.routes?.[0];
      return r && r.result_code === 0 && r.summary ? { sec: r.summary.duration, m: r.summary.distance } : null;
    },
    async oneToMany(from, targets) {
      const out = new Map<string, TravelCost>();
      if (targets.length === 0) return out;
      const data = (await call(restKey, `${BASE}/destinations/directions`, {
        method: "POST",
        body: {
          origin: { x: String(from.lng), y: String(from.lat) },
          destinations: targets.map((t) => ({ x: String(t.lng), y: String(t.lat), key: t.id })),
          radius: MANY_RADIUS_M,
          priority: "TIME",
        },
      })) as { routes?: RouteOut[] };
      for (const r of data.routes ?? []) {
        if (r.result_code === 0 && r.key && r.summary) out.set(r.key, { sec: r.summary.duration, m: r.summary.distance });
      }
      return out;
    },
  };
}
