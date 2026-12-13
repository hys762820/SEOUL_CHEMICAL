// 지도 확대 시 시·군·구 보기 (2026-12-09): 묶음·이름표 자리·겹침 정리
import { SIGUNGU, type SigunguShape } from "@/lib/weather/sigungu-map";

/** 이 배율 이상 확대하면 시·도 대신 시·군·구로 칠한다 */
export const SGG_Z = 2;

// 확대 지도에 이미 그리는 M/L/Z 경로에서 시·도 내부의 공유 선분만 제외한다.
// 양쪽 시·도의 공통 경계는 한 번만 그리고, 제주·울릉도는 기존 이동 좌표를 사용한다.
export const ZOOM_BORDERS = (() => {
  type Layer = "main" | "jeju" | "ulleung";
  const edges = new Map<string, { province: string; layer: Layer; internal: boolean }>();
  for (const { k, n, d } of SIGUNGU) {
    const layer = k === "jeju" ? "jeju" : n === "울릉군" ? "ulleung" : "main";
    for (const ring of d.split("Z")) {
      if (!ring) continue;
      const points = ring.slice(1).split("L");
      let a = points[points.length - 1];
      for (const b of points) {
        if (a === b) continue;
        const key = a < b ? a + "L" + b : b + "L" + a;
        const edge = edges.get(key);
        if (!edge) edges.set(key, { province: k, layer, internal: false });
        else if (edge.province === k) edge.internal = true;
        a = b;
      }
    }
  }
  const paths: Record<Layer, string> = { main: "", jeju: "", ulleung: "" };
  for (const [key, edge] of edges) {
    if (!edge.internal) paths[edge.layer] += "M" + key;
  }
  return paths;
})();

/** 구가 있는 시(수원시장안구 → 수원시)는 이름표·알림창을 시 하나로 묶는다. 색은 구마다 따로 칠한다 */
const cityOf = (n: string) => n.replace(/^(.+?시)(.+구)$/, "$1");

export type SigGroup = {
  /** 묶음 키: 시·도 키|이름 */
  gk: string;
  k: string;
  name: string;
  /** 같은 이름이 다른 시·도에도 있음(동구·중구·고성군 등) → 이름표에 시·도 이름을 붙인다 */
  dup: boolean;
  members: SigunguShape[];
  /** 이름 자리 = 구 넓이로 가중한 가운데 */
  x: number;
  y: number;
  a: number;
};

export const SIG_GROUPS: SigGroup[] = (() => {
  const m = new Map<string, SigGroup>();
  for (const s of SIGUNGU) {
    const name = cityOf(s.n),
      gk = `${s.k}|${name}`;
    const g = m.get(gk) ?? { gk, k: s.k, name, dup: false, members: [], x: 0, y: 0, a: 0 };
    g.members.push(s);
    g.x += s.x * s.a;
    g.y += s.y * s.a;
    g.a += s.a;
    m.set(gk, g);
  }
  const groups = [...m.values()].map((g) => ({ ...g, x: g.x / g.a, y: g.y / g.a }));
  const count = new Map<string, number>();
  for (const g of groups) count.set(g.name, (count.get(g.name) ?? 0) + 1);
  return groups.map((g) => ({ ...g, dup: (count.get(g.name) ?? 0) > 1 }));
})();

export const GROUP_OF = new Map(SIGUNGU.map((s) => [`${s.k}|${s.n}`, `${s.k}|${cityOf(s.n)}`]));
export const GROUP_BY_KEY = new Map(SIG_GROUPS.map((g) => [g.gk, g]));

/** 이름표 치수(화면 px, 확대 배율로 나눠 쓴다): 글자 12 · 특보 동그라미 반지름 5 · 이름과 동그라미 사이 4 */
export const LBL = { size: 12, r: 5, gap: 4 };
/** 글자 폭 어림(화면 px): 한글은 글자 크기만큼, 숫자·기호는 0.6배 */
const textW = (t: string, size: number) => [...t].reduce((w, c) => w + (c.charCodeAt(0) >= 0xac00 ? size : size * 0.6), 0);

/**
 * 겹치지 않게 보일 이름표만 고른다. 앞에 올수록 먼저 자리를 잡는다(순서는 부르는 쪽이 정함).
 * 크기는 화면 px 기준이라 확대 배율 z로 나눠 지도 단위로 바꾼다.
 */
export function pickLabels(items: { gk: string; x: number; y: number; label: string; dot: boolean }[], z: number): Set<string> {
  const kept: { x0: number; x1: number; y0: number; y1: number }[] = [];
  const out = new Set<string>();
  const pad = 2 / z;
  for (const it of items) {
    const w = (textW(it.label, LBL.size) + (it.dot ? LBL.gap + LBL.r * 2 : 0)) / z;
    const b = { x0: it.x - w / 2, x1: it.x + w / 2, y0: it.y - 12 / z, y1: it.y + 3 / z };
    if (kept.some((k) => b.x0 < k.x1 + pad && k.x0 < b.x1 + pad && b.y0 < k.y1 + pad && k.y0 < b.y1 + pad)) continue;
    kept.push(b);
    out.add(it.gk);
  }
  return out;
}
