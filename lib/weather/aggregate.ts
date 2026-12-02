import { AREAS, type Area } from "./data/areas";
import { WRN_ZONES } from "./data/wrn-zones";
import { EMPTY_CELL, HALVES, maxCells, mergeCells, strongerWarn, type Cell, type SnowWarn } from "./engine";
import type { Forecast } from "./types";

// 기상청 단위(격자·권역·특보구역)의 결과를 시·군·구와 시·도로 모은다.
// 판단은 기상청 단위로 하고, 시·도 색은 그 안 시·군·구 중 가장 높은 단계로 칠한다.

export type SigInfo = {
  name: string;
  area: Area;
  cells: Cell[];
  warn: SnowWarn | null;
  /** 특보구역 이름만으로 시·군·구가 확실하지 않아 시·도 단위 특보를 그대로 붙였으면 true ('추정') */
  warnEstimated: boolean;
};
export type RegionAgg = { key: string; cells: Cell[]; warn: SnowWarn | null; sigs: SigInfo[] };

const ZONE = new Map(WRN_ZONES.map((z) => [z.code, z]));

export function aggregate(f: Forecast): Record<string, RegionAgg> {
  const out: Record<string, RegionAgg> = {};
  for (const a of AREAS) {
    const g = f.grids[`${a.nx},${a.ny}`] ?? Array.from({ length: HALVES }, () => ({ ...EMPTY_CELL }));
    const cells = mergeCells(g, f.mid[a.mid]);
    (out[a.key] ??= { key: a.key, cells: [], warn: null, sigs: [] }).sigs.push({ name: a.name, area: a, cells, warn: null, warnEstimated: false });
  }
  for (const w of f.warnings) {
    const z = ZONE.get(w.areaCode);
    if (!z) continue; // 코드표에 없는 구역(해상 등)
    for (const key of z.keys) {
      const r = out[key];
      if (!r) continue;
      r.warn = strongerWarn(r.warn, w);
      const exact = z.sigungu && z.note !== "check";
      for (const s of r.sigs) {
        if (exact ? z.sigungu!.includes(s.name) : true) {
          const before = s.warn;
          s.warn = strongerWarn(s.warn, w);
          if (s.warn !== before) s.warnEstimated = !exact && z.note === "check";
        }
      }
    }
  }
  for (const r of Object.values(out)) r.cells = maxCells(r.sigs.map((s) => s.cells));
  return out;
}
