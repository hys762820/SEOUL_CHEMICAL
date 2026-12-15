// 기사 링크: 화면에 보낼 모양 (기사 화면 · 관리자 모드). 순수 함수라 화면에서도 import 해도 된다.
// 기사 화면에는 필요한 칸만 보낸다 (다른 기사·문자 기록·학습표·기사 휴대폰 없음).

import { CANCEL_MARK, computeRoute, dayStart, isCancelled, type LinkRoute, type MsgKind, type Place, type StopStatus, type Window } from "./driver-core";
import type { PlaceAlert } from "./place-check";
import { windowLabel } from "./time-window";

export const TOKEN_RE = /^[0-9a-f]{32}$/;

/** 기사 화면 주소 (사이트 주소 뒤) */
export const driverPath = (token: string) => `/quote/delivery/d/${token}`;

/**
 * 기사 링크 앞부분 (https://배포주소). NEXT_PUBLIC_DRIVER_LINK_BASE 가 있으면 그 주소를 쓴다.
 * 내 컴퓨터(localhost)에서 만들어도 휴대폰에서 열리는 배포 주소로 보내기 위함. 없으면 지금 화면의 주소.
 */
export function driverLinkBase(fallback: string): string {
  const v = process.env.NEXT_PUBLIC_DRIVER_LINK_BASE?.trim();
  return (v || fallback).replace(/\/$/, "");
}

/** 링크를 만들 때 화면이 보내는 노선 내용 (배차 결과에서) */
export type NewLinkInput = {
  deliveryDate: string;
  tripId: string;
  /** 보낼 기사 (기사 관리 id) */
  driverId: string;
  /** 출발 예정 (분, 08:00 = 480) */
  plannedStartMin: number;
  /** 마지막 곳 → 창고 운전 시간(분) */
  backDriveMin: number;
  /** 쉬는 자리: afterSeq 번 배송지 하차 뒤 len분 (배차 때 정함). 없으면 이 노선에선 안 쉼 */
  rest?: { afterSeq: number; len: number } | null;
  /** tmap: 배차 때 TMAP 화물차 경로, estimate: 직선 추정 */
  source: "tmap" | "car" | "estimate";
  /** 싣는 창고 · 이 운행 뒤 가는 곳 (출발지 여러 곳, depots.ts). 없으면 기본 창고. seqs: 여기서 싣는 배송지 번호(1부터) */
  depot?: LoadPlace | null;
  /** 출발 창고 다음에 들러 더 싣는 창고 (배차 계획 '다른 창고에서 싣는 곳') */
  pickups?: LoadPlace[];
  end?: { name: string; addr: string } | null;
  /** 관공서 운행: 창고에서 계근표 사진을 올려야 출발 (피드백 10번) */
  gov?: boolean;
  stops: {
    quoteNos: string[];
    apt: string;
    addr: string;
    items: string;
    /** 하차 장소 글자 (지상 1곳 / 지하 …) */
    unloadPlace: string;
    /** 하차 방식 (수작업 / 지게차) */
    unloadMethod: string;
    tonbag: boolean;
    window: Window | null;
    driveMin: number;
    driveKm: number | null;
    /** 배송지 담당자 · 휴대폰 · 사무실번호 (엑셀·이력관리, 담당자는 직접 적은 값 우선) */
    contactName?: string;
    contactMobile?: string;
    contactOffice?: string;
    /** 약속을 못 지키는 줄 알고 [이대로 확정]한 이유 (예: 아파트에 알림) */
    lateOk?: string;
  }[];
};

/** 싣는 창고. seqs: 이 창고에서 싣는 배송지 번호 (1부터, 사무실이 정한 순서. 옛 링크엔 없음). items: 여기서 실을 품목 글 (2026-12-09 전 링크엔 없음) */
export type LoadPlace = { name: string; addr: string; seqs?: number[]; items?: string[] };

/** 기사 화면 '오늘 일정': 하루 운행 하나 (시각은 ms) */
export type DayPlanTrip = {
  n: number;
  start: number;
  /** 싣는 창고 (들르는 순서). nums: 이 창고에서 싣는 배송지의 지금 순번 (1부터). items: 실을 품목 글 */
  loads: { name: string; nums: number[]; items: string[] }[];
  stops: { apt: string; eta: number | null; restAfter: { from: number; to: number } | null; done: boolean }[];
  back: number;
  done: boolean;
};

