import { addDays, type SnowEvent } from "./engine";
import { kstAt, STAGE_NAMES, type Cal } from "./forecast";
import type { Rules } from "./settings";
import type { JobRow, StageId } from "./types";

// 발송 묶음(유형×시·도)의 안내 단계 일정: ①예비 하나만 쓴다. ②강설 예정·③당일 아침·④정정은 없앴고 번호는 예전 이력 표시용으로만 남긴다.
// 70%(발송 준비)에 도달하면 ①이 승인 대기가 된다. 승인해야 나간다.
// ④ 정정 안내는 쓰지 않는다(화면에서 제거). StageId 4와 문구는 예전 이력·설정과 맞추려고 타입에만 남아 있다.

export type StageStatus = "done" | "cond" | "next" | "sched";
export type Stage = {
  id: StageId;
  name: string;
  when: string;
  /** 오늘부터 며칠째(0=오늘). null = 예보가 바뀔 때 */
  day: number | null;
  time: string | null;
  def: Date | null;
  job: JobRow | null;
  st: StageStatus;
};

/** 이번 강설에 해당하는 승인 건으로 보는 기간: 최근 이틀 사이 발표 기준 */
export const recentJobs = (jobs: JobRow[], day0: string) =>
  jobs.filter((j) => j.status !== "canceled" && j.retryOf === null && j.issuedAt.slice(0, 8) >= addDays(day0, -2));

export function stages(ev: SnowEvent | null, ctx: { cal: Cal; rules: Rules; day0: string; jobs: JobRow[] }): Stage[] {
  const { cal, rules, day0 } = ctx;
  const jobs = recentJobs(ctx.jobs, day0);
  const done = (id: StageId) => jobs.find((j) => j.stage === id) ?? null;
  if (!ev) return [];
  const sd = ev.start >> 1;
  const base: Omit<Stage, "def" | "job" | "st">[] = [
    { id: 1, name: STAGE_NAMES[1], when: "강설 2일 전", day: Math.max(0, sd - 2), time: rules.t1 },
  ];
  let found = false;
  return base.map((s) => {
    const def = s.day === null || !s.time ? null : kstAt(cal.days[s.day][3], s.time);
    const job = done(s.id);
    let st: StageStatus;
    if (job) st = "done";
    else if (!found) {
      st = "next";
      found = true;
    } else st = "sched";
    return { ...s, def, job, st };
  });
}

export function stLabel(st: StageStatus): [string, string] {
  if (st === "done") return ["승인 완료", "st-done"];
  if (st === "cond") return ["예보 해제 시", "st-cond"];
  if (st === "next") return ["승인 대기", "st-next"];
  return ["예약 · 승인 필요", "st-sched"];
}

/* ───────── 이력 화면: 같은 시각·단계·상태로 나간 발송 건을 한 회차로 묶음 ───────── */
export const jobTime = (j: JobRow) => j.scheduledAt ?? j.approvedAt;
export type Batch = {
  key: string;
  at: string;
  s: StageId;
  st: JobRow["status"];
  retry: boolean;
  items: JobRow[];
  n: number;
  ok: number;
  fail: number;
  toResend: JobRow[];
};
export function batches(rows: JobRow[], order: Record<string, number>, retried: Set<number>): Batch[] {
  const m = new Map<string, Batch>();
  rows.forEach((x) => {
    const at = jobTime(x);
    const key = [at.slice(0, 16), x.stage, x.status, x.retryOf ? 1 : 0, x.isSample ? 1 : 0].join("|");
    if (!m.has(key)) m.set(key, { key, at, s: x.stage, st: x.status, retry: !!x.retryOf, items: [], n: 0, ok: 0, fail: 0, toResend: [] });
    m.get(key)!.items.push(x);
  });
  return [...m.values()]
    .map((b) => {
      b.items.sort((a, c) => order[a.regionKey] - order[c.regionKey] || a.kind.localeCompare(c.kind));
      b.n = b.items.reduce((a, x) => a + x.targetCount, 0);
      b.ok = b.items.reduce((a, x) => a + x.ok, 0);
      b.fail = b.items.reduce((a, x) => a + x.fail, 0);
      b.toResend = b.items.filter((x) => (x.status === "sent" || x.status === "failed") && x.fail && !retried.has(x.id));
      return b;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
