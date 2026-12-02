// 루티와 우리 앱 병행 비교 (같은 날 같은 주문을 두 프로그램에 넣고 결과를 적는다).
// 전환 조건: 병행 운행일이 충분하고, 노선 수·총 거리가 루티와 같거나 적고, 도착 오차가 더 작고, 유지보수 담당이 정해짐.

export type Side = {
  /** 노선 수 */
  routes: number | null;
  /** 총 거리 (km) */
  km: number | null;
  /** 담당자가 손으로 고친 횟수 */
  edits: number | null;
  /** 도착 오차 평균 (분, 실제 도착 - 예정의 절댓값 평균) */
  etaErrMin: number | null;
};

export type ParallelDay = { date: string; stops: number | null; routi: Side; ours: Side; memo: string };

export const EMPTY_SIDE: Side = { routes: null, km: null, edits: null, etaErrMin: null };

/** 1~2주 병행: 운행일 7일 이상 */
export const MIN_DAYS = 7;

export type Check = { key: string; label: string; pass: boolean; detail: string };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (x: number) => Math.round(x * 10) / 10;

function pairs(days: ParallelDay[], key: keyof Side) {
  return days.filter((d) => d.routi[key] != null && d.ours[key] != null).map((d) => ({ routi: d.routi[key] as number, ours: d.ours[key] as number }));
}

export type ParallelSummary = {
  days: number;
  metrics: { key: keyof Side; label: string; unit: string; n: number; routi: number | null; ours: number | null; lowerIsBetter: true }[];
  checks: Check[];
  ready: boolean;
};

export function summarize(days: ParallelDay[], maintainerSet: boolean): ParallelSummary {
  const done = days.filter((d) => d.routi.routes != null && d.ours.routes != null);
  const defs: { key: keyof Side; label: string; unit: string }[] = [
    { key: "routes", label: "노선 수 (하루 평균)", unit: "개" },
    { key: "km", label: "총 거리 (하루 평균)", unit: "km" },
    { key: "edits", label: "손으로 고친 횟수 (하루 평균)", unit: "번" },
    { key: "etaErrMin", label: "도착 오차 (평균)", unit: "분" },
  ];
  const metrics = defs.map((m) => {
    const p = pairs(days, m.key);
    const a = avg(p.map((x) => x.routi));
    const b = avg(p.map((x) => x.ours));
    return { ...m, n: p.length, routi: a == null ? null : r1(a), ours: b == null ? null : r1(b), lowerIsBetter: true as const };
  });
  const m = (k: keyof Side) => metrics.find((x) => x.key === k)!;
  const notWorse = (k: keyof Side) => m(k).n > 0 && (m(k).ours as number) <= (m(k).routi as number);
  const better = (k: keyof Side) => m(k).n > 0 && (m(k).ours as number) < (m(k).routi as number);
  const fmt = (k: keyof Side) => (m(k).n ? `루티 ${m(k).routi}${m(k).unit} · 우리 ${m(k).ours}${m(k).unit} (${m(k).n}일)` : "아직 기록 없음");

  const checks: Check[] = [
    { key: "days", label: `병행 운행일 ${MIN_DAYS}일 이상 (1~2주)`, pass: done.length >= MIN_DAYS, detail: `${done.length}일 기록` },
    { key: "routes", label: "노선 수가 루티와 같거나 적음", pass: notWorse("routes"), detail: fmt("routes") },
    { key: "km", label: "총 거리가 루티와 같거나 짧음", pass: notWorse("km"), detail: fmt("km") },
    { key: "eta", label: "도착 오차가 루티보다 작음", pass: better("etaErrMin"), detail: fmt("etaErrMin") },
    { key: "maintainer", label: "유지보수 담당(이름·연락처) 지정", pass: maintainerSet, detail: maintainerSet ? "지정됨" : "미지정" },
  ];
  return { days: done.length, metrics, checks, ready: checks.every((c) => c.pass) };
}

/** 같은 날짜는 하나로 (우리 쪽 값만 덮어쓰기 등) */
export function upsertDay(days: ParallelDay[], date: string, patch: { stops?: number | null; routi?: Partial<Side>; ours?: Partial<Side>; memo?: string }): ParallelDay[] {
  const prev = days.find((d) => d.date === date) ?? { date, stops: null, routi: { ...EMPTY_SIDE }, ours: { ...EMPTY_SIDE }, memo: "" };
  const next: ParallelDay = {
    date,
    stops: patch.stops !== undefined ? patch.stops : prev.stops,
    routi: { ...prev.routi, ...patch.routi },
    ours: { ...prev.ours, ...patch.ours },
    memo: patch.memo ?? prev.memo,
  };
  return [...days.filter((d) => d.date !== date), next].sort((a, b) => b.date.localeCompare(a.date));
}
