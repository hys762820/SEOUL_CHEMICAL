// 강설 판단 엔진. 화면·DB·네트워크와 무관한 순수 함수만 둔다.
// 테스트: node --test lib/weather/  (engine.test.mjs)
// 이 파일은 다른 파일을 import 하지 않는다(node가 바로 읽을 수 있게).
//
// 판단 기준(확정, B안)
//  - 강수형태(PTY)가 눈(3)인 시간만 강설로 본다. 비(1)·비/눈(2)·소나기(4)는 강수확률이 높아도 뺀다.
//  - 중기예보는 날씨 문구(wf)가 '눈'만 가리킬 때(흐리고 눈, 구름많고 눈)만 강설. '비/눈'처럼 비가 섞이면 뺀다.
//  - 단계: 0 없음 · 1 내부 알림(pop1% 이상) · 2 발송 준비(pop2% 이상) · 3 대설 특보(기상청 발령, 확률과 무관)
//  - 예상 신적설(SNO)은 기상청 글자 그대로 보여 주기만 하고 단계 판단에 쓰지 않는다.

/* ───────── 반나절 한 칸 ───────── */
/**
 * p: 눈인 시간의 최고 강수확률(눈이 아니면 0) · pAll: 강수형태와 무관한 최고 강수확률
 * pty: 그 반나절에서 강수확률이 가장 높은 시간의 강수형태 · sno: 기상청 신적설 글자(없으면 null)
 * src: 'vilage' 단기예보 · 'mid' 중기예보(권역) · null 자료 없음
 */
export type Cell = { p: number; pAll: number; pty: number; sno: string | null; src: "vilage" | "mid" | null };
export const EMPTY_CELL: Cell = { p: 0, pAll: 0, pty: 0, sno: null, src: null };
export const HALVES = 14; // 7일 × 오전/오후

export type Rules = { pop1: number; pop2: number };
export type Level = 0 | 1 | 2 | 3;

/** 강수형태(PTY) 코드 — 단기예보 활용가이드: 없음(0) 비(1) 비/눈(2) 눈(3) 소나기(4) */
export const PTY = { none: 0, rain: 1, sleet: 2, snow: 3, shower: 4 } as const;

export const cellLevel = (c: Cell, r: Rules): 0 | 1 | 2 => (c.p >= r.pop2 ? 2 : c.p >= r.pop1 ? 1 : 0);

/** 중기예보 날씨 문구가 '눈'만 가리키면 true (B안: 비가 섞이면 false) */
export const isSnowOnlyWf = (wf: unknown) => typeof wf === "string" && wf.includes("눈") && !wf.includes("비");

/* ───────── 예상 신적설(SNO) 글자 ───────── */
// 활용가이드: '적설없음'(-, null, 0) · '0.5cm 미만' · '0.5~4.9cm는 실수+cm' · '5.0cm 이상'
// 연장 예보일(글피·그글피)은 정성 코드: 1 보통 눈(시간당 1cm 미만) · 2 많은 눈(시간당 1cm 이상)
export function snoText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || s === "-" || s === "0" || s === "적설없음") return null;
  if (s === "1") return "보통 눈(시간당 1cm 미만)";
  if (s === "2") return "많은 눈(시간당 1cm 이상)";
  return s;
}
/** 여러 시간의 신적설 글자 중 '가장 많은' 것을 고를 때만 쓰는 순위. 값 자체는 바꾸지 않는다 */
export function snoRank(s: string | null): number {
  if (!s) return 0;
  if (s.includes("미만") && s.startsWith("0.5")) return 0.4;
  if (s.startsWith("보통 눈")) return 0.5;
  if (s.startsWith("많은 눈")) return 1.5;
  if (s.includes("이상")) return 5;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0.1;
}
const maxSno = (a: string | null, b: string | null) => (snoRank(b) > snoRank(a) ? b : a);