/** 운행 화면 값 → 오늘 일정 한 줄 묶음. 창고의 배송지 번호(seq)는 지금 순서의 순번으로 바꾼다 */
export function dayPlanTrip(n: number, view: DriverView, loads: LoadPlace[]): DayPlanTrip {
  const pos = new Map(view.stops.map((s, i) => [s.seq, i + 1]));
  return {
    n,
    start: view.departedAt ?? view.plannedStart,
    loads: loads.map((l) => ({ name: l.name, nums: (l.seqs ?? []).map((q) => pos.get(q)).filter((x): x is number => x != null).sort((a, b) => a - b), items: l.items ?? [] })),
    stops: view.stops.map((s) => ({ apt: s.apt, eta: s.doneAt ?? s.arrivedAt ?? s.eta, restAfter: s.restAfter, done: s.status !== "pending" && s.status !== "arrived" })),
    back: view.returnAt,
    done: view.allDone,
  };
}

/** 노선 내용 칸(route jsonb)에 넣는 배송지 */
export type SnapStop = {
  seq: number;
  quoteNos: string[];
  aptKey: string;
  apt: string;
  addr: string;
  items: string;
  place: Place;
  tonbag: boolean;
  method: string;
  window: Window | null;
  tel: string | null;
  /** 문자 받는 휴대폰 · 배송지 담당자 (예전 링크에는 없음) */
  mobile?: string | null;
  contact?: string | null;
  /** 약속을 못 지키는 줄 알고 보낸 이유 (예전 링크에는 없음) */
  lateOk?: string | null;
};
export type RouteSnapshot = {
  v: 1;
  backDriveMin: number;
  /** 쉬는 자리 (이 배송지 하차 뒤 len분). 옛 링크엔 없음 */
  rest?: { afterSeq: number; len: number } | null;
  stops: SnapStop[];
  /** 관공서 운행 (계근표 사진을 올려야 출발). 옛 링크엔 없음 */
  gov?: boolean;
  /** 싣는 창고 (출발지). 옛 링크엔 없음 = 기본 창고 */
  depot?: LoadPlace | null;
  /** 출발 창고 다음에 들러 더 싣는 창고. 옛 링크엔 없음 */
  pickups?: LoadPlace[];
  /** 이 운행 뒤 가는 곳 (다음 운행 출발지 또는 복귀 장소). 옛 링크엔 없음 = 기본 창고 */
  end?: { name: string; addr: string } | null;
};

/**
 * 관리자 모드 [빼기]: 보낸 운행에서 그 곳(seq)을 처음부터 없던 것처럼 뺀다.
 * 쉬는 자리가 그 곳 뒤였으면 앞 곳 뒤로 옮기고(앞이 없으면 없앰), 창고에서 싣는 번호에서도 뺀다.
 * 들를 곳이 없어진 추가 창고는 뺀다. 남은 곳의 seq 는 그대로 둔다 (진행 기록이 seq 로 묶여 있다).
 */
export function dropStopFromSnapshot(route: RouteSnapshot, seq: number): RouteSnapshot {
  const idx = route.stops.findIndex((s) => s.seq === seq);
  if (idx < 0) return route;
  const stops = route.stops.filter((s) => s.seq !== seq);
  const prev = idx > 0 ? route.stops[idx - 1].seq : null;
  const rest = route.rest && route.rest.afterSeq === seq ? (prev != null ? { ...route.rest, afterSeq: prev } : null) : route.rest;
  const dropSeq = (p: LoadPlace): LoadPlace => (p.seqs ? { ...p, seqs: p.seqs.filter((x) => x !== seq) } : p);
  const pickups = route.pickups?.map(dropSeq).filter((p) => !p.seqs || p.seqs.length > 0);
  return {
    ...route,
    stops,
    ...(route.rest !== undefined ? { rest } : {}),
    ...(route.depot ? { depot: dropSeq(route.depot) } : {}),
    ...(route.pickups ? { pickups } : {}),
  };
}

/** 같은 노선인지 볼 때 쓰는 열쇠 (견적번호 순서) */
export const stopKeyOf = (stops: { quoteNos: string[] }[]) => stops.map((s) => s.quoteNos.join("+")).join("/");

/** 보낸 링크의 열쇠: 사무실이 [빼기]로 뺀 곳(seq)은 뺀다. 확정 노선 열쇠(뺀 곳 제외)와 맞춰 보기 위해 */
export const liveStopKeyOf = (stops: { seq: number; quoteNos: string[] }[], cancelled: ReadonlySet<number> | undefined) =>
  stopKeyOf(cancelled?.size ? stops.filter((s) => !cancelled.has(s.seq)) : stops);

/**
 * 다시 보낼 때 무엇이 바뀌었나 (기사님 문자에 적는다). 예: "A-1 빠짐 · A-2 추가 · 순서 바뀜"
 * 배송지는 견적번호(없으면 아파트 이름)로 같은 곳인지 본다.
 */
