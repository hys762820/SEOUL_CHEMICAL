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
    path: v.path,
    stops: v.stops.flatMap((s, i) => {
      const st = stopById[s.stopId];
      const short = v.truckId ? `${driverNo[v.truckId] ?? "?"}.${v.tripNo}` : v.id.replace("호차", "");
      return st?.coord ? [{ coord: st.coord, label: `${short}-${i + 1}`, title: `${tripLabel(v.id)} ${i + 1}번 ${st.apartment}` }] : [];
    }),
  }));
}
