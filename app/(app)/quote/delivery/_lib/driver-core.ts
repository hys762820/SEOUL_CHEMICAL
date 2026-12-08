// 기사 링크 계산 규칙 (설계서 5-3, 시제품 lib/core.js 를 옮김).
// 기사 위치(좌표)는 받지 않는다. 버튼 누른 시각만으로 진행·도착 예정·알림·고객 문자를 정한다.
// 배송지 버튼 흐름: [TMAP으로 안내] → [도착] → [출발](이 곳 완료 + 다음 곳으로). 저장하는 버튼 종류 'done' 이 배송지에서의 [출발]이다.
// 순수 함수: 노선 상태(r)를 바꾸고, 저장할 것(알림·문자·버튼 기록·하차 기록)은 ctx.fx 에 모은다. 저장은 driver-link-db.ts.

export const DEFAULT_UNLOAD = { 지상: 20, 지하: 35 } as const; // 하차 기록이 없을 때 (분) — 회사에 물어 조정
export const TONBAG_EXTRA = 10; // 톤백이 있으면 더하는 하차 시간(분)
export const LATE_MIN = 15; // 예정보다 이만큼 지나도 버튼이 없으면 경고
export const SOON_MIN = 30; // "30분 전" 문자 기준
export const LEARN_KEEP = 10; // 최근 몇 건으로 평균 낼지
export const LEARN_MIN = 1;
export const LEARN_MAX = 180;
export const ETA_ALERT_MIN = 3; // 도착 예정이 이만큼 바뀌면 알림 (TMAP 재조회 때만)

export type Place = "지상" | "지하";
export type MsgKind = "dayBefore" | "depart" | "soon" | "done";
/** depart: 창고 출발, nav: TMAP 안내, arrive: 도착, done: 배송지에서 출발(완료), fail: 못 내림 */
export type EventType = "depart" | "nav" | "arrive" | "done" | "fail";
export type Actor = "driver" | "office" | "auto";
export type Level = "info" | "warn";
export type Window = { from: number | null; to: number | null };

export type LinkStop = {
  /** 방문 순서 (1부터) */
  seq: number;
  quoteNo: string | null;
  /** 하차 시간 학습 키 (아파트 이름 해시) */
  aptKey: string;
  apt: string;
  addr: string;
  items: string;
  place: Place;
  tonbag: boolean;
  /** 수작업 / 지게차 등 */
  method: string;
  /** 약속 시간 (분). 없으면 null */
  window: Window | null;
  /** 현장 전화 (배송지 휴대폰, 없으면 사무실번호) */
  tel: string | null;
  /** 아파트 안내 문자 받는 번호 (배송지 휴대폰만. 유선은 문자를 못 받음) */
  mobile: string | null;
  /** 배송지 담당자 */
  contact: string | null;
  /** 약속을 못 지키는 줄 알고 보낸 이유 (사무실이 [이대로 확정]) */
  lateOk?: string | null;
  driveMin: number;
  driveKm: number | null;
  driveSrc: string;
  arrivedAt: number | null;
  doneAt: number | null;
  doneAuto: boolean;
  failedAt: number | null;
  failReason: string | null;
  legLiveAt: number | null;
  lastEta: number | null;
  lateAlerted: boolean;
  unloadExpected: number | null;
  sent: Partial<Record<MsgKind, number>>;
};

export type LinkRoute = {
  driver: string;
  ton: number;
  plannedStart: number;
  departedAt: number | null;
  /** 마지막 곳 → 창고 운전 시간 */
  backDriveMin: number;
  /** 쉬는 자리: afterSeq 번 배송지 하차 뒤 len분 (배차 때 약속에 지장 없는 자리로 정함). 없으면 이 노선에선 안 쉼 */
  rest?: { afterSeq: number; len: number } | null;
  stops: LinkStop[];
};

export type Effects = {
  alerts: { at: number; text: string; level: Level }[];
  messages: { at: number; seq: number; kind: MsgKind; to: string | null; text: string }[];
  events: { at: number; seq: number | null; type: EventType; actor: Actor }[];
  samples: { aptKey: string; place: Place; minutes: number; at: number }[];
};

export type Ctx = {
  now: number;
  /** "aptKey|place" → 최근 하차 시간(분) */
  samples: Record<string, number[]>;
  companyName: string;
  /** 문자에 넣을 회사 대표번호 */
  companyTel: string;
  fx: Effects;
};

export const newEffects = (): Effects => ({ alerts: [], messages: [], events: [], samples: [] });

export const hasEffects = (fx: Effects) => fx.alerts.length + fx.messages.length + fx.events.length + fx.samples.length > 0;

