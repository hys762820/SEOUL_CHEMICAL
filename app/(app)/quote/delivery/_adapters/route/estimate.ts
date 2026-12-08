import { estimateLeg } from "../../_lib/dispatch";
import type { RouteProvider } from "./types";

// 키가 없거나 길찾기가 실패했을 때: 직선 거리로 추정하고 지도에는 직선을 긋는다.
export const estimateRoute: RouteProvider = {
  name: "직선 거리 추정",
  live: false,
  async route(points) {
    const legs = points.slice(1).map((p, i) => estimateLeg(points[i], p));
    return { legs, path: points.map((p) => [p.lng, p.lat]) };
  },
};