export function routeChanges(before: { apt: string; quoteNos: string[] }[], after: { apt: string; quoteNos: string[] }[]): string {
  const key = (s: { apt: string; quoteNos: string[] }) => (s.quoteNos.length ? s.quoteNos.join("+") : `apt:${s.apt}`);
  const was = new Set(before.map(key));
  const now = new Set(after.map(key));
  const removed = before.filter((s) => !now.has(key(s))).map((s) => `${s.apt} 빠짐`);
  const added = after.filter((s) => !was.has(key(s))).map((s) => `${s.apt} 추가`);
  const keptBefore = before.map(key).filter((k) => now.has(k));
  const keptAfter = after.map(key).filter((k) => was.has(k));
  const reordered = keptBefore.join("/") !== keptAfter.join("/") ? ["순서 바뀜"] : [];
  const parts = [...removed, ...added, ...reordered];
  return parts.length ? parts.join(" · ") : "시간·내용 바뀜";
}

export type DriverStopView = {
  /** 찍어 올린 사진 수 */
  photos: number;
  /** 사진을 못 찍은 이유 (버튼으로 고름) */
  noPhotoReason: string | null;
  seq: number;
  apt: string;
  addr: string;
  items: string;
  place: Place;
  tonbag: boolean;
  method: string;
  promise: string | null;
  tel: string | null;
  /** 배송지 담당자 */
  contact: string | null;
  status: StopStatus;
  eta: number | null;
  current: boolean;
  arrivedAt: number | null;
  doneAt: number | null;
  doneAuto: boolean;
  failReason: string | null;
  /** 이 곳 하차 뒤 휴식 예정 (ms) */
  restAfter: { from: number; to: number } | null;
  /** 지금 순서대로 가면 약속(끝)보다 늦게 도착 (기사 화면 '⚠ 늦을 수 있음') */
  promiseLate?: boolean;
};

export type DriverView = {
  driver: string;
  ton: number;
  deliveryDate: string;
  plannedStart: number;
  departedAt: number | null;
  returnAt: number;
  allDone: boolean;
  /** 버튼을 누르려면 기사 휴대폰 뒷자리 4자리 확인이 필요한지 */
  pinRequired: boolean;
  stops: DriverStopView[];
  /** 사무실이 정한 원래 순서 (seq) */
  plannedOrder: number[];
  /** 싣는 창고 이름 (기사 화면 맨 위 'A창고에서 싣기'). 없으면 기본 창고 */
  depotName: string | null;
  /** 관공서 운행: 계근표 사진을 올려야 출발 */
  gov: boolean;
  /** 올린 계근표 사진 수 */
  weighPhotos: number;
  /** 회사 사무실 번호 (걸 수 있는 번호만). 현장 연락처가 없을 때 [사무실에 묻기] */
  officeTel: string | null;
};

const promiseOf = (w: Window | null) => (w && (w.from != null || w.to != null) ? windowLabel(w) : null);

export function driverView(
  r: LinkRoute,
  meta: { deliveryDate: string; pinRequired: boolean; depotName?: string | null; officeTel?: string | null },
  now: number,
  samples: Record<string, number[]>,
): DriverView {
  const c = computeRoute(r, now, samples);
  return {
    driver: r.driver,
    ton: r.ton,
    deliveryDate: meta.deliveryDate,
    depotName: r.depotName ?? meta.depotName ?? null,
    plannedStart: r.plannedStart,
    departedAt: r.departedAt,
    returnAt: c.returnAt,
    allDone: c.allDone,
    pinRequired: meta.pinRequired,
    plannedOrder: r.plannedOrder ?? r.stops.map((s) => s.seq),
    gov: !!r.gov,
    weighPhotos: r.weighPhotos ?? 0,
    officeTel: meta.officeTel ?? null,
    stops: c.stops.map((s) => ({
      seq: s.seq,
      apt: s.apt,
      addr: s.addr,
      items: s.items,
      place: s.place,
      tonbag: s.tonbag,
      method: s.method,
      promise: promiseOf(s.window),
      tel: s.tel,
      contact: s.contact,
      status: s.status,
      eta: s.eta,
      current: s.current,
      arrivedAt: s.arrivedAt,
      doneAt: s.doneAt,
      doneAuto: s.doneAuto,
      failReason: s.failReason,
      restAfter: s.restAfter,
      promiseLate: s.promiseLate,
      photos: s.photos ?? 0,
      noPhotoReason: s.noPhotoReason ?? null,
    })),
  };
}