const KST = 9 * 3600_000;
/** 서울 시각 HH:MM */
export function hhmm(ms: number): string {
  const d = new Date(ms + KST);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
/** 서울 기준 그날 0시부터 지난 분 */
const minuteOfDay = (ms: number) => {
  const d = new Date(ms + KST);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
/** 서울 기준 그날 0시 (ms) */
export const dayStart = (ms: number) => ms - ((ms + KST) % 86_400_000);
/** 그날(서울) 0시부터 분 */
export const minOfDay = (ms: number) => Math.round((ms - dayStart(ms)) / 60_000);
/** 서울 날짜 YYYY-MM-DD */
export const kstDate = (ms: number) => new Date(ms + KST).toISOString().slice(0, 10);

/** 하차 장소 글자 → 지상/지하 */
export const placeOf = (text: string): Place => (/지하/.test(text) ? "지하" : "지상");

export const learnKey = (s: Pick<LinkStop, "aptKey" | "place">) => `${s.aptKey}|${s.place}`;

/** 하차 예상: 그 아파트·하차 방식 최근 10건 평균, 없으면 기본값 */
export function unloadMin(s: LinkStop, samples: Record<string, number[]>): { min: number; src: string } {
  const rec = samples[learnKey(s)];
  if (rec && rec.length) {
    const avg = Math.round(rec.reduce((a, b) => a + b, 0) / rec.length);
    return { min: avg, src: `기록 ${rec.length}회 평균` };
  }
  return { min: DEFAULT_UNLOAD[s.place] + (s.tonbag ? TONBAG_EXTRA : 0), src: "기본값" };
}

/** 사무실 [빼기] (출발 뒤 일정이 바뀐 곳): 못 내림 기록에 이 표시를 붙여 '빠짐 · 안 가도 됩니다'로 보여 준다 */
export const CANCEL_MARK = "[빠짐] ";
export const isCancelled = (reason: string | null | undefined) => !!reason?.startsWith(CANCEL_MARK);

export type StopStatus = "pending" | "arrived" | "done" | "failed";
export type StopView = LinkStop & {
  status: StopStatus;
  eta: number | null;
  etd: number | null;
  late: string | null;
  /** 늦음 경고일 때 예정보다 지난 분 */
  lateMin: number | null;
  current: boolean;
  promiseLate: boolean;
  unload: number;
  unloadSrc: string;
  /** 이 곳 하차 뒤 휴식 (ms). 아직 안 쉬었을 때만 */
  restAfter: { from: number; to: number } | null;
};
export type RouteView = { stops: StopView[]; returnAt: number; allDone: boolean };

/**
 * 도착 예정 (computeRoute). t = 출발 시각(없으면 계획 출발).
 * 출발(완료)/못 내림이면 t = 그 시각. 도착했으면 eta = 도착 시각, 떠날 예정 = max(도착 + 하차 예상, 지금).
 * 아니면 eta = t + 구간 운전(출발 후엔 max(그 값, 지금)), 떠날 예정 = eta + 하차 예상. 마지막에 창고 복귀 운전을 더한다.
 */
export function computeRoute(r: LinkRoute, now: number, samples: Record<string, number[]>): RouteView {
  let t = r.departedAt ?? r.plannedStart;
  const started = r.departedAt != null;
  let currentFound = false;
  // 휴식: 정해 둔 곳 하차 뒤에 쉰다. 다음 곳에 이미 도착·완료했으면 실제 시각을 따른다
  const restLen = r.rest?.len ?? 0;
  let prev: StopView | null = null;
  const stops = r.stops.map((s): StopView => {
    const u = unloadMin(s, samples);
    const out: StopView = { ...s, status: "pending", eta: null, etd: null, late: null, lateMin: null, current: false, promiseLate: false, unload: u.min, unloadSrc: u.src, restAfter: null };
    if (restLen && prev && prev.seq === r.rest!.afterSeq && s.arrivedAt == null && s.doneAt == null && s.failedAt == null) {
      prev.restAfter = { from: t, to: t + restLen * 60000 };
      t += restLen * 60000;
    }
    prev = out;
    if (s.doneAt != null || s.failedAt != null) {
      out.status = s.failedAt != null ? "failed" : "done";
      t = (s.doneAt ?? s.failedAt)!;
      return out;
    }
    const rawArr = t + s.driveMin * 60000;
    if (s.arrivedAt != null) {
      out.status = "arrived";
      out.eta = s.arrivedAt;
      out.etd = Math.max(s.arrivedAt + u.min * 60000, now);
      if (now > s.arrivedAt + (u.min + LATE_MIN) * 60000) {
        out.late = `출발 버튼 없음 (도착 후 ${Math.round((now - s.arrivedAt) / 60000)}분)`;
        out.lateMin = Math.round((now - s.arrivedAt) / 60000) - u.min;
      }
    } else {
      out.eta = started ? Math.max(rawArr, now) : rawArr;
      out.etd = out.eta + u.min * 60000;
      if (started && !currentFound && now > rawArr + LATE_MIN * 60000) {
        out.late = `도착 버튼 없음 (예정 ${hhmm(rawArr)}, ${Math.round((now - rawArr) / 60000)}분 지남)`;
        out.lateMin = Math.round((now - rawArr) / 60000);
      }
    }
    if (!currentFound) {
      out.current = true;
      currentFound = true;
    }
    if (s.window?.to != null && out.status === "pending" && minuteOfDay(out.eta) > s.window.to) out.promiseLate = true;
    t = out.etd;
    return out;
  });
  // 마지막 곳 하차 뒤에 쉬는 노선 (다 끝났으면 실제 시각대로)
  const lastOut = stops[stops.length - 1];
  if (restLen && lastOut && currentFound && lastOut.seq === r.rest!.afterSeq) {
    lastOut.restAfter = { from: t, to: t + restLen * 60000 };
    t += restLen * 60000;
  }
  return { stops, returnAt: t + r.backDriveMin * 60000, allDone: !currentFound };
}

/** 받침 있으면 "은", 없으면 "는" (한글이 아니면 "은(는)") */
function eunNeun(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return (c - 0xac00) % 28 ? "은" : "는";
  return "은(는)";
}

/** 아파트 안내 문구 (설계서 1장). 위치·지도 없이 상태만, 회사 대표번호만 */
export function customerText(kind: MsgKind, s: Pick<LinkStop, "apt">, seq: number, eta: number | null, company: { name: string; tel: string }): string {
  const head = `[${company.name}]`;
  const at = eta != null ? hhmm(eta) : "-";
  switch (kind) {
    case "dayBefore":
      return `${head} 내일 ${s.apt}에 제설제 배송 예정입니다. 하차 장소 확인 부탁드립니다. 문의 ${company.tel}`;
    case "depart":
      return `${head} 오늘 제설제 배송 차량이 출발했습니다. ${s.apt}${eunNeun(s.apt)} ${seq}번째, 약 ${at} 도착 예정입니다.`;
    case "soon":
      return `${head} 약 30분 후(${at}경) ${s.apt}에 도착 예정입니다.`;
    case "done":
      return `${head} ${s.apt} 제설제 하차가 완료되었습니다. 감사합니다.`;
  }
}

/** 고객 문자 (sendMsg). 종류마다 1번만 */
export function sendMsg(r: LinkRoute, s: LinkStop, kind: MsgKind, ctx: Ctx): void {
  if (s.sent[kind]) return;
  const c = computeRoute(r, ctx.now, ctx.samples).stops.find((x) => x.seq === s.seq)!;
  s.sent[kind] = ctx.now;
  ctx.fx.messages.push({
    at: ctx.now,
    seq: s.seq,
    kind,
    to: s.mobile,
    text: customerText(kind, s, c.seq, c.eta, { name: ctx.companyName, tel: ctx.companyTel }),
  });
}

function alertOffice(ctx: Ctx, text: string, level: Level = "info"): void {
  ctx.fx.alerts.push({ at: ctx.now, text, level });
}

/**
 * 도착 예정 변경 알림 (etaCheck). 대기 중 배송지의 eta 가 last_eta 와 3분 이상 다르면 첫 곳만 한 줄.
 * silent: 버튼 처리 직후에는 기준값만 갱신 (출발 알림에 다음 도착 예정이 이미 들어 있음)
 */
export function etaCheck(r: LinkRoute, why: string, silent: boolean, ctx: Ctx): void {
  const changes: { apt: string; from: number; to: number; diff: number }[] = [];
  for (const c of computeRoute(r, ctx.now, ctx.samples).stops) {
    const s = r.stops.find((x) => x.seq === c.seq)!;
    if (c.status !== "pending") {
      s.lastEta = null;
      continue;
    }
    if (s.lastEta != null && Math.abs(c.eta! - s.lastEta) >= ETA_ALERT_MIN * 60000)
      changes.push({ apt: c.apt, from: s.lastEta, to: c.eta!, diff: Math.round((c.eta! - s.lastEta) / 60000) });
    s.lastEta = c.eta;
  }
  if (silent || !changes.length || r.departedAt == null) return;
  const f = changes[0];
  const sign = f.diff > 0 ? `+${f.diff}` : `${f.diff}`;
  alertOffice(ctx, `${r.driver} · ${f.apt} 도착 예정 ${hhmm(f.from)} → ${hhmm(f.to)} (${sign}분, ${why})`, f.diff > 0 ? "warn" : "info");
}

/** 시간이 흘러서 생기는 일 (tick): 30분 전 문자, 늦음 경고(배송지마다 1번) */
export function tick(r: LinkRoute, ctx: Ctx): void {
  if (r.departedAt == null) return;
  const c = computeRoute(r, ctx.now, ctx.samples);
  const next = c.stops.find((x) => x.status === "pending");
  if (next && !next.sent.soon && next.eta! - ctx.now <= SOON_MIN * 60000) sendMsg(r, r.stops.find((x) => x.seq === next.seq)!, "soon", ctx);
  for (const x of c.stops) {
    const s = r.stops.find((y) => y.seq === x.seq)!;
    if (x.late && !s.lateAlerted) {
      s.lateAlerted = true;
      alertOffice(ctx, `⚠ ${r.driver} · ${x.apt} ${x.late}`, "warn");
    }
  }
}

/** 다음 배송지로 넘어가면 앞의 미완료 배송지는 자동 완료 (completeBefore) */
function completeBefore(r: LinkRoute, idx: number, why: string, ctx: Ctx): void {
  for (let i = 0; i < idx; i++) {
    const s = r.stops[i];
    if (s.doneAt != null || s.failedAt != null) continue;
    s.doneAt = ctx.now;
    s.doneAuto = true;
    ctx.fx.events.push({ at: ctx.now, seq: s.seq, type: "done", actor: "auto" });
    alertOffice(ctx, `⚠ ${r.driver} · ${s.apt} 자동 완료 (버튼 없이 ${why})`, "warn");
    sendMsg(r, s, "done", ctx);
  }
}

/**
 * 사무실 [다 끝남으로 처리]: 복귀 예정이 지났는데 버튼 기록이 없을 때 (기사님이 깜빡함).
 * 남은 곳을 모두 완료로 바꾸고, 출발 기록이 없으면 출발 예정 시각을 출발로 둔다.
 * 아파트 담당자 문자는 보내지 않는다 (이미 지난 일이라).
 */
export function finishAllByOffice(r: LinkRoute, ctx: Ctx): number {
  const t = ctx.now;
  let n = 0;
  if (r.departedAt == null) r.departedAt = Math.min(t, r.plannedStart);
  for (const s of r.stops) {
    if (s.doneAt != null || s.failedAt != null) continue;
    s.doneAt = t;
    ctx.fx.events.push({ at: t, seq: s.seq, type: "done", actor: "office" });
    n++;
  }
  if (n) alertOffice(ctx, `${r.driver} · 남은 ${n}곳 사무실에서 끝남으로 처리`);
  return n;
}

const BTN: Record<EventType, string> = { depart: "출발", nav: "TMAP 안내", arrive: "도착", done: "출발", fail: "못 내림" };

/** 배송지 출발 알림: 다음 곳 도착 예정 또는 창고 복귀 예정 */
function doneAlert(r: LinkRoute, s: LinkStop, ctx: Ctx): void {
  const c = computeRoute(r, ctx.now, ctx.samples);
  const next = c.stops.find((x) => x.status === "pending");
  const nx = next ? ` → 다음 ${next.apt} ${hhmm(next.eta!)} 도착 예정` : ` → 마지막, 창고 복귀 ${hhmm(c.returnAt)} 예정`;
  alertOffice(ctx, `${r.driver} · ${s.apt} 출발${nx}`);
}

/** 다음 대기 배송지 (없으면 null) */
export function nextPendingSeq(r: LinkRoute, seq: number): number | null {
  const i = r.stops.findIndex((x) => x.seq === seq);
  return r.stops.slice(i + 1).find((x) => x.doneAt == null && x.failedAt == null)?.seq ?? null;
}

/** 버튼 처리 (기사 또는 사무실 대신 입력). 처리 뒤 도착 예정 기준값만 조용히 갱신 */
export function handle(r: LinkRoute, type: EventType, seq: number | null, reason: string | null, actor: Actor, ctx: Ctx): void {
  handleInner(r, type, seq, reason, actor, ctx);
  etaCheck(r, BTN[type], true, ctx);
}

function handleInner(r: LinkRoute, type: EventType, seq: number | null, reason: string | null, actor: Actor, ctx: Ctx): void {
  const t = ctx.now;
  const idx = seq == null ? -1 : r.stops.findIndex((s) => s.seq === seq);
  const s = idx >= 0 ? r.stops[idx] : undefined;
  if (type !== "depart" && !s) throw new Error("배송지 없음");
  if (!(type in BTN)) throw new Error("알 수 없는 버튼");
  ctx.fx.events.push({ at: t, seq: s?.seq ?? null, type, actor });

  // 출발 전에 다른 버튼이 오면 그 시각을 출발로 (자동 출발)
  if (type === "depart" || (r.departedAt == null && type !== "fail")) {
    if (r.departedAt == null) {
      r.departedAt = t;
      alertOffice(ctx, `${r.driver} 출발`);
      for (const x of r.stops) sendMsg(r, x, "depart", ctx);
    }
    if (type === "depart") return;
  }
  if (!s) return;
  if (type === "nav") {
    completeBefore(r, idx, "다음 배송지 안내 시작", ctx);
    return;
  }
  if (type === "arrive") {
    completeBefore(r, idx, "다음 배송지 도착", ctx);
    if (s.arrivedAt != null) return;
    s.arrivedAt = t;
    alertOffice(ctx, `${r.driver} · ${s.apt} 도착`);
    return;
  }
  if (type === "done") {
    completeBefore(r, idx, "다음 배송지 출발", ctx);
    if (s.doneAt != null) return;
    s.doneAt = t;
    s.unloadExpected = unloadMin(s, ctx.samples).min; // 이번 기록을 넣기 전 예상값
    // [도착]과 [출발]을 둘 다 버튼으로 눌렀을 때만 학습 (자동 완료는 학습 안 함)
    if (s.arrivedAt != null) {
      const min = Math.round((t - s.arrivedAt) / 60000);
      if (min >= LEARN_MIN && min <= LEARN_MAX) {
        const k = learnKey(s);
        ctx.samples[k] = [...(ctx.samples[k] ?? []), min].slice(-LEARN_KEEP);
        ctx.fx.samples.push({ aptKey: s.aptKey, place: s.place, minutes: min, at: t });
      }
    }
    sendMsg(r, s, "done", ctx);
    doneAlert(r, s, ctx);
    return;
  }
  if (type === "fail") {
    if (s.failedAt != null || s.doneAt != null) return;
    s.failedAt = t;
    s.failReason = isCancelled(reason) ? reason! : reason?.trim() || "사유 없음";
    if (isCancelled(reason)) alertOffice(ctx, `${r.driver} · ${s.apt} 빠짐 (일정 변경, 사무실)`);
    else alertOffice(ctx, `⚠ ${r.driver} · ${s.apt} 못 내림 (${s.failReason})`, "warn");
  }
}

/**
 * [TMAP 안내] 때 다시 받을 구간 (refreshLegLive). 같은 구간은 하루 1번만.
 * 받을 구간이면 legLiveAt 을 찍고 { fromSeq(null = 창고), toSeq } 를 돌려준다.
 */
export function claimLeg(r: LinkRoute, seq: number, now: number): { fromSeq: number | null; toSeq: number } | null {
  const i = r.stops.findIndex((x) => x.seq === seq);
  const s = r.stops[i];
  if (!s || s.legLiveAt != null) return null;
  s.legLiveAt = now;
  return { fromSeq: i > 0 ? r.stops[i - 1].seq : null, toSeq: s.seq };
}

/** 구간 재조회 결과 반영. 운전 시간이 바뀌었으면 도착 예정 변경을 확인(3분 넘게 바뀌면 알림) */
export function applyLeg(r: LinkRoute, seq: number, leg: { min: number; km: number } | { error: string }, ctx: Ctx): void {
  const s = r.stops.find((x) => x.seq === seq);
  if (!s) return;
  if ("error" in leg) {
    s.driveSrc = `${s.driveSrc.replace(/ \(재조회.*\)$/, "")} (재조회 실패: ${leg.error.slice(0, 60)})`;
    return;
  }
  const before = s.driveMin;
  s.driveMin = leg.min;
  s.driveKm = leg.km;
  s.driveSrc = `TMAP 화물차 (출발 시점 교통 ${hhmm(ctx.now)})`;
  if (before !== leg.min) etaCheck(r, "교통", false, ctx);
}

/** 사무실 [전날 안내] */
export function sendDayBefore(r: LinkRoute, ctx: Ctx): void {
  for (const s of r.stops) if (s.doneAt == null && s.failedAt == null) sendMsg(r, s, "dayBefore", ctx);
}
