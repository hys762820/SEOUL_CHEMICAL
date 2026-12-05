// 기사 링크: 화면에 보낼 모양 (기사 화면 · 관리자 모드). 순수 함수라 화면에서도 import 해도 된다.
// 기사 화면에는 필요한 칸만 보낸다 (다른 기사·문자 기록·학습표·기사 휴대폰 없음).

import { computeRoute, type LinkRoute, type MsgKind, type Place, type StopStatus, type Window } from "./driver-core";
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
  /** tmap: 배차 때 TMAP 화물차 경로, estimate: 직선 추정 */
  source: "tmap" | "estimate";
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
  }[];
};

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
};
export type RouteSnapshot = { v: 1; backDriveMin: number; stops: SnapStop[] };

/** 같은 노선인지 볼 때 쓰는 열쇠 (견적번호 순서) */
export const stopKeyOf = (stops: { quoteNos: string[] }[]) => stops.map((s) => s.quoteNos.join("+")).join("/");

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
};

const promiseOf = (w: Window | null) => (w && (w.from != null || w.to != null) ? windowLabel(w) : null);

export function driverView(
  r: LinkRoute,
  meta: { deliveryDate: string; pinRequired: boolean },
  now: number,
  samples: Record<string, number[]>,
): DriverView {
  const c = computeRoute(r, now, samples);
  return {
    driver: r.driver,
    ton: r.ton,
    deliveryDate: meta.deliveryDate,
    plannedStart: r.plannedStart,
    departedAt: r.departedAt,
    returnAt: c.returnAt,
    allDone: c.allDone,
    pinRequired: meta.pinRequired,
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
  allDone: boolean;
  expiresAt: number;
  stopKey: string;
  /** 고른 기사의 휴대폰이 기사 관리에 있는지 (없으면 버튼 확인 없이 열림) */
  hasPhone: boolean;
  stops: OfficeStopView[];
};

export function officeView(
  r: LinkRoute,
  meta: { token: string; tripId: string; truckId: string | null; expiresAt: number; stopKey: string; hasPhone: boolean; deliveryDate: string },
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
    allDone: c.allDone,
    expiresAt: meta.expiresAt,
    stopKey: meta.stopKey,
    hasPhone: meta.hasPhone,
    stops: c.stops.map((s, i) => ({
      ...d.stops[i],
      quoteNo: s.quoteNo,
      driveMin: s.driveMin,
      driveKm: s.driveKm,
      driveSrc: s.driveSrc,
      unload: s.unload,
      unloadSrc: s.unloadSrc,
      late: s.late,
      lateMin: s.lateMin,
      promiseLate: s.promiseLate,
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
  messages: OfficeMessage[];
  drivers: OfficeDriver[];
  tmapKey: boolean;
  realSend: boolean;
  /** 문자 머리 회사 이름 */
  company: string;
  /** 오늘 (서울) */
  today: string;
};

export const MSG_KIND_LABEL: Record<MsgKind | "link", string> = { link: "기사 링크", dayBefore: "전날", depart: "출발", soon: "30분 전", done: "완료" };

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
  return `[${opts.company}] ${name} 기사님 ${day} 배송 노선입니다.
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