/* ───────── 날짜 ───────── */
/** 'YYYYMMDD' 두 날짜의 일 수 차이 (b - a) */
export function dayDiff(a: string, b: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
  return Math.round((t(b) - t(a)) / 864e5);
}
export function addDays(ymd: string, n: number): string {
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}
/** 서울 시각의 연·월·일·시·분 (서버가 UTC여도 같은 값) */
export function kst(d: Date) {
  const k = new Date(d.getTime() + 9 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  const ymd = `${k.getUTCFullYear()}${p(k.getUTCMonth() + 1)}${p(k.getUTCDate())}`;
  return { ymd, h: k.getUTCHours(), mi: k.getUTCMinutes(), dow: k.getUTCDay(), hm: `${p(k.getUTCHours())}${p(k.getUTCMinutes())}` };
}

/** 단기예보 발표시각(활용가이드): 02 05 08 11 14 17 20 23시, 발표 10분 뒤부터 API 제공 */
export const VILAGE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23];
/** 지금 받을 수 있는 가장 최근 단기예보 발표 'YYYYMMDDHHMM' */
export function latestVilageBase(now: Date): string {
  const { ymd, h, mi } = kst(now);
  const m = h * 60 + mi;
  const ok = VILAGE_HOURS.filter((x) => x * 60 + 10 <= m);
  if (ok.length) return `${ymd}${String(ok[ok.length - 1]).padStart(2, "0")}00`;
  return `${addDays(ymd, -1)}2300`;
}
/** 한 단계 전 발표 (응답이 비었을 때 다시 요청용) */
export function prevVilageBase(base: string): string {
  const ymd = base.slice(0, 8),
    h = +base.slice(8, 10);
  const i = VILAGE_HOURS.indexOf(h);
  if (i > 0) return `${ymd}${String(VILAGE_HOURS[i - 1]).padStart(2, "0")}00`;
  return `${addDays(ymd, -1)}2300`;
}
/** 중기예보 발표시각 후보(최근 것부터). 활용가이드: 06·18시 (2026.11.26 이후 18시 1회로 바뀌었을 수 있음) */
export function midTmFcCandidates(now: Date): string[] {
  const { ymd, h, mi } = kst(now);
  const m = h * 60 + mi;
  const out: string[] = [];
  if (m >= 18 * 60 + 10) out.push(`${ymd}1800`);
  if (m >= 6 * 60 + 10) out.push(`${ymd}0600`);
  out.push(`${addDays(ymd, -1)}1800`, `${addDays(ymd, -1)}0600`);
  return out;
}

/* ───────── 단기예보 → 반나절 14칸 ───────── */
export type VilageItem = { category: string; fcstDate: string; fcstTime: string; fcstValue: string | number };

export function vilageToHalfDays(items: VilageItem[], day0: string, n = HALVES): Cell[] {
  // 시간별 POP·PTY·SNO 모으기
  const hours = new Map<string, { POP?: number; PTY?: number; SNO?: string | null }>();
  for (const it of items) {
    if (it.category !== "POP" && it.category !== "PTY" && it.category !== "SNO") continue;
    const k = it.fcstDate + String(it.fcstTime).padStart(4, "0");
    const h = hours.get(k) ?? {};
    if (it.category === "SNO") h.SNO = snoText(it.fcstValue);
    else if (it.category === "POP") h.POP = Number(it.fcstValue);
    else h.PTY = Number(it.fcstValue);
    hours.set(k, h);
  }
  const out: Cell[] = Array.from({ length: n }, () => ({ ...EMPTY_CELL }));
  const bestAll: number[] = Array(n).fill(-1);
  for (const [k, h] of hours) {
    const i = dayDiff(day0, k.slice(0, 8)) * 2 + (+k.slice(8, 10) >= 12 ? 1 : 0);
    if (i < 0 || i >= n) continue;
    const c = out[i],
      pop = h.POP ?? 0,
      pty = h.PTY ?? 0;
    c.src = "vilage";
    if (pop > c.pAll) c.pAll = pop;
    if (pop > bestAll[i]) {
      bestAll[i] = pop;
      c.pty = pty;
    }
    if (pty === PTY.snow) {
      if (pop > c.p) c.p = pop;
      c.sno = maxSno(c.sno, h.SNO ?? null);
    }
  }
  return out;
}

/* ───────── 중기예보 → 반나절 칸 (단기예보가 없는 날만 채움) ───────── */
export type MidItem = Record<string, string | number | null | undefined>;

export function midToHalfDays(item: MidItem, tmFc: string, day0: string, n = HALVES): Cell[] {
  const out: Cell[] = Array.from({ length: n }, () => ({ ...EMPTY_CELL }));
  const base = tmFc.slice(0, 8);
  for (let d = 4; d <= 7; d++) {
    (["Am", "Pm"] as const).forEach((ap, half) => {
      const rn = item[`rnSt${d}${ap}`],
        wf = item[`wf${d}${ap}`];
      if (rn === undefined || rn === null || rn === "") return; // 18시 발표에는 4일 후 값이 없다
      const i = dayDiff(day0, addDays(base, d)) * 2 + half;
      if (i < 0 || i >= n) return;
      const p = Number(rn) || 0;
      out[i] = { p: isSnowOnlyWf(wf) ? p : 0, pAll: p, pty: isSnowOnlyWf(wf) ? PTY.snow : 0, sno: null, src: "mid" };
    });
  }
  return out;
}

