import { tripLabel } from "../_lib/trip-label";
import type { RoutedVehicle, Stop } from "../_lib/types";
import type { MapVehicle } from "./kakao-map";
import { VEHICLE_COLORS } from "./ui";

/**
 * 지도에 그릴 운행들. 색은 전체 운행 순서(all)로 정해 배차 결과와 확정 목록에서 같은 운행이 같은 색이다.
 * 핀 번호: 기사 순서.운행 번호-들르는 순서 (예: 2.1-3 = 두 번째 기사 1번째 운행 3번째 곳)
 */
export function mapVehiclesOf(all: RoutedVehicle[], show: RoutedVehicle[], stopById: Record<string, Stop>): MapVehicle[] {
  const driverNo: Record<string, number> = {};
  for (const v of all) if (v.truckId && !(v.truckId in driverNo)) driverNo[v.truckId] = Object.keys(driverNo).length + 1;
  const colorOf = Object.fromEntries(all.map((v, i) => [v.id, VEHICLE_COLORS[i % VEHICLE_COLORS.length]]));
  return show.map((v) => ({
    id: v.id,
    color: colorOf[v.id] ?? VEHICLE_COLORS[0],
    path: lastTripOf(all, v) ? cutAtLastStop(v.path, stopById[v.stops[v.stops.length - 1]?.stopId ?? ""]?.coord) : v.path,
    stops: v.stops.flatMap((s, i) => {
      const st = stopById[s.stopId];
      const short = v.truckId ? `${driverNo[v.truckId] ?? "?"}.${v.tripNo}` : v.id.replace("호차", "");
      return st?.coord ? [{ coord: st.coord, label: `${short}-${i + 1}`, title: `${tripLabel(v.id)} ${i + 1}번 ${st.apartment}` }] : [];
    }),
  }));
}

/** 그 기사의 마지막 운행인가 (마지막 운행은 창고로 안 돌아오고 퇴근) */
function lastTripOf(all: RoutedVehicle[], v: RoutedVehicle): boolean {
  return !!v.truckId && !all.some((x) => x.truckId === v.truckId && (x.tripNo ?? 1) > (v.tripNo ?? 1));
}

/**
 * 퇴근 운행은 지도 선을 마지막 배송지에서 끊는다 (경로는 시간 계산 때문에 창고 복귀까지 받아 둔다).
 * 마지막 곳에 가장 가까운 점(약 50m 안이면 그중 가장 뒤 점)까지만 남긴다.
 */
export function cutAtLastStop(path: [number, number][], last: { lat: number; lng: number } | null | undefined): [number, number][] {
  if (!last || path.length < 2) return path;
  const d = path.map(([lng, lat]) => (lng - last.lng) ** 2 + (lat - last.lat) ** 2);
  const min = Math.min(...d);
  const near = Math.max(min, 0.0005 ** 2);
  let cut = 0;
  for (let i = 0; i < d.length; i++) if (d[i] <= near) cut = i;
  return [...path.slice(0, cut + 1), [last.lng, last.lat]];
}