export type OfficeStopView = DriverStopView & {
  quoteNo: string | null;
  driveMin: number;
  driveKm: number | null;
  driveSrc: string;
  unload: number;
  unloadSrc: string;
  late: string | null;
  lateMin: number | null;
  promiseLate: boolean;
  /** 약속을 못 지키는 줄 알고 보낸 이유. 있으면 '넘김'을 빨갛게 하지 않는다 */
  lateOk: string | null;
  /** 약속 끝 시각 (ms). 없으면 null */
  promiseTo: number | null;
  sent: MsgKind[];
  failedAt: number | null;
};

export type OfficeLinkView = {
  token: string;
  tripId: string;
  truckId: string | null;
  driver: string;
  ton: number;
  plannedStart: number;
  departedAt: number | null;
  returnAt: number;
  /** 마지막 곳 하차 끝 (마지막 운행이면 퇴근 시각) */
  endAt: number;
  allDone: boolean;
  expiresAt: number;
  stopKey: string;
  /** 고른 기사의 휴대폰이 기사 관리에 있는지 (없으면 버튼 확인 없이 열림) */
  hasPhone: boolean;
  /** 기사 휴대폰 (사무실에서 전화로 확인할 때. 로그인한 담당자만 봄) */
  driverPhone: string | null;
  /** 싣는 창고 (들르는 순서). nums: 여기서 싣는 배송지의 지금 순번 (1부터) */
  loads: { name: string; nums: number[] }[];
  stops: OfficeStopView[];
};

export function officeView(
  r: LinkRoute,
  meta: { token: string; tripId: string; truckId: string | null; expiresAt: number; stopKey: string; hasPhone: boolean; deliveryDate: string; driverPhone?: string | null },
  now: number,
  samples: Record<string, number[]>,
): OfficeLinkView {
  const c = computeRoute(r, now, samples);
  const d = driverView(r, { deliveryDate: meta.deliveryDate, pinRequired: meta.hasPhone }, now, samples);
  return {
    token: meta.token,
    tripId: meta.tripId,
    truckId: meta.truckId,
    driver: r.driver,
    ton: r.ton,
    plannedStart: r.plannedStart,
    departedAt: r.departedAt,
    returnAt: c.returnAt,
    endAt: c.endAt,
    allDone: c.allDone,
    expiresAt: meta.expiresAt,
    stopKey: meta.stopKey,
    hasPhone: meta.hasPhone,
    driverPhone: meta.driverPhone ?? null,
    loads: (r.loads ?? []).map((l) => ({
      name: l.name,
      nums: (l.seqs ?? [])
        .map((q) => d.stops.findIndex((x) => x.seq === q) + 1)
        .filter((n) => n > 0)
        .sort((a, b) => a - b),
    })),
    stops: c.stops.map((s, i) => ({
      ...d.stops[i],
      // 사무실 사진 칸: 관공서 계근표 사진(seq 0)은 첫 배송지(seq 1) 사진에 같이 센다
      photos: d.stops[i].photos + (s.seq === 1 ? (r.weighPhotos ?? 0) : 0),
      quoteNo: s.quoteNo,
      driveMin: s.driveMin,
      driveKm: s.driveKm,
      driveSrc: s.driveSrc,
      unload: s.unload,
      unloadSrc: s.unloadSrc,
      late: s.late,
      lateMin: s.lateMin,
      promiseLate: s.promiseLate,
      lateOk: s.lateOk ?? null,
      promiseTo: s.window?.to != null ? dayStart(r.plannedStart) + s.window.to * 60000 : null,
      sent: (Object.keys(s.sent) as MsgKind[]).filter((k) => s.sent[k]),
      failedAt: s.failedAt,
    })),
  };
}

export type OfficeAlert = { id: number; at: number; token: string; text: string; level: "info" | "warn" };
export type OfficeMessage = { id: number; at: number; token: string; seq: number | null; kind: MsgKind | "link"; toLabel: string; text: string; channel: "mock" | "sms" | "talk"; ok: boolean; result: string | null };
/** phone 은 가린 번호 (010-****-1234) */
export type OfficeDriver = { id: string; name: string; capacityKg: number; phone: string | null };
export type OfficeState = {
  now: number;
  links: OfficeLinkView[];
  alerts: OfficeAlert[];
  /** 도착 위치가 주소와 먼 곳 ([확인] 전). 화면 가운데 빨간 알림 */
  placeAlerts: PlaceAlert[];
  messages: OfficeMessage[];
  drivers: OfficeDriver[];
  tmapKey: boolean;
  realSend: boolean;
  /** 문자 머리 회사 이름 */
  company: string;
  /** 오늘 (서울) */
  today: string;
};