/** 단기예보 칸이 있으면 그것을, 없으면 중기예보 칸 */
export const mergeCells = (vilage: Cell[], mid: Cell[] | undefined): Cell[] =>
  vilage.map((c, i) => (c.src ? c : (mid?.[i] ?? c)));

/** 여러 격자(시·군·구)의 칸 중 칸마다 가장 높은 것 — 시·도 색칠용 */
export function maxCells(list: Cell[][], n = HALVES): Cell[] {
  return Array.from({ length: n }, (_, i) => {
    let best: Cell = { ...EMPTY_CELL };
    for (const cells of list) {
      const c = cells[i];
      if (!c) continue;
      if (c.p > best.p || (c.p === best.p && c.pAll > best.pAll)) best = { ...c, sno: maxSno(best.sno, c.sno) };
      else best = { ...best, sno: maxSno(best.sno, c.sno), src: best.src ?? c.src };
    }
    return best;
  });
}

/* ───────── 기상특보(대설) ───────── */
/** getPwnCd 응답 한 줄 (활용가이드 응답 필드 그대로) */
export type PwnItem = {
  areaCode: string;
  areaName?: string;
  warnVar: number | string; // 1 강풍 2 호우 3 한파 4 건조 5 폭풍해일 6 풍랑 7 태풍 8 대설 9 황사 12 폭염 13 열대야
  warnStress: number | string; // 0 주의보 1 경보 2 중대경보
  command: number | string; // 1 발표 2 해제 3 연장 6 정정 7 변경발표 8 변경해제
  tmFc: string | number; // 발표시각 YYYYMMDDHHMM
  startTime?: string | number | null;
  endTime?: string | number | null;
  cancel?: number | string; // 0 정상 1 취소된 특보
};
export type WarnLevel = "watch" | "warning";
export type SnowWarn = {
  areaCode: string;
  areaName: string;
  level: WarnLevel;
  status: "on" | "off";
  issuedAt: string; // YYYYMMDDHHMM
  effectiveAt: string | null;
};
export const WARN_SNOW = 8;
const OFF_COMMANDS = new Set([2, 8]);

/** 대설(8) 특보만 남기고, 특보구역마다 가장 최근 발표 상태를 돌려준다. 한파 등 다른 특보와 취소된 특보는 버린다 */
export function snowWarnings(items: PwnItem[]): SnowWarn[] {
  const latest = new Map<string, PwnItem>();
  for (const it of items) {
    if (Number(it.warnVar) !== WARN_SNOW) continue;
    if (Number(it.cancel ?? 0) === 1) continue;
    if (!String(it.areaCode).startsWith("L")) continue; // 육상 구역만
    const prev = latest.get(it.areaCode);
    if (!prev || String(it.tmFc) >= String(prev.tmFc)) latest.set(it.areaCode, it);
  }
  return [...latest.values()].map((it) => {
    const off = OFF_COMMANDS.has(Number(it.command));
    return {
      areaCode: it.areaCode,
      areaName: it.areaName ?? "",
      level: Number(it.warnStress) >= 1 ? "warning" : "watch",
      status: off ? "off" : "on",
      issuedAt: String(it.tmFc),
      effectiveAt: (off ? it.endTime : it.startTime) ? String(off ? it.endTime : it.startTime) : null,
    };
  });
}
/** 같은 지역에 여러 특보가 있으면 경보 > 주의보, 같으면 최근 발표 */
export function strongerWarn(a: SnowWarn | null, b: SnowWarn | null): SnowWarn | null {
  if (!a) return b;
  if (!b) return a;
  if (a.status !== b.status) return a.status === "on" ? a : b;
  if (a.level !== b.level) return a.level === "warning" ? a : b;
  return b.issuedAt > a.issuedAt ? b : a;
}
export const warnName = (w: { level: WarnLevel }) => (w.level === "warning" ? "대설경보" : "대설주의보");

