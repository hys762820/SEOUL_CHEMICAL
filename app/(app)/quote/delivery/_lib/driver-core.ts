// 기사 링크 계산 규칙 (설계서 5-3, 시제품 lib/core.js 를 옮김).
// 기사 위치(좌표)는 받지 않는다. 버튼 누른 시각만으로 진행·도착 예정·알림·고객 문자를 정한다.
// 배송지 버튼 흐름: [TMAP으로 안내] → [도착] → [출발](이 곳 완료 + 다음 곳으로). 저장하는 버튼 종류 'done' 이 배송지에서의 [출발]이다.
// 순수 함수: 노선 상태(r)를 바꾸고, 저장할 것(알림·문자·버튼 기록·하차 기록)은 ctx.fx 에 모은다. 저장은 driver-link-db.ts.

import { windowLabel } from "./time-window";
import { smsNumber } from "./phone";

export const DEFAULT_UNLOAD = { 지상: 20, 지하: 35 } as const; // 하차 기록이 없을 때 (분) — 회사에 물어 조정
export const TONBAG_EXTRA = 10; // 톤백이 있으면 더하는 하차 시간(분)
export const LATE_MIN = 15; // 예정보다 이만큼 지나도 버튼이 없으면 경고
export const LEARN_KEEP = 10; // 최근 몇 건으로 평균 낼지
export const LEARN_MIN = 1;
export const LEARN_MAX = 180;
export const ETA_ALERT_MIN = 3; // 도착 예정이 이만큼 바뀌면 알림 (TMAP 재조회 때만)
/** 지연 안내 기준 (분): 고객에게 알려 준 도착 시각보다 이만큼 넘게 늦어지면 지연 문자. 회사가 바꿀 수 있음 (설정 late_msg_min) */
export const LATE_MSG_DEFAULT_MIN = 30;
export const LATE_MSG_MIN_MIN = 10;
export const LATE_MSG_MAX_MIN = 120;

export type Place = "지상" | "지하";
/** late = 지연 안내: 알려 준 도착 시각보다 많이 늦어질 때 한 곳에 1번 (2026-12-11) */
export type MsgKind = "dayBefore" | "depart" | "soon" | "done" | "late";
/** depart: 창고 출발, nav: TMAP 안내, arrive: 도착, done: 배송지에서 출발(완료), fail: 못 내림 */
/** pick: 기사님이 접힌 배송지 카드를 눌러 그곳을 다음 곳으로 (순서 바꿈) */
export type EventType = "depart" | "nav" | "arrive" | "done" | "fail" | "pick";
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
  /** 고객에게 마지막으로 알려 준 도착 예정 (출발 · 다음 차례 · 지연 문자). 지연 안내 비교 기준 */
  told?: number | null;
  /** 사진을 못 찍은 이유 (기사님이 버튼으로 고름). 없으면 null */
  noPhotoReason?: string | null;
  /** 찍어 올린 사진 수 (읽을 때만 채움, 저장 안 함) */
  photos?: number;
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
  /** 사무실이 정한 원래 순서 (seq). 기사님이 바꿨어도 그대로 (기사 화면 '원래 순서로') */
  plannedOrder?: number[];
  /** 싣는 창고 이름 (출발지 여러 곳). 없으면 기본 창고 */
  depotName?: string | null;
  /** 싣는 창고 (들르는 순서). seqs: 여기서 싣는 배송지 (옛 링크엔 없음) */
  loads?: { name: string; seqs?: number[] }[];
  /** 관공서 운행: 계근표 사진(weighPhotos)을 올려야 출발 */
  gov?: boolean;
  /** 올린 계근표 사진 수 (읽을 때만 채움) */
  weighPhotos?: number;
};

/** 관공서 운행인데 계근표 사진 없이 출발하려 할 때 막는 글 (없으면 null) */
export function weighBlock(r: Pick<LinkRoute, "gov" | "weighPhotos" | "departedAt">): string | null {
  return r.gov && r.departedAt == null && !r.weighPhotos ? "관공서 운행은 계근표 사진을 먼저 찍어야 출발할 수 있어요" : null;
}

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
  /** 지연 안내 기준 (분). 없으면 LATE_MSG_DEFAULT_MIN */
  lateMsgMin?: number;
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
/** endAt: 마지막 곳 하차(·휴식) 끝 = 마지막 운행이면 퇴근 시각. returnAt: 그 뒤 창고 복귀 */
export type RouteView = { stops: StopView[]; returnAt: number; endAt: number; allDone: boolean };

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
  return { stops, returnAt: t + r.backDriveMin * 60000, endAt: t, allDone: !currentFound };
}