export const MSG_KIND_LABEL: Record<MsgKind | "link", string> = { link: "기사 링크", dayBefore: "전날", depart: "출발", soon: "다음 차례", done: "완료", late: "지연" };

/** 카톡용 링크 문구. 배송일이 오늘이면 "오늘", 내일이면 "내일", 그 밖에는 "12/5(금)" */
export function linkMessage(opts: { company: string; driver: string; url: string; deliveryDate: string; today: string }): string {
  const next = new Date(`${opts.today}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  const wd = "일월화수목금토"[new Date(`${opts.deliveryDate}T00:00:00Z`).getUTCDay()];
  const day =
    opts.deliveryDate === opts.today
      ? "오늘"
      : opts.deliveryDate === tomorrow
        ? "내일"
        : `${Number(opts.deliveryDate.slice(5, 7))}/${Number(opts.deliveryDate.slice(8, 10))}(${wd})`;
  // 기사 관리의 이름에 붙인 메모(예: "(평택 방면)")는 문자에 넣지 않는다
  const name = opts.driver.replace(/\s*\(.*?\)\s*/g, " ").trim() || opts.driver;
  return `[${opts.company}] ${name} 기사님 ${day} 배송 일정입니다.
${opts.url}
(${day} 밤 만료)`;
}

/** 휴대폰 가리기: 010-****-1234 */
export function maskPhone(phone: string | null | undefined): string {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length < 8) return d ? "****" : "";
  return `${d.slice(0, 3)}-****-${d.slice(-4)}`;
}

/** 휴대폰 뒷자리 4자리 */
export const last4 = (phone: string | null | undefined) => {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 4 ? d.slice(-4) : null;
};

// ── 배송 완료 기록 (관리자 모드 [배송 완료], 표 quote_delivery_history) ──

/** 기록에 남기는 곳 하나. 주소·전화는 넣지 않는다 */
export type HistoryStop = {
  seq: number;
  apt: string;
  quoteNo: string | null;
  promise: string | null;
  arrivedAt: number | null;
  doneAt: number | null;
  failedAt: number | null;
  /** 완료 / 자동 완료 / 못 내림 / 빠짐 */
  result: "done" | "auto" | "failed" | "skipped";
  /** 못 내린 이유 · [이대로 확정] 이유 */
  note: string | null;
  /** 품목 · 수량 (예: '염화칼슘 25kg×60포'). 2026-12-08 전 기록엔 없음 */
  items?: string;
  /** 이곳 운반비 몫 (원). 읽을 때 계산 (freight.ts). 그날 운반비를 안 넣었으면 없음 */
  freight?: number;
};
export type HistoryRoute = {
  token: string;
  date: string;
  tripId: string;
  driver: string;
  /** 기사 관리의 기사 id (배차 현황 차량번호). 샘플·예전 기록엔 없을 수 있음 */
  truckId?: string | null;
  plannedStart: number | null;
  departedAt: number | null;
  finishedAt: number;
  stops: HistoryStop[];
  /** 배송지 번호 → 사진 수 (읽을 때 채움) */
  photos?: Record<number, number>;
  /** 이 운행 짐을 실은 창고 이름 (없으면 기본 창고) */
  depotName?: string | null;
  /** 그날 이 기사님 운반비 총액 (원, 운행 합). 안 넣었으면 없음 */
  freightTotal?: number;
};

/** 모든 곳이 완료·못 내림·빠짐이면 기록할 곳 목록과 끝난 시각, 아니면 null. 주소·전화는 넣지 않는다 */
export function finishedRoute(route: LinkRoute): { finishedAt: number; stops: HistoryStop[] } | null {
  if (!route.stops.length || route.stops.some((s) => s.doneAt == null && s.failedAt == null)) return null;
  return {
    finishedAt: Math.max(...route.stops.map((s) => s.doneAt ?? s.failedAt ?? 0)),
    stops: route.stops.map((s) => {
      const cancelled = isCancelled(s.failReason);
      return {
        seq: s.seq,
        apt: s.apt,
        quoteNo: s.quoteNo,
        items: s.items,
        promise: promiseOf(s.window),
        arrivedAt: s.arrivedAt,
        doneAt: s.doneAt,
        failedAt: s.failedAt,
        result: s.failedAt != null ? (cancelled ? "skipped" : "failed") : s.doneAuto ? "auto" : "done",
        note: s.failedAt != null ? (cancelled ? s.failReason!.slice(CANCEL_MARK.length) : s.failReason) : s.lateOk ? `약속 넘김 · ${s.lateOk}` : null,
      };
    }),
  };
}
