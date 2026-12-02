import type { RouteProvider } from "./types";

// 카카오모빌리티 다중 경유지 길찾기 (https://developers.kakaomobility.com/docs/navi-api/waypoints/)
// priority=TIME: 실시간 교통을 반영한 가장 빠른 길. 결과는 저장하지 않고 배차할 때마다 새로 부른다.
// 상업적으로 쓰려면(회사로 이관 후) 카카오모빌리티와 제휴 계약이 필요하다.

type Section = {
  distance: number;
  duration: number;
  roads?: { vertexes: number[] }[];
};

export function kakaoRoute(restKey: string): RouteProvider {
  return {
    name: "카카오모빌리티 (실시간 교통)",
    live: true,
    async route(points) {
      if (points.length < 2) return { legs: [], path: [] };
      const [origin, ...rest] = points;
      const destination = rest[rest.length - 1];
      const waypoints = rest.slice(0, -1);
      const send = () => fetch("https://apis-navi.kakaomobility.com/v1/waypoints/directions", {
        method: "POST",
        headers: { Authorization: `KakaoAK ${restKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { x: origin.lng, y: origin.lat },
          destination: { x: destination.lng, y: destination.lat },
          waypoints: waypoints.map((p, i) => ({ name: `stop${i + 1}`, x: p.lng, y: p.lat })),
          priority: "TIME",
          summary: false,
        }),
        cache: "no-store",
      });
      // 호출 수 제한에 걸리면 잠시 쉬었다가 다시 부른다.
      let res = await send();
      for (let attempt = 1; attempt < 4 && (res.status === 429 || res.status === 400); attempt++) {
        const body = await res.clone().text().catch(() => "");
        if (res.status === 400 && !/limit/i.test(body)) break;
        await new Promise((r) => setTimeout(r, 1000 * attempt));
        res = await send();
      }
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`카카오 길찾기 실패 (${res.status}) ${body.slice(0, 120)}`);
      }
      const data = (await res.json()) as { routes?: { result_code: number; result_msg: string; sections?: Section[] }[] };
      const route = data.routes?.[0];
      if (!route || route.result_code !== 0 || !route.sections) {
        throw new Error(`카카오 길찾기: ${route?.result_msg ?? "결과 없음"}`);
      }
      const path: [number, number][] = [];
      for (const s of route.sections) {
        for (const road of s.roads ?? []) {
          for (let i = 0; i + 1 < road.vertexes.length; i += 2) path.push([road.vertexes[i], road.vertexes[i + 1]]);
        }
      }
      return {
        legs: route.sections.map((s) => ({ distanceM: s.distance, durationMin: Math.round(s.duration / 60) })),
        path,
      };
    },
  };
}