/** 받침 없거나 ㄹ 받침이면 "로", 아니면 "으로" (한글이 아니면 "로") */
function ro(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return "로";
  const jong = (c - 0xac00) % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}

/**
 * 아파트 안내 문구 (2026-12-11 사용자 결정: 출발 · 다음 차례 2가지만 보낸다. 전날은 버튼 없음, 완료는 안 보냄 — 문구만 남김).
 * 위치·지도 없이 상태만, 회사 대표번호만 (번호가 없으면 '문의'를 뺀다).
 * soon = 다음 차례: 바로 앞 곳(첫 곳은 창고)에서 이 곳으로 출발할 때. 시각은 그때 TMAP 화물차로 다시 받은 값 (now 부터 몇 분 뒤)
 */
export function customerText(kind: MsgKind, s: Pick<LinkStop, "apt">, seq: number, eta: number | null, company: { name: string; tel: string }, now?: number): string {
  const head = `[${company.name}]`;
  const at = eta != null ? hhmm(eta) : "-";
  const ask = company.tel ? ` 문의 ${company.tel}` : "";
  switch (kind) {
    case "dayBefore":
      return `${head} 내일 ${s.apt}에 제설제 배송 예정입니다. 하차 장소 확인 부탁드립니다.${ask}`;
    case "depart":
      return `${head} 오늘 ${s.apt} 제설제 배송 차량이 출발했습니다. 도착 예정은 약 ${at}입니다.${ask}`;
    case "soon": {
      const min = eta != null && now != null ? Math.max(1, Math.round((eta - now) / 60000)) : null;
      const when = min != null ? `약 ${min}분 뒤(${at}경)` : `약 ${at}경`;
      return `${head} 제설제 배송 차량이 지금 ${s.apt}${ro(s.apt)} 출발했습니다. ${when} 도착합니다.`;
    }
    case "done":
      return `${head} ${s.apt} 제설제 하차를 마쳤습니다. 감사합니다.${ask}`;
    case "late":
      return `${head} 고객님, 정말 죄송합니다. 교통 사정으로 ${s.apt} 제설제 도착이 늦어지고 있습니다. 새 도착 예정은 약 ${at}입니다. 기다리시게 해 드려 진심으로 죄송합니다.${ask}`;
  }
}

