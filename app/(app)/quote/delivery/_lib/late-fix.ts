// 배차 결과에서 희망 시간을 못 맞추는 노선마다 '어떻게 고치면 되는지'를 미리 계산한다 (결과 위 알림 줄).
// - reorder: 이 노선 순서만 바꾸면 맞음 → 그 자리에서 [이 노선 다시 짜기]
// - replan: 순서로는 안 됨 → 다른 기사·노선으로 옮겨야 함 → [배차 계획에서 다시 짜기]
// - locked: 확정한 노선이라 먼저 확정을 풀어야 함 → [확정 풀기] (풀면 위 둘 중 하나로 다시 안내)
// 점심(휴식)은 약속에 지장 없는 자리로 정해져 있으므로 (planDay) 여기선 정해진 자리 그대로 계산만 한다.
// 순서를 바꿨을 때 맞는지는 도로 거리 어림(legMin)으로 미리 본다. 실제 길을 받은 뒤에도 늦으면 알림이 그대로 남아 다음 방법을 안내한다.

import { DEPOT } from "./regions";
import { DEFAULT_UNLOAD_MIN, timeline, type RestSpot } from "./dispatch";
import { reorderTrip } from "./plan";
import type { LatLng, Leg, PlannedVehicle, Stop } from "./types";

export type LateFix = {
  vid: string;
  kind: "reorder" | "replan" | "locked";
  /** 늦는 곳: 도착 예정(분) */
  late: { stopId: string; arrive: number }[];
};

/** 노선 안 쉬는 자리 (fleet.daySchedule 결과에서) */
type RestInfo = { spot: RestSpot | null };

type Trip = PlannedVehicle & { legs: Leg[]; locked?: boolean };

export function lateFixes(
  trips: Trip[],
  opts: { byId: Record<string, Stop>; startOf: (v: Trip) => number; legMin: (a: LatLng, b: LatLng) => number; restOf?: (v: Trip) => RestInfo | undefined },
): LateFix[] {
  const { byId, startOf, legMin } = opts;
  const unloads = (v: PlannedVehicle) => v.stops.map((s) => byId[s.stopId]?.unloadMin ?? DEFAULT_UNLOAD_MIN);
  const windows = (v: PlannedVehicle) => v.stops.map((s) => byId[s.stopId]?.timeWindow);
  const estLegs = (v: PlannedVehicle): Leg[] => {
    const pts = [DEPOT.coord, ...v.stops.map((s) => byId[s.stopId]?.coord ?? DEPOT.coord), DEPOT.coord];
    return pts.slice(1).map((p, i) => ({ distanceM: 0, durationMin: legMin(pts[i], p) }));
  };
  const lateCount = (v: PlannedVehicle, legs: Leg[], start: number, spot: RestSpot | null) => timeline(start, legs, unloads(v), windows(v), spot).late.filter((x) => x > 0).length;
  const out: LateFix[] = [];
  for (const v of trips) {
    const start = startOf(v);
    const ri = opts.restOf?.(v);
    const spot = ri?.spot ?? null;
    const t = timeline(start, v.legs, unloads(v), windows(v), spot);
    const late = v.stops.map((s, i) => ({ stopId: s.stopId, arrive: t.arrive[i], over: t.late[i] })).filter((x) => x.over > 0);
    if (!late.length) continue;
    const base = { vid: v.id, late: late.map(({ stopId, arrive }) => ({ stopId, arrive })) };
    if (v.locked) {
      out.push({ ...base, kind: "locked" });
      continue;
    }
    const re = reorderTrip(v, byId, start, legMin);
    const changed = re.stops.some((s, i) => s.stopId !== v.stops[i]?.stopId);
    if (changed && lateCount(re, estLegs(re), start, spot) === 0) out.push({ ...base, kind: "reorder" });
    else out.push({ ...base, kind: "replan" });
  }
  return out;
}