/* ───────── 지역 판단 ───────── */
export type SnowEvent = {
  start: number;
  end: number;
  /** 구간 안 눈 강수확률 최고값 (대설 특보로만 잡힌 구간이면 0일 수 있음) */
  peak: number;
  /** 구간 안 기상청 신적설 글자 중 가장 많은 것 */
  sno: string | null;
  /** 구간에 중기(권역) 예보가 섞였는지 */
  mid: boolean;
  warn: SnowWarn | null;
};
export type RegionInfo = { max: Level; maxP: number; ev: SnowEvent | null };

/**
 * win 칸(72시간=6, 7일=14) 안에서 판단한다.
 * - 첫 '발송 준비(2)' 구간을 강설 구간(ev)으로 잡는다.
 * - 대설 특보(발령 중)가 있으면 단계 3이고, 확률과 관계없이 구간을 만든다(임시 결정 Q5).
 */
/** from: 판단을 시작하는 칸 (2026-12-12 A안: 지금 시간대부터, 지난 칸은 빼고 끝(win)은 그대로). 기본 0 */
export function regionInfo(cells: Cell[], win: number, rules: Rules, warn: SnowWarn | null = null, from = 0): RegionInfo {
  const on = warn && warn.status === "on" ? warn : null;
  let max: Level = 0,
    maxP = 0,
    start = -1;
  for (let i = from; i < Math.min(win, cells.length); i++) {
    const l = cellLevel(cells[i], rules);
    if (l > max) max = l;
    if (cells[i].p > maxP) maxP = cells[i].p;
    if (start < 0 && l >= 2) start = i;
  }
  if (on) max = 3;
  if (start < 0 && on) {
    start = from;
    for (let i = from; i < Math.min(win, cells.length); i++)
      if (cells[i].p > 0) {
        start = i;
        break;
      }
  }
  if (start < 0) return { max, maxP, ev: null };
  let end = start;
  const keep = (i: number) => cellLevel(cells[i], rules) >= 2 || (!!on && cells[i].p > 0);
  while (end + 1 < cells.length && keep(end + 1)) end++;
  let peak = 0,
    sno: string | null = null,
    mid = false;
  for (let i = start; i <= end; i++) {
    peak = Math.max(peak, cells[i].p);
    sno = maxSno(sno, cells[i].sno);
    if (cells[i].src === "mid") mid = true;
  }
  return { max, maxP, ev: { start, end, peak, sno, mid, warn: on } };
}

/** 지도·타일 한 칸의 색 단계 */
export const slotLevel = (c: Cell, rules: Rules, warn: SnowWarn | null): Level =>
  warn && warn.status === "on" ? 3 : cellLevel(c, rules);

/* ───────── 내부 알림 키 ───────── */
// 예보 알림: 출처 + 지역 + 단계 + 예보 발표 시각. 특보 알림: 지역 + 특보 종류(주의보·경보·해제) + 특보 발표 시각.
export type AlertDraft = { source: "fcst" | "wrn"; regionKey: string; level: string; issuedAt: string };
export const alertKey = (a: AlertDraft) => [a.source, a.regionKey, a.level, a.issuedAt].join("|");

/** 시·도별 판단 결과로 이번 발표에 띄울 알림 목록을 만든다 */
export function alertDrafts(
  regions: { key: string; cells: Cell[]; warn: SnowWarn | null }[],
  rules: Rules,
  issuedAt: string,
  now: Date,
): AlertDraft[] {
  const out: AlertDraft[] = [];
  const dayAgo = kst(new Date(now.getTime() - 864e5));
  const recent = (t: string) => t >= dayAgo.ymd + dayAgo.hm;
  for (const r of regions) {
    let lv = 0;
    for (const c of r.cells) lv = Math.max(lv, cellLevel(c, rules));
    if (lv > 0) out.push({ source: "fcst", regionKey: r.key, level: String(lv), issuedAt });
    if (r.warn?.status === "on") out.push({ source: "wrn", regionKey: r.key, level: r.warn.level, issuedAt: r.warn.issuedAt });
    else if (r.warn?.status === "off" && recent(r.warn.issuedAt))
      out.push({ source: "wrn", regionKey: r.key, level: "off", issuedAt: r.warn.issuedAt });
  }
  return out;
}

/** 'YYYYMMDDHHMM' → 'MM.DD HH:MM' */
export const tmLabel = (t: string | null | undefined) => (t && t.length >= 12 ? `${t.slice(4, 6)}.${t.slice(6, 8)} ${t.slice(8, 10)}:${t.slice(10, 12)}` : "");