/** 고객 문자 (sendMsg). 종류마다 1번만 */
export function sendMsg(r: LinkRoute, s: LinkStop, kind: MsgKind, ctx: Ctx): void {
  if (s.sent[kind]) return;
  const c = computeRoute(r, ctx.now, ctx.samples).stops.find((x) => x.seq === s.seq)!;
  s.sent[kind] = ctx.now;
  if (kind !== "dayBefore" && kind !== "done" && c.eta != null) s.told = c.eta;
  ctx.fx.messages.push({
    at: ctx.now,
    seq: s.seq,
    kind,
    // 고객 문자는 010 휴대폰으로만 (사무실 · 유선 번호는 문자를 못 받음)
    to: smsNumber(s.mobile),
    text: customerText(kind, s, c.seq, c.eta, { name: ctx.companyName, tel: ctx.companyTel }, ctx.now),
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

/**
 * 다음 차례 문자 (soon): 이 곳으로 지금 출발. [TMAP 안내] · [출발 · 다음 곳] 뒤 TMAP 화물차로 구간을 다시 받은 다음 보낸다 (applyLeg).
 * 이미 도착 · 완료했거나 보냈으면 안 보냄
 */
export function sendNext(r: LinkRoute, seq: number, ctx: Ctx): void {
  const s = r.stops.find((x) => x.seq === seq);
  if (!s || r.departedAt == null || s.arrivedAt != null || s.doneAt != null || s.failedAt != null) return;
  sendMsg(r, s, "soon", ctx);
}

/**
 * 지연 안내 (late): 출발 · 다음 차례 문자로 알려 준 도착 시각(told)보다 기준(분) 넘게 늦어지거나,
 * 알려 줄 때는 약속 시간 안이었는데 이제 약속을 넘길 것 같으면. 한 곳에 1번만, 아직 도착 안 한 곳만.
 */
export function lateCheck(r: LinkRoute, ctx: Ctx): void {
  if (r.departedAt == null) return;
  const lim = (ctx.lateMsgMin ?? LATE_MSG_DEFAULT_MIN) * 60000;
  for (const c of computeRoute(r, ctx.now, ctx.samples).stops) {
    const s = r.stops.find((x) => x.seq === c.seq)!;
    if (c.status !== "pending" || c.eta == null || s.told == null || s.sent.late || s.arrivedAt != null) continue;
    const over = c.eta - s.told > lim;
    const missWindow = c.promiseLate && s.window?.to != null && minuteOfDay(s.told) <= s.window.to;
    if (over || missWindow) sendMsg(r, s, "late", ctx);
  }
}

/** 다음 차례 문자를 TMAP 재조회 없이 보내는 때: 앞 곳(첫 곳은 창고)을 떠난 지 이만큼 지났는데 아직 안 갔으면 (분) */
export const NEXT_FALLBACK_MIN = 2;

/** 시간이 흘러서 생기는 일 (tick): 못 보낸 다음 차례 문자, 지연 안내 문자, 늦음 경고(배송지마다 1번) */
export function tick(r: LinkRoute, ctx: Ctx): void {
  if (r.departedAt == null) return;
  const c = computeRoute(r, ctx.now, ctx.samples);
  const next = c.stops.find((x) => x.status === "pending");
  if (next && !next.sent.soon) {
    // 앞 곳을 떠난 때 (첫 곳이면 창고 출발). TMAP 재조회가 안 끝났거나 [TMAP 안내]를 안 눌렀어도 보내지게
    const i = r.stops.findIndex((x) => x.seq === next.seq);
    const prev = r.stops.slice(0, i).filter((x) => x.doneAt != null || x.failedAt != null);
    const leftAt = prev.length ? Math.max(...prev.map((x) => x.doneAt ?? x.failedAt ?? 0)) : r.departedAt;
    if (ctx.now - leftAt >= NEXT_FALLBACK_MIN * 60000) sendNext(r, next.seq, ctx);
  }
  lateCheck(r, ctx);
  for (const x of c.stops) {
    const s = r.stops.find((y) => y.seq === x.seq)!;
    if (x.late && !s.lateAlerted) {
      s.lateAlerted = true;
      alertOffice(ctx, `${r.driver} · ${x.apt} ${x.late}`, "warn");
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
    alertOffice(ctx, `${r.driver} · ${s.apt} 자동 완료 (버튼 없이 ${why})`, "warn");
    // 완료 문자는 보내지 않는다 (2026-12-11 사용자 결정: 문자 비용, 하차 사진이 증거)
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

const BTN: Record<EventType, string> = { depart: "출발", nav: "TMAP 안내", arrive: "도착", done: "출발", fail: "못 내림", pick: "순서 바꿈" };

/** 배송지 출발 알림: 다음 곳 도착 예정, 없으면 이 운행 끝 (다음 운행이 없으면 바로 퇴근) */
function doneAlert(r: LinkRoute, s: LinkStop, ctx: Ctx): void {
  const c = computeRoute(r, ctx.now, ctx.samples);
  const next = c.stops.find((x) => x.status === "pending");
  const nx = next ? ` → 다음 ${next.apt} ${hhmm(next.eta!)} 도착 예정` : " → 이 운행 마지막 곳";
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

  // 순서 바꿈: 고른 곳을 지금 곳 자리로 (출발로 치지 않음)
  if (type === "pick") {
    if (s) pickNext(r, idx, ctx);
    return;
  }
  // 출발: 기사 화면에 [출발] 버튼은 없다 (2026-12-08). 첫 [TMAP 안내]를 누른 때가 출발 (사무실 '출발' · 아파트 출발 안내).
  // [출발](사무실 대신 입력 등)도 그대로 출발.
  if (type === "depart" || (r.departedAt == null && type === "nav")) {
    if (r.departedAt == null) {
      r.departedAt = t;
      // 첫 [TMAP 안내]면 어디서 어디로 가는지까지 ('○○ 출발 · A창고 → 숲속마을 (08:45 도착 예정)')
      alertOffice(ctx, type === "nav" && s ? `${r.driver} 출발 · ${r.depotName ?? "창고"} → ${s.apt}${etaNote(r, s.seq, ctx)}` : `${r.driver} 출발`);
      orderAlert(r, ctx);
      // 첫 [TMAP 안내]로 가는 곳은 출발 문자 대신 다음 차례 문자 1통 (TMAP 재조회 뒤)
      for (const x of r.stops) if (!(type === "nav" && s && x.seq === s.seq)) sendMsg(r, x, "depart", ctx);
    }
    if (type === "depart") return;
  }
  // 안내 없이 바로 [도착]·[출발](이 곳 완료)이 오면 그때를 출발로 치지 않는다 (이미 도착했으니 아파트 출발 안내도 안 보냄).
  // 출발 시각은 '그 곳 도착 − 앞 구간 운전 · 앞 곳 하차'로 거꾸로 어림해 시간 계산에만 쓰고, 사무실에 '출발 버튼 없음 (추정)'으로 알린다
  if (r.departedAt == null && (type === "arrive" || type === "done") && s) {
    let back = 0;
    for (let i = 0; i <= idx; i++) {
      const x = r.stops[i];
      if (x.doneAt != null || x.failedAt != null) continue;
      back += x.driveMin + (i < idx ? unloadMin(x, ctx.samples).min : 0);
    }
    r.departedAt = Math.min(t, t - back * 60000);
    alertOffice(ctx, `${r.driver} 출발 버튼 없음 (안내 없이 ${s.apt} 도착 · 출발 추정 ${hhmm(r.departedAt)})`);
    orderAlert(r, ctx);
  }
  if (!s) return;
  if (type === "nav") {
    completeBefore(r, idx, "다음 배송지 안내 시작", ctx);
    // 다른 곳 [TMAP 안내]: '○○ · 숲속마을 → 한빛마을 이동 (09:30 도착 예정)'.
    // 방금 출발로 알렸거나, [출발 · 다음 곳 안내](reason 'leave')라 이미 '출발 → 다음 곳' 알림이 갔으면 안 보낸다
    const justDeparted = ctx.fx.alerts.some((a) => a.at === t && a.text.startsWith(`${r.driver} 출발 · `));
    if (!justDeparted && reason !== "leave") {
      const prev = r.stops
        .slice(0, idx)
        .reverse()
        .find((x) => x.doneAt != null || x.failedAt != null);
      alertOffice(ctx, `${r.driver} · ${prev?.apt ?? r.depotName ?? "창고"} → ${s.apt} 이동${etaNote(r, s.seq, ctx)}`);
    }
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
    // 완료 문자는 보내지 않는다 (2026-12-11)
    doneAlert(r, s, ctx);
    return;
  }
  if (type === "fail") {
    if (s.failedAt != null || s.doneAt != null) return;
    s.failedAt = t;
    s.failReason = isCancelled(reason) ? reason! : reason?.trim() || "사유 없음";
    if (isCancelled(reason)) alertOffice(ctx, `${r.driver} · ${s.apt} 빠짐 (일정 변경, 사무실)`);
    else alertOffice(ctx, `${r.driver} · ${s.apt} 못 내림 (${s.failReason})`, "warn");
  }
}

/** 사진을 못 찍은 이유 (기사 화면 버튼). 이 밖의 글자는 받지 않는다 */
export const NO_PHOTO_REASONS = ["카메라가 안 켜져요", "사진 찍으면 안 되는 곳이에요", "휴대폰 문제", "기타"] as const;

/** 사진 없이 진행: 이유를 남기고 사무실에 주황 알림 ('○○ 기사님 · △△ 사진 없음 (카메라가 안 켜져요)') */
export function markNoPhoto(r: LinkRoute, seq: number, reason: string, ctx: Ctx): void {
  const s = r.stops.find((x) => x.seq === seq);
  if (!s) throw new Error("배송지 없음");
  if (!(NO_PHOTO_REASONS as readonly string[]).includes(reason)) throw new Error("이유를 골라 주세요");
  s.noPhotoReason = reason;
  alertOffice(ctx, `${r.driver} 기사님 · ${s.apt} 사진 없음 (${reason})`, "warn");
}

/** ' (08:45 도착 예정)' — 지금 계산한 도착 예정 */
function etaNote(r: LinkRoute, seq: number, ctx: Ctx): string {
  const eta = computeRoute(r, ctx.now, ctx.samples).stops.find((x) => x.seq === seq)?.eta;
  return eta != null ? ` (${hhmm(eta)} 도착 예정)` : "";
}

/**
 * [출발] 때 한 번: 출발 전에 기사님이 순서를 바꿨으면 사무실에 바뀐 순서 · 약속 놓칠 수 있는 곳을 알린다 (주황).
 * 출발 전 ▲▼ · 카드 누르기는 하나하나 알리지 않는다.
 */
function orderAlert(r: LinkRoute, ctx: Ctx): void {
  const now = r.stops.map((s) => s.seq);
  if (!r.plannedOrder?.length || now.join() === r.plannedOrder.join()) return;
  const late = computeRoute(r, ctx.now, ctx.samples)
    .stops.filter((s) => s.promiseLate)
    .map((s) => `${s.apt} (약속 ${s.window ? windowLabel(s.window) : "-"}) → 예상 ${s.eta != null ? hhmm(s.eta) : "-"}`);
  alertOffice(
    ctx,
    `${r.driver} 기사님 배차가 수정됐습니다 (출발 전 순서 바꿈: ${r.stops.map((s) => s.apt).join(" → ")})${late.length ? ` · 약속 놓칠 수 있음: ${late.join(", ")} · 기사님 판단으로 진행` : ""}`,
    "warn",
  );
}

/** 순서를 바꿀 수 있는 곳: 끝나지 않았고 아직 도착하지 않은 곳 (하차 중인 지금 곳은 빼고) */
export const movable = (s: Pick<LinkStop, "doneAt" | "failedAt" | "arrivedAt">) => s.doneAt == null && s.failedAt == null && s.arrivedAt == null;

/**
 * 순서 바꿈 (피드백 6-3): 기사님이 고른 곳을 바꿀 수 있는 곳 중 맨 앞(= 다음 곳)으로 옮긴다. 나머지 순서는 그대로 뒤로 민다.
 * 지금 곳에서 하차 중이면 그 곳은 그대로 두고 바로 다음으로. 앞 곳을 자동 완료하지 않는다.
 * 구간 운전 시간은 relegs 로 다시 어림하고, 고른 곳 구간은 [TMAP 안내] 때 TMAP 으로 다시 받는다 (legLiveAt 지움).
 */
function pickNext(r: LinkRoute, idx: number, ctx: Ctx): void {
  const s = r.stops[idx];
  if (!movable(s)) throw new Error(s.arrivedAt != null && s.doneAt == null && s.failedAt == null ? "지금 하차 중인 곳입니다" : "이미 끝난 곳입니다");
  const first = r.stops.findIndex(movable);
  if (first === idx) return;
  r.stops.splice(idx, 1);
  r.stops.splice(first, 0, s);
  s.legLiveAt = null;
  // 출발 전에는 알리지 않는다 ([출발] 때 바뀐 순서를 한 번에 · orderAlert). 배송 중에 바꾸면 바로
  if (r.departedAt != null) alertOffice(ctx, `${r.driver} 기사님 배차가 수정됐습니다 (순서 바꿈: 다음 곳 ${s.apt})`, "warn");
}

/**
 * 남은 곳 순서를 통째로. order = 바꿀 수 있는 곳의 새 순서(seq). (지금 기사 화면은 카드 누르기(pickNext)만 쓴다. ▲▼ · 순서 정하기는 2026-12-08 뺌)
 * 끝난 곳 · 하차 중인 곳은 앞에 그대로 둔다. 바꿀 수 있는 곳과 같은 묶음이 아니면 막는다.
 */
export function reorderRest(r: LinkRoute, order: number[], ctx: Ctx): void {
  const fixed = r.stops.filter((s) => !movable(s));
  const rest = r.stops.filter(movable);
  if (order.length !== rest.length || new Set(order).size !== order.length || !order.every((q) => rest.some((s) => s.seq === q)))
    throw new Error("화면이 오래됐습니다. 새로고침 후 다시 해 주세요");
  const next = order.map((q) => rest.find((s) => s.seq === q)!);
  if (next.every((s, i) => s === rest[i])) return;
  for (const s of next) s.legLiveAt = null;
  r.stops = [...fixed, ...next];
  ctx.fx.events.push({ at: ctx.now, seq: next[0]?.seq ?? null, type: "pick", actor: "driver" });
  if (r.departedAt != null) alertOffice(ctx, `${r.driver} 기사님 배차가 수정됐습니다 (순서 바꿈: ${next.map((s) => s.apt).join(" → ")})`, "warn");
}

/** 순서가 바뀌어 다시 재야 할 구간: 앞 곳이 바뀐 안 끝난 곳, 마지막 곳이 바뀌었으면 창고 복귀(to = null) */
export function changedLegs(r: LinkRoute, before: number[]): { from: number | null; to: number | null }[] {
  const prevOf = (order: number[], seq: number) => {
    const i = order.indexOf(seq);
    return i > 0 ? order[i - 1] : null;
  };
  const now = r.stops.map((s) => s.seq);
  const out: { from: number | null; to: number | null }[] = [];
  for (const s of r.stops) {
    if (s.doneAt != null || s.failedAt != null || s.arrivedAt != null) continue;
    const p = prevOf(now, s.seq);
    if (p !== prevOf(before, s.seq)) out.push({ from: p, to: s.seq });
  }
  if (now[now.length - 1] !== before[before.length - 1]) out.push({ from: now[now.length - 1] ?? null, to: null });
  return out;
}

export const legKey = (from: number | null, to: number | null) => `${from ?? "창고"}>${to ?? "창고"}`;

/**
 * 순서가 바뀐 뒤 구간 운전 시간 다시 넣기 (relegs). changedLegs 의 구간만.
 * before: 바꾸기 전 순서(seq). leg(fromSeq|null=창고, toSeq|null=창고) → 분·km·출처 (못 재면 null = 그대로)
 */
export function relegs(r: LinkRoute, before: number[], leg: (from: number | null, to: number | null) => { min: number; km: number; src?: string } | null): void {
  for (const g of changedLegs(r, before)) {
    const l = leg(g.from, g.to);
    if (!l) continue;
    if (g.to == null) {
      r.backDriveMin = l.min;
      continue;
    }
    const s = r.stops.find((x) => x.seq === g.to)!;
    s.driveMin = l.min;
    s.driveKm = l.km;
    s.driveSrc = l.src ?? "어림 (순서 바뀜)";
  }
}

/** 약속에 늦는 곳 (대기 중인 곳의 도착 예정이 약속 끝을 넘음) */
export const promiseLateSeqs = (r: LinkRoute, now: number, samples: Record<string, number[]>) =>
  computeRoute(r, now, samples).stops.filter((s) => s.promiseLate).map((s) => s.seq);

/** 약속에 늦는 곳마다 몇 분 늦는지 (seq → 분). 대기 중이고 약속 끝이 있는 곳만 */
export function promiseLateMins(r: LinkRoute, now: number, samples: Record<string, number[]>): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of computeRoute(r, now, samples).stops)
    if (s.promiseLate && s.eta != null && s.window?.to != null) out.set(s.seq, minuteOfDay(s.eta) - s.window.to);
  return out;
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
  } else {
    const before = s.driveMin;
    s.driveMin = leg.min;
    s.driveKm = leg.km;
    s.driveSrc = `TMAP 화물차 (출발 시점 교통 ${hhmm(ctx.now)})`;
    if (before !== leg.min) etaCheck(r, "교통", false, ctx);
  }
  // 다음 차례 문자: 방금 받은 TMAP 시각으로 (실패하면 배차 때 시간으로)
  sendNext(r, seq, ctx);
  // 뒤 곳들이 많이 늦어졌으면 지연 안내
  lateCheck(r, ctx);
}

/** 사무실 [전날 안내] */
export function sendDayBefore(r: LinkRoute, ctx: Ctx): void {
  for (const s of r.stops) if (s.doneAt == null && s.failedAt == null) sendMsg(r, s, "dayBefore", ctx);
}
