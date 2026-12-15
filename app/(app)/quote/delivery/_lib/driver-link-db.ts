// 서버에서만 쓴다. 기사 링크 표(supabase/migrations/*_quote_delivery_driver_links.sql)를 secret 키로 읽고 쓴다.
// 계산 규칙은 driver-core.ts. 여기서는 불러오기 → 규칙 적용 → 저장 · 문자 기록만 한다.
// 기사 위치(좌표)는 받지도 저장하지도 않는다.

import { createHash, randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSender, realSendEnabled } from "@/lib/adapters/sender";
import { getSmsProvider } from "../_adapters/sms";
import { callableNumber } from "./phone";
import { optoutFor, optoutUrl } from "./optout-db";
import { getTmapKey } from "../_adapters/route";
import { tmapTruckLeg, truckSpecOf } from "../_adapters/route/tmap";
import { coordOf } from "./driver-geo";
import { estimateLeg } from "./dispatch";
import { deleteOldPhotos, deletePhotosOf, deletePhotosOfStop, photoCounts } from "./photo-db";
import { freightOfHistory } from "./freight-db";
import { openPlaceAlerts } from "./place-check-db";
import { shareKey } from "./freight";
import { truckSizeOf } from "./drivers";
import { DEPOT } from "./regions";
import type { LockedTrip } from "./locks";
import { matchLocks, type LinkLite } from "./send-progress";
import {
  applyLeg,
  claimLeg,
  sendNext,
  hasEffects,
  kstDate,
  newEffects,
  nextPendingSeq,
  placeOf,
  tick,
  type Ctx,
  type Effects,
  type LinkRoute,
  type LinkStop,
  type MsgKind,
  LATE_MSG_DEFAULT_MIN,
  LATE_MSG_MAX_MIN,
  LATE_MSG_MIN_MIN,
  CANCEL_MARK,
  isCancelled,
} from "./driver-core";
import { driverView, dropStopFromSnapshot, finishedRoute, last4, maskPhone, routeChanges, liveStopKeyOf, type HistoryRoute, type HistoryStop, type LoadPlace, type NewLinkInput, type OfficeAlert, type OfficeLinkView, type OfficeMessage, type OfficeState, type RouteSnapshot, officeView } from "./driver-view";

type Db = ReturnType<typeof createSupabaseAdminClient>;

export type LinkRow = {
  token: string;
  delivery_date: string;
  trip_id: string;
  truck_id: string | null;
  driver_name: string;
  capacity_kg: number;
  planned_start: string;
  route: RouteSnapshot;
  expires_at: string;
  departed_at: string | null;
  version: number;
  /** 기사님이 바꾼 순서 (seq 목록). 없으면 route 순서 */
  stop_order?: number[] | null;
  /** 순서가 바뀌어 마지막 곳이 달라졌을 때 창고 복귀 운전(분) */
  back_drive_min?: number | null;
};
const LINK_COLUMNS = "token, delivery_date, trip_id, truck_id, driver_name, capacity_kg, planned_start, route, expires_at, departed_at, version, stop_order, back_drive_min";

type StatusRow = {
  token: string;
  seq: number;
  quote_no: string | null;
  arrived_at: string | null;
  done_at: string | null;
  done_auto: boolean;
  failed_at: string | null;
  fail_reason: string | null;
  drive_min: number;
  drive_km: number | string | null;
  drive_src: string | null;
  leg_live_at: string | null;
  last_eta: string | null;
  late_alerted: boolean;
  unload_expected: number | null;
  /** 보낸 문자 종류 → 보낸 때. told = 고객에게 마지막으로 알려 준 도착 예정 (지연 안내 기준, 표를 안 바꾸려고 여기 같이 둠) */
  sent: (Partial<Record<MsgKind, number>> & { told?: number }) | null;
  no_photo_reason?: string | null;
};

export type Loaded = { link: LinkRow; route: LinkRoute; samples: Record<string, number[]>; lateMsgMin: number };

const ms = (v: string | null) => (v ? Date.parse(v) : null);
const iso = (v: number | null) => (v == null ? null : new Date(v).toISOString());

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} 실패: ${res.error.message}`);
  return res.data as T;
}

/** 문자 머리 회사 이름·대표번호 (환경 변수, 없으면 기본값) */
export const company = () => ({
  name: process.env.COMPANY_NAME?.trim() || "서울케미칼",
  // 없으면 빈 글자: 고객 문자에서 '문의 ...'를 뺀다
  tel: process.env.COMPANY_TEL?.trim() || "",
});

const makeCtx = (now: number, samples: Record<string, number[]>, lateMsgMin?: number): Ctx => ({
  now,
  samples,
  lateMsgMin,
  companyName: company().name,
  companyTel: company().tel,
  fx: newEffects(),
});

/** 저장된 sent 에서 told 를 뺀 문자 종류만 */
const sentOf = (v: StatusRow["sent"] | undefined): Partial<Record<MsgKind, number>> => {
  const { told: _told, ...rest } = v ?? {};
  void _told;
  return rest;
};

function toRoute(link: LinkRow, rows: StatusRow[], photos?: Map<string, number>): LinkRoute {
  const bySeq = new Map(rows.map((r) => [r.seq, r]));
  const stops: LinkStop[] = link.route.stops.map((s) => {
    const r = bySeq.get(s.seq);
    return {
      seq: s.seq,
      quoteNo: s.quoteNos[0] ?? null,
      aptKey: s.aptKey,
      apt: s.apt,
      addr: s.addr,
      items: s.items,
      place: s.place,
      tonbag: s.tonbag,
      method: s.method,
      window: s.window,
      tel: s.tel,
      mobile: s.mobile ?? null,
      contact: s.contact ?? null,
      lateOk: s.lateOk ?? null,
      driveMin: r?.drive_min ?? 0,
      driveKm: r?.drive_km == null ? null : Number(r.drive_km),
      driveSrc: r?.drive_src ?? "",
      arrivedAt: ms(r?.arrived_at ?? null),
      doneAt: ms(r?.done_at ?? null),
      doneAuto: r?.done_auto ?? false,
      failedAt: ms(r?.failed_at ?? null),
      failReason: r?.fail_reason ?? null,
      legLiveAt: ms(r?.leg_live_at ?? null),
      lastEta: ms(r?.last_eta ?? null),
      lateAlerted: r?.late_alerted ?? false,
      unloadExpected: r?.unload_expected ?? null,
      sent: sentOf(r?.sent),
      told: r?.sent?.told ?? null,
      noPhotoReason: r?.no_photo_reason ?? null,
      photos: photos?.get(`${link.token}|${s.seq}`) ?? 0,
    };
  });
  // 기사님이 바꾼 순서 (빠진 seq 는 원래 자리 순서대로 뒤에)
  const order = link.stop_order ?? [];
  const pos = (seq: number) => {
    const i = order.indexOf(seq);
    return i < 0 ? order.length + seq : i;
  };
  if (order.length) stops.sort((a, b) => pos(a.seq) - pos(b.seq));
  return {
    driver: link.driver_name,
    ton: Number((link.capacity_kg / 1000).toFixed(1)),
    plannedStart: Date.parse(link.planned_start),
    departedAt: ms(link.departed_at),
    backDriveMin: link.back_drive_min ?? link.route.backDriveMin,
    rest: link.route.rest ?? null,
    stops,
    plannedOrder: link.route.stops.map((s) => s.seq),
    depotName: link.route.depot ? [link.route.depot.name, ...(link.route.pickups ?? []).map((p) => p.name)].join(" → ") : null,
    loads: link.route.depot ? [link.route.depot, ...(link.route.pickups ?? [])].map((p) => ({ name: p.name, seqs: p.seqs })) : [],
    gov: !!link.route.gov,
    // 계근표 사진은 배송지가 아니라 운행에 붙는다 (seq 0)
    weighPhotos: photos?.get(`${link.token}|0`) ?? 0,
  };
}

const statusRow = (token: string, s: LinkStop): StatusRow => ({
  token,
  seq: s.seq,
  quote_no: s.quoteNo,
  arrived_at: iso(s.arrivedAt),
  done_at: iso(s.doneAt),
  done_auto: s.doneAuto,
  failed_at: iso(s.failedAt),
  fail_reason: s.failReason,
  drive_min: s.driveMin,
  drive_km: s.driveKm,
  drive_src: s.driveSrc,
  leg_live_at: iso(s.legLiveAt),
  last_eta: iso(s.lastEta),
  late_alerted: s.lateAlerted,
  unload_expected: s.unloadExpected,
  sent: s.told != null ? { ...s.sent, told: s.told } : s.sent,
  no_photo_reason: s.noPhotoReason ?? null,
});

/** 저장할 상태가 바뀌었는지 비교하는 글자 */
const stateKey = (r: LinkRoute) => JSON.stringify([r.departedAt, r.backDriveMin, r.stops.map((s) => statusRow("", s))]);
/** 원래(route) 순서와 다르면 지금 순서, 같으면 null */
const orderOf = (link: LinkRow, r: LinkRoute) => {
  const now = r.stops.map((s) => s.seq);
  return now.join() === link.route.stops.map((s) => s.seq).join() ? null : now;
};

async function loadSamples(db: Db, keys: { aptKey: string; place: string }[]): Promise<Record<string, number[]>> {
  const aptKeys = [...new Set(keys.map((k) => k.aptKey))];
  if (!aptKeys.length) return {};
  const rows = must<{ apt_key: string; place: string; minutes: number }[]>(
    await db.from("quote_delivery_unload_samples").select("apt_key, place, minutes").in("apt_key", aptKeys).order("at", { ascending: false }).limit(1000),
    "하차 기록 읽기",
  );
  const out: Record<string, number[]> = {};
  for (const r of rows) {
    const k = `${r.apt_key}|${r.place}`;
    const list = (out[k] ??= []);
    if (list.length < 10) list.push(r.minutes);
  }
  for (const k of Object.keys(out)) out[k].reverse();
  return out;
}

async function loadMany(db: Db, links: LinkRow[]): Promise<Loaded[]> {
  if (!links.length) return [];
  const rows = must<StatusRow[]>(await db.from("quote_delivery_stop_status").select("*").in("token", links.map((l) => l.token)), "진행 읽기");
  const samples = await loadSamples(db, links.flatMap((l) => l.route.stops));
  const photos = await photoCounts(links.map((l) => l.token)).catch(() => new Map<string, number>());
  const lateMsgMin = await readLateMsgMin(db).catch(() => LATE_MSG_DEFAULT_MIN);
  return links.map((link) => ({ link, route: toRoute(link, rows.filter((r) => r.token === link.token), photos), samples: structuredClone(samples), lateMsgMin }));
}

export async function loadLink(token: string): Promise<Loaded | null> {
  const db = createSupabaseAdminClient();
  const links = must<LinkRow[]>(await db.from("quote_delivery_driver_links").select(LINK_COLUMNS).eq("token", token), "링크 읽기");
  return (await loadMany(db, links))[0] ?? null;
}

// ── 문자 ──

/**
 * 문자 한 건 보내기. REAL_SEND_ENABLED 가 true 가 아니면 보내지 않고 모의 발송으로 기록만 한다.
 * true 이고 솔라피 키가 있으면 문자(솔라피, 2026-12-11), 없으면 공용 발송(알림톡 자리, 아직 미연동).
 */
async function deliver(to: string | null, subject: string, text: string): Promise<{ channel: "mock" | "sms" | "talk"; ok: boolean; result: string }> {
  if (!realSendEnabled()) return { channel: "mock", ok: true, result: to ? "모의 발송" : "받는 번호 없음 · 모의 발송" };
  if (!to) return { channel: "mock", ok: false, result: "받는 번호 없음" };
  const sms = getSmsProvider();
  if (sms) {
    try {
      const r = await sms.send(to.replace(/\D/g, ""), text, subject);
      return { channel: "sms", ok: r.ok, result: r.ok ? "보냄" : r.detail };
    } catch (e) {
      return { channel: "sms", ok: false, result: e instanceof Error ? e.message : String(e) };
    }
  }
  try {
    const r = await getSender().send({ channel: "talk", to: [to], subject, body: text });
    return { channel: "talk", ok: r.ok > 0 && r.fail === 0, result: r.fail ? "발송 실패" : "보냄" };
  } catch (e) {
    return { channel: "talk", ok: false, result: e instanceof Error ? e.message : String(e) };
  }
}

async function insertMessage(db: Db, m: { at: number; token: string; seq: number | null; kind: MsgKind | "link"; toLabel: string; text: string; sent: Awaited<ReturnType<typeof deliver>> }) {
  must(
    await db.from("quote_delivery_messages").insert({
      at: iso(m.at),
      token: m.token,
      seq: m.seq,
      kind: m.kind,
      to_label: m.toLabel,
      text: m.text,
      channel: m.sent.channel,
      ok: m.sent.ok,
      result: m.sent.result,
    }),
    "문자 기록",
  );
}

// ── 배송 완료 기록 (관리자 모드 [배송 완료]) ──

type HistoryRow = {
  token: string;
  delivery_date: string;
  trip_id: string;
  truck_id: string | null;
  driver_name: string;
  planned_start: string | null;
  departed_at: string | null;
  finished_at: string;
  stops: HistoryStop[];
  /** 이 운행 짐을 실은 창고 (출발지 여러 곳). 예전 기록 · 기본 창고면 null 일 수 있음 */
  depot_name?: string | null;
};

/** 모든 곳이 완료·못 내림·빠짐이면 기록 한 줄, 아니면 null */
function historyRowOf(link: LinkRow, route: LinkRoute): HistoryRow | null {
  const h = finishedRoute(route);
  if (!h) return null;
  return {
    token: link.token,
    delivery_date: link.delivery_date,
    trip_id: link.trip_id,
    truck_id: link.truck_id,
    driver_name: route.driver,
    planned_start: iso(route.plannedStart),
    departed_at: iso(route.departedAt),
    finished_at: iso(h.finishedAt)!,
    stops: h.stops,
    depot_name: link.route.depot?.name ?? null,
  };
}

/** 다 끝난 노선을 기록에 남긴다 (같은 링크는 덮어씀) */
async function saveHistory(db: Db, rows: HistoryRow[]): Promise<void> {
  if (rows.length) must(await db.from("quote_delivery_history").upsert(rows), "배송 완료 기록");
}

export const HISTORY_KEEP_OPTIONS = [3, 6, 12, 36] as const;
const DEFAULT_KEEP = 12;

async function keepMonths(db: Db): Promise<number> {
  const rows = must<{ value: string }[]>(await db.from("quote_delivery_settings").select("value").eq("key", "history_keep_months"), "설정 읽기");
  const n = Number(rows[0]?.value);
  return (HISTORY_KEEP_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT_KEEP;
}

/** 서울 날짜에서 n개월 전 (YYYY-MM-DD) */
function monthsBefore(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 10);
}

/** [배송 완료]: 보관 기한이 지난 기록을 지우고, 남은 기록과 기한을 돌려준다 */
export async function historyState(sample = false): Promise<{ keepMonths: number; routes: HistoryRoute[] }> {
  const db = createSupabaseAdminClient();
  const keep = await keepMonths(db);
  must(await db.from("quote_delivery_history").delete().lt("delivery_date", monthsBefore(kstDate(Date.now()), keep)), "지난 기록 지우기");
  // 사진도 같은 기한으로 지운다
  await deleteOldPhotos(monthsBefore(kstDate(Date.now()), keep)).catch(() => {});
  // [임시] 🎲 샘플 기사 기록은 [샘플 배차 이력]에서만 (sample = true)
  const rows = must<(HistoryRow & { truck_id: string | null })[]>(
    await db.from("quote_delivery_history").select("token, delivery_date, trip_id, truck_id, driver_name, planned_start, departed_at, finished_at, stops, depot_name").order("delivery_date", { ascending: false }).order("finished_at"),
    "배송 완료 기록 읽기",
  ).filter((r) => (r.truck_id === "preview-sample-driver") === sample);
  // 배송지마다 사진 수 (배송 완료 화면 '📷 n장')
  const counts = await photoCounts(rows.map((r) => r.token)).catch(() => new Map<string, number>());
  // 운반비 몫 (못 읽어도 기록은 보여 준다)
  const freight = await freightOfHistory(rows.map((r) => ({ token: r.token, date: r.delivery_date, truckId: r.truck_id, stops: r.stops ?? [] }))).catch((e) => {
    console.warn("[배차] 운반비 계산 실패", e);
    return null;
  });
  return {
    keepMonths: keep,
    routes: rows.map((r) => ({
      // 관공서 계근표 사진(seq 0)은 첫 배송지(seq 1) 사진 칸에 같이 센다
      photos: [...counts]
        .filter(([k]) => k.startsWith(`${r.token}|`))
        .reduce<Record<number, number>>((m, [k, n]) => {
          const seq = Number(k.split("|")[1]) || 1;
          m[seq] = (m[seq] ?? 0) + n;
          return m;
        }, {}),
      token: r.token,
      date: r.delivery_date,
      tripId: r.trip_id,
      driver: r.driver_name,
      truckId: r.truck_id,
      plannedStart: ms(r.planned_start),
      departedAt: ms(r.departed_at),
      finishedAt: Date.parse(r.finished_at),
      stops: (r.stops ?? []).map((s) => {
        const f = freight?.share.get(shareKey(r.token, s.seq));
        return f == null ? s : { ...s, freight: f };
      }),
      depotName: r.depot_name ?? null,
      ...(freight?.total.has(r.token) ? { freightTotal: freight.total.get(r.token) } : {}),
    })),
  };
}

/** 보관 기한 바꾸기 (개월) */
export async function setKeepMonths(months: number, by: string): Promise<void> {
  if (!(HISTORY_KEEP_OPTIONS as readonly number[]).includes(months)) throw new Error("보관 기한이 올바르지 않습니다");
  const db = createSupabaseAdminClient();
  must(await db.from("quote_delivery_settings").upsert({ key: "history_keep_months", value: String(months), updated_at: new Date().toISOString(), updated_by: by }), "설정 저장");
}

// ── 지연 안내 기준 (분, 설정 late_msg_min) ──

const LATE_KEY = "late_msg_min";

async function readLateMsgMin(db: Db): Promise<number> {
  const rows = must<{ value: string }[]>(await db.from("quote_delivery_settings").select("value").eq("key", LATE_KEY), "설정 읽기");
  const n = Number(rows[0]?.value);
  return Number.isInteger(n) && n >= LATE_MSG_MIN_MIN && n <= LATE_MSG_MAX_MIN ? n : LATE_MSG_DEFAULT_MIN;
}

/** 지연 안내 기준 읽기 (없으면 30분) */
export const lateMsgSetting = () => readLateMsgMin(createSupabaseAdminClient());

/** 지연 안내 기준 바꾸기 (분) */
export async function setLateMsgMin(min: number, by: string): Promise<void> {
  if (!(Number.isInteger(min) && min >= LATE_MSG_MIN_MIN && min <= LATE_MSG_MAX_MIN)) throw new Error(`지연 안내 기준은 ${LATE_MSG_MIN_MIN}~${LATE_MSG_MAX_MIN}분으로 넣어 주세요`);
  const db = createSupabaseAdminClient();
  must(await db.from("quote_delivery_settings").upsert({ key: LATE_KEY, value: String(min), updated_at: new Date().toISOString(), updated_by: by }), "설정 저장");
}

// ── 저장 ──

/** 버전이 그대로일 때만 저장 (다른 요청과 겹치면 false) */
async function save(db: Db, l: Loaded, fx: Effects): Promise<boolean> {
  const { link, route } = l;
  const bumped = must<{ token: string }[]>(
    await db
      .from("quote_delivery_driver_links")
      .update({
        departed_at: iso(route.departedAt),
        version: link.version + 1,
        stop_order: orderOf(link, route),
        back_drive_min: route.backDriveMin === link.route.backDriveMin ? null : Math.round(route.backDriveMin),
      })
      .eq("token", link.token)
      .eq("version", link.version)
      .select("token"),
    "링크 저장",
  );
  if (!bumped.length) return false;
  link.version += 1;
  link.departed_at = iso(route.departedAt);
  link.stop_order = orderOf(link, route);
  must(await db.from("quote_delivery_stop_status").upsert(route.stops.map((s) => statusRow(link.token, s))), "진행 저장");
  // 다 끝났으면 배송 완료 기록에 남긴다 (링크는 2일 뒤 지워져도 기록은 남음)
  const done = historyRowOf(link, route);
  if (done) await saveHistory(db, [done]);

  const quoteOf = (seq: number | null) => route.stops.find((s) => s.seq === seq)?.quoteNo ?? null;
  if (fx.events.length)
    must(
      await db.from("quote_delivery_stop_events").insert(fx.events.map((e) => ({ at: iso(e.at), token: link.token, seq: e.seq, quote_no: quoteOf(e.seq), type: e.type, actor: e.actor }))),
      "버튼 기록",
    );
  if (fx.alerts.length)
    must(await db.from("quote_delivery_alerts").insert(fx.alerts.map((a) => ({ at: iso(a.at), token: link.token, text: a.text, level: a.level }))), "알림 기록");
  for (const m of fx.messages) {
    const stop = route.stops.find((s) => s.seq === m.seq);
    const toLabel = `${stop?.apt ?? ""} 담당자 ${m.to ? maskPhone(m.to) : "(번호 없음)"}`;
    // 수신거부: 거부한 번호면 보내지 않고, 아니면 문자 끝에 거부 링크를 붙인다
    const opt = await optoutFor(m.to, stop?.apt ?? "", link.token).catch(() => null);
    if (opt?.out) {
      await insertMessage(db, { at: m.at, token: link.token, seq: m.seq, kind: m.kind, toLabel, text: m.text, sent: { channel: "mock", ok: false, result: "수신거부한 번호라 안 보냄" } });
      continue;
    }
    const text = opt ? `${m.text}\n\n담당자가 아니거나 그만 받으려면:\n${optoutUrl(opt.code)}` : m.text;
    const sent = await deliver(m.to, `${company().name} 배송 안내`, text);
    await insertMessage(db, { at: m.at, token: link.token, seq: m.seq, kind: m.kind, toLabel, text, sent });
  }
  if (fx.samples.length) {
    must(await db.from("quote_delivery_unload_samples").insert(fx.samples.map((s) => ({ apt_key: s.aptKey, place: s.place, minutes: s.minutes, at: iso(s.at) }))), "하차 기록");
    // 아파트·하차 방식마다 최근 10건만 남긴다
    for (const s of fx.samples) {
      const old = must<{ id: number }[]>(
        await db.from("quote_delivery_unload_samples").select("id").eq("apt_key", s.aptKey).eq("place", s.place).order("at", { ascending: false }).range(10, 200),
        "하차 기록 읽기",
      );
      if (old.length) must(await db.from("quote_delivery_unload_samples").delete().in("id", old.map((o) => o.id)), "하차 기록 정리");
    }
  }
  return true;
}

// 같은 서버 안에서는 노선마다 한 번에 하나씩 처리한다 (다른 서버와 겹치면 버전으로 막고 다시 시도)
const queues = new Map<string, Promise<unknown>>();
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  queues.set(key, next);
  // 줄 정리용 갈래: fn 이 오류를 던져도 여기서는 삼킨다 (오류는 돌려준 next 로 부른 쪽이 받는다. 안 삼키면 처리 안 된 거부로 서버가 시끄럽다)
  next
    .finally(() => {
      if (queues.get(key) === next) queues.delete(key);
    })
    .catch(() => undefined);
  return next;
}

/**
 * 링크 하나를 불러와 시간 흐름 확인(tick) → fn(버튼 처리 등) → 바뀐 것이 있으면 저장.
 * guard 가 글자를 돌려주면(만료 등) 아무것도 하지 않고 그 글자를 오류로 돌려준다.
 */
export async function runOnLink<T>(
  token: string,
  fn: (l: Loaded, ctx: Ctx) => T,
  guard?: (l: Loaded) => string | null,
): Promise<{ ok: true; loaded: Loaded; result: T } | { ok: false; error: string; status: 404 | 410 | 400 }> {
  return serial(token, async () => {
    const db = createSupabaseAdminClient();
    for (let attempt = 0; attempt < 4; attempt++) {
      const links = must<LinkRow[]>(await db.from("quote_delivery_driver_links").select(LINK_COLUMNS).eq("token", token), "링크 읽기");
      const l = (await loadMany(db, links))[0];
      if (!l) return { ok: false as const, error: "없는 링크입니다", status: 404 as const };
      const blocked = guard?.(l);
      if (blocked) return { ok: false as const, error: blocked, status: 410 as const };
      const ctx = makeCtx(Date.now(), l.samples, l.lateMsgMin);
      const before = stateKey(l.route);
      tick(l.route, ctx);
      const result = fn(l, ctx);
      if (stateKey(l.route) === before && !hasEffects(ctx.fx)) return { ok: true as const, loaded: l, result };
      if (await save(db, l, ctx.fx)) return { ok: true as const, loaded: l, result };
    }
    return { ok: false as const, error: "다른 입력과 겹쳤습니다. 다시 눌러 주세요.", status: 400 as const };
  });
}

/** 만료 확인 (배송일 밤 23:59:59 서울) */
export const expiredGuard = (l: Loaded) => (Date.now() > Date.parse(l.link.expires_at) ? "만료된 링크입니다. 사무실에 문의하세요." : null);

/** 기사 화면 처음 열 때 (읽기만) */
export async function driverInitial(
  token: string,
): Promise<
  | { error: string }
  | { view: ReturnType<typeof driverView>; addrs: { seq: number; addr: string }[]; depot: LoadPlace | null; pickups: LoadPlace[]; truckId: string | null }
> {
  const l = await loadLink(token).catch(() => null);
  if (!l) {
    const moved = await replacedLink(token).catch(() => null);
    if (moved?.changes === CANCELED_MARK) return { error: "취소된 운행입니다. 사무실에 문의하세요." };
    return { error: moved ? `운행이 바뀌었습니다 (${moved.changes}). 새로 받은 문자를 열어 주세요.` : "없는 링크입니다." };
  }
  const expired = expiredGuard(l);
  if (expired) return { error: expired };
  const view = driverView(l.route, { deliveryDate: l.link.delivery_date, pinRequired: !!last4(await driverPhone(l.link.truck_id)), officeTel: callableNumber(company().tel) }, Date.now(), l.samples);
  return { view, addrs: l.route.stops.map((s) => ({ seq: s.seq, addr: s.addr })), depot: l.link.route.depot ?? null, pickups: l.link.route.pickups ?? [], truckId: l.link.truck_id };
}

// ── 구간 재조회 ([TMAP 안내] 때 그 구간만 1번) ──

/** 링크에 적힌 창고 좌표 (주소로 찾음, 못 찾거나 옛 링크면 기본 창고) */
async function depotCoord(d: { addr: string } | null | undefined) {
  if (!d?.addr) return DEPOT.coord;
  return (await coordOf(d.addr).catch(() => null)) ?? DEPOT.coord;
}

/** 차 크기: 기사 관리에 적힌 실제 값 (없으면 톤수 기본값) */
async function truckOf(db: Db, link: LinkRow) {
  const rows = link.truck_id
    ? must<{ height_cm: number | null; length_cm: number | null; total_kg: number | null }[]>(
        await db.from("quote_delivery_drivers").select("height_cm, length_cm, total_kg").eq("id", link.truck_id),
        "기사 차 크기 읽기",
      )
    : [];
  const d = rows[0];
  return truckSpecOf(link.capacity_kg, truckSizeOf(d ? { heightCm: d.height_cm ?? undefined, lengthCm: d.length_cm ?? undefined, totalKg: d.total_kg ?? undefined } : undefined));
}

/** claimLeg 로 찍어 둔 구간을 TMAP 화물차로 다시 받아 반영. 키가 없으면 배차 때 시간을 그대로 쓴다 */
export async function refreshLeg(token: string, leg: { fromSeq: number | null; toSeq: number }): Promise<void> {
  const key = getTmapKey();
  // 키가 없으면 다시 받지 않고 배차 때 시간으로 다음 차례 문자만
  if (!key) return void (await runOnLink(token, (x, ctx) => sendNext(x.route, leg.toSeq, ctx)));
  const l = await loadLink(token);
  if (!l) return;
  const stopOf = (seq: number) => l.route.stops.find((s) => s.seq === seq);
  const to = stopOf(leg.toSeq);
  if (!to) return;
  let result: { min: number; km: number } | { error: string };
  try {
    const from = leg.fromSeq == null ? await depotCoord(l.link.route.depot) : await coordOf(stopOf(leg.fromSeq)?.addr ?? "");
    const dest = await coordOf(to.addr);
    if (!from || !dest) throw new Error("주소 좌표 없음");
    result = await tmapTruckLeg(key, from, dest, await truckOf(createSupabaseAdminClient(), l.link));
  } catch (e) {
    result = { error: e instanceof Error ? e.message : String(e) };
  }
  await runOnLink(token, (x, ctx) => applyLeg(x.route, leg.toSeq, result, ctx));
}

/**
 * 순서 바꿀 때 바뀐 구간을 미리 잰다 (기사님이 ▲▼ 누를 때). TMAP 화물차로 재고(구간마다 4초까지), 못 재면 직선 어림.
 * 돌려주는 값: legKey → 분·km·출처. 좌표를 못 찾은 구간은 빠진다 (그 구간은 예전 값 그대로).
 */
export async function measureLegs(l: Loaded, legs: { from: number | null; to: number | null }[]): Promise<Map<string, { min: number; km: number; src: string }>> {
  const out = new Map<string, { min: number; km: number; src: string }>();
  if (!legs.length) return out;
  const key = getTmapKey();
  const truck = key ? await truckOf(createSupabaseAdminClient(), l.link).catch(() => null) : null;
  const addrOf = (seq: number | null) => (seq == null ? null : (l.route.stops.find((s) => s.seq === seq)?.addr ?? ""));
  // 창고: 출발 쪽(from 이 null)은 싣는 창고, 도착 쪽(to 가 null)은 이 운행 뒤 가는 곳
  const at = async (seq: number | null, side: "from" | "to") =>
    seq == null ? await depotCoord(side === "from" ? l.link.route.depot : l.link.route.end) : await coordOf(addrOf(seq) ?? "").catch(() => null);
  const timeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("시간 초과")), ms))]);
  await Promise.all(
    legs.map(async (g) => {
      const [a, b] = await Promise.all([at(g.from, "from"), at(g.to, "to")]);
      if (!a || !b) return;
      const k = `${g.from ?? "창고"}>${g.to ?? "창고"}`;
      if (key && truck) {
        try {
          const t = await timeout(tmapTruckLeg(key, a, b, truck), 4000);
          out.set(k, { min: t.min, km: t.km, src: `TMAP 화물차 (순서 바꿈 ${new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false })})` });
          return;
        } catch {
          // 아래 어림으로
        }
      }
      const e = estimateLeg(a, b);
      out.set(k, { min: e.durationMin, km: Math.round(e.distanceM / 100) / 10, src: "어림 (순서 바뀜)" });
    }),
  );
  return out;
}

// ── 기사 휴대폰 (버튼 확인 · 링크 발송) ──

const failures = new Map<string, { n: number; until: number }>();
const MAX_FAILS = 10;
const BLOCK_MS = 10 * 60_000;

export async function driverPhone(truckId: string | null): Promise<string | null> {
  if (!truckId) return null;
  const db = createSupabaseAdminClient();
  const rows = must<{ phone: string | null }[]>(await db.from("quote_delivery_drivers").select("phone").eq("id", truckId), "기사 휴대폰 읽기");
  return rows[0]?.phone?.trim() || null;
}

/**
 * 버튼 확인: 기사 휴대폰 뒷자리 4자리. 휴대폰이 기사 관리에 없으면 확인 없이 통과.
 * 10번 틀리면 10분 막는다 (서버 메모리 기준).
 */
export async function checkPin(token: string, truckId: string | null, pin: string | null | undefined): Promise<string | null> {
  const want = last4(await driverPhone(truckId));
  if (!want) return null;
  const now = Date.now();
  const f = failures.get(token) ?? { n: 0, until: 0 };
  const blocked = "여러 번 틀려 잠시 막았습니다. 10분 뒤 다시 하거나 사무실에 문의하세요.";
  if (f.until > now) return blocked;
  if ((pin ?? "").trim() === want) {
    failures.delete(token);
    return null;
  }
  const n = f.n + 1;
  if (n >= MAX_FAILS) {
    failures.set(token, { n: 0, until: now + BLOCK_MS });
    return blocked;
  }
  failures.set(token, { n, until: 0 });
  return "번호가 맞지 않습니다";
}

// ── 사무실 ──

const aptKeyOf = (apt: string) => createHash("sha256").update(apt.replace(/\s+/g, "")).digest("hex").slice(0, 16);
const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);
/** 전화번호: 숫자·+·- 만 남기고, 숫자가 8~12자리일 때만 */
const phoneText = (v: unknown): string | null => {
  const s = clip(v, 30).replace(/[^\d+-]/g, "");
  const n = s.replace(/\D/g, "").length;
  return n >= 8 && n <= 12 ? s : null;
};
/** 창고에서 싣는 배송지 번호: 1..n 정수만 */
const itemsOk = (xs: unknown): string[] => (Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 20).map((x) => clip(x, 80)) : []);
const seqsOk = (xs: unknown, n: number): number[] => (Array.isArray(xs) ? [...new Set(xs.filter((x): x is number => Number.isInteger(x) && x >= 1 && x <= n))].slice(0, 30) : []);
const minOk = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** 링크 만들기. 같은 날 같은 노선 링크가 있으면 replace 일 때만 지우고 새로 만든다 */
export async function createLink(input: NewLinkInput, by: string, replace: boolean): Promise<{ token: string } | { error: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deliveryDate)) return { error: "배송일이 올바르지 않습니다." };
  if (input.deliveryDate < kstDate(Date.now())) return { error: "지난 날짜는 링크를 만들 수 없습니다." };
  if (!input.tripId || !Array.isArray(input.stops) || input.stops.length === 0 || input.stops.length > 30) return { error: "운행 내용이 올바르지 않습니다." };
  if (!minOk(input.plannedStartMin, 0, 24 * 60) || !minOk(input.backDriveMin, 0, 24 * 60)) return { error: "출발 시각이 올바르지 않습니다." };
  for (const s of input.stops) if (!minOk(s.driveMin, 0, 24 * 60) || !s.apt?.trim()) return { error: "배송지 내용이 올바르지 않습니다." };

  const db = createSupabaseAdminClient();
  const drivers = must<{ id: string; name: string; capacity_kg: number }[]>(
    await db.from("quote_delivery_drivers").select("id, name, capacity_kg").eq("id", input.driverId),
    "기사 읽기",
  );
  const driver = drivers[0];
  if (!driver) return { error: "기사 관리에 없는 기사입니다. 보낼 기사를 고르세요." };

  // 고객 자료를 짧게만 두려고, 배송일이 2일 지난 링크는 지운다 (진행·버튼·알림·문자 기록도 함께)
  const cutoff = kstDate(Date.now() - 2 * 86400_000);
  must(await db.from("quote_delivery_driver_links").delete().lt("delivery_date", cutoff), "지난 링크 지우기");
  must(await db.from("quote_delivery_replaced_links").delete().lt("delivery_date", cutoff), "지난 바뀐 링크 지우기");
  must(await db.from("quote_delivery_day_links").delete().lt("delivery_date", cutoff), "지난 하루 링크 지우기");

  const exists = must<{ token: string; route: RouteSnapshot; departed_at: string | null }[]>(
    await db.from("quote_delivery_driver_links").select("token, route, departed_at").eq("delivery_date", input.deliveryDate).eq("trip_id", input.tripId),
    "링크 찾기",
  );
  if (exists.length && !replace) return { error: "이 운행은 이미 링크가 있습니다." };
  // 기사님이 출발한 뒤에는 다시 보내지 않는다 (진행 기록이 사라짐). 관리자 모드에서 바뀐 곳만 [빼기]
  if (exists.length && exists[0].departed_at) return { error: "기사님이 이미 출발한 운행이라 다시 보낼 수 없습니다. 관리자 모드에서 바뀐 곳만 [빼기] 하세요." };
  const old = exists[0] ?? null;
  if (old) must(await db.from("quote_delivery_driver_links").delete().eq("token", old.token), "이전 링크 지우기");

  const token = randomBytes(16).toString("hex");
  const route: RouteSnapshot = {
    v: 1,
    backDriveMin: Math.round(input.backDriveMin),
    rest: input.rest && minOk(input.rest.afterSeq, 1, input.stops.length) && minOk(input.rest.len, 1, 180) ? { afterSeq: Math.round(input.rest.afterSeq), len: Math.round(input.rest.len) } : null,
    depot: input.depot?.name && input.depot.addr ? { name: clip(input.depot.name, 40), addr: clip(input.depot.addr, 200), seqs: seqsOk(input.depot.seqs, input.stops.length), items: itemsOk(input.depot.items) } : null,
    pickups: (input.pickups ?? [])
      .filter((p) => p.name && p.addr)
      .slice(0, 5)
      .map((p) => ({ name: clip(p.name, 40), addr: clip(p.addr, 200), seqs: seqsOk(p.seqs, input.stops.length), items: itemsOk(p.items) })),
    end: input.end?.name && input.end.addr ? { name: clip(input.end.name, 40), addr: clip(input.end.addr, 200) } : null,
    ...(input.gov ? { gov: true } : {}),
    stops: input.stops.map((s, i) => ({
      seq: i + 1,
      quoteNos: (s.quoteNos ?? []).map((q) => clip(q, 40)).slice(0, 20),
      aptKey: aptKeyOf(clip(s.apt, 100)),
      apt: clip(s.apt, 100),
      addr: clip(s.addr, 200),
      items: clip(s.items, 300),
      place: placeOf(clip(s.unloadPlace, 50)),
      tonbag: !!s.tonbag,
      method: clip(s.unloadMethod, 30),
      window: s.window && (minOk(s.window.from, 0, 1440) || minOk(s.window.to, 0, 1440)) ? { from: s.window.from ?? null, to: s.window.to ?? null } : null,
      // 현장 전화 = 배송지 휴대폰, 없으면 사무실번호. 아파트 안내 문자는 휴대폰으로만
      tel: phoneText(s.contactMobile) ?? phoneText(s.contactOffice),
      mobile: phoneText(s.contactMobile),
      contact: clip(s.contactName, 40).trim() || null,
      lateOk: clip(s.lateOk, 60).trim() || null,
    })),
  };
  const hh = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  must(
    await db.from("quote_delivery_driver_links").insert({
      token,
      delivery_date: input.deliveryDate,
      trip_id: clip(input.tripId, 80),
      truck_id: driver.id,
      driver_name: driver.name,
      capacity_kg: driver.capacity_kg,
      planned_start: new Date(Date.parse(`${input.deliveryDate}T${hh(Math.round(input.plannedStartMin))}:00+09:00`)).toISOString(),
      route,
      expires_at: new Date(Date.parse(`${input.deliveryDate}T23:59:59.999+09:00`)).toISOString(),
      created_by: by,
    }),
    "링크 만들기",
  );
  const src = input.source === "tmap" ? "TMAP 화물차 (배차 때)" : input.source === "car" ? "TMAP 승용차 (배차 때)" : "직선 추정";
  must(
    await db.from("quote_delivery_stop_status").insert(
      input.stops.map((s, i) => ({
        token,
        seq: i + 1,
        quote_no: route.stops[i].quoteNos[0] ?? null,
        drive_min: Math.round(s.driveMin),
        drive_km: s.driveKm == null || !Number.isFinite(s.driveKm) ? null : Math.round(s.driveKm * 10) / 10,
        drive_src: src,
      })),
    ),
    "진행 만들기",
  );
  // 예전 링크를 열면 "새 문자를 열어 주세요"를 보여 주고, 새 문자에 바뀐 내용을 적는다
  if (old) {
    const changes = routeChanges(old.route.stops ?? [], route.stops);
    must(await db.from("quote_delivery_replaced_links").update({ new_token: token }).eq("new_token", old.token), "더 예전 링크 잇기");
    must(
      await db.from("quote_delivery_replaced_links").upsert({ token: old.token, new_token: token, delivery_date: input.deliveryDate, changes: clip(changes, 300) }),
      "바뀐 링크 기록",
    );
  }
  return { token };
}

/** 다시 보내서 바뀐 예전 링크인지 (기사 화면 안내용) */
export async function replacedLink(token: string): Promise<{ changes: string } | null> {
  const db = createSupabaseAdminClient();
  const rows = must<{ changes: string }[]>(await db.from("quote_delivery_replaced_links").select("changes").eq("token", token).limit(1), "바뀐 링크 찾기");
  return rows[0] ?? null;
}

/** 이 링크가 다시 보낸 링크면 바뀐 내용 (문자 머리에 붙인다) */
async function changesFor(db: Db, newToken: string): Promise<string | null> {
  const rows = must<{ changes: string }[]>(
    await db.from("quote_delivery_replaced_links").select("changes").eq("new_token", newToken).order("replaced_at", { ascending: false }).limit(1),
    "바뀐 내용 찾기",
  );
  return rows[0]?.changes ?? null;
}

/** 링크의 기사 바꾸기 (머리글 이름·차 톤수·받는 번호가 이 기사로) */
export async function setLinkDriver(token: string, driverId: string): Promise<string | null> {
  const db = createSupabaseAdminClient();
  const rows = must<{ id: string; name: string; capacity_kg: number }[]>(await db.from("quote_delivery_drivers").select("id, name, capacity_kg").eq("id", driverId), "기사 읽기");
  const d = rows[0];
  if (!d) return "기사 관리에 없는 기사입니다.";
  const done = must<{ token: string }[]>(
    await db.from("quote_delivery_driver_links").update({ truck_id: d.id, driver_name: d.name, capacity_kg: d.capacity_kg }).eq("token", token).select("token"),
    "기사 바꾸기",
  );
  return done.length ? null : "없는 링크입니다.";
}

/** 기사에게 링크 보내기 (모의 발송이면 기록만) */
export async function sendLink(token: string, text: string): Promise<{ ok: boolean; mock: boolean; message: string }> {
  const l = await loadLink(token);
  if (!l) return { ok: false, mock: false, message: "없는 링크입니다." };
  const phone = await driverPhone(l.link.truck_id);
  const db = createSupabaseAdminClient();
  const changes = await changesFor(db, token);
  if (changes) text = `[변경] 운행이 바뀌었습니다 (${changes}). 예전 문자 말고 아래 새 링크를 열어 주세요.\n${text}`;
  const sent = await deliver(phone, `${company().name} 배송 운행`, text);
  await insertMessage(db, { at: Date.now(), token, seq: null, kind: "link", toLabel: `${l.link.driver_name} 기사 ${phone ? maskPhone(phone) : "(휴대폰 없음)"}`, text, sent });
  if (sent.channel === "mock") return { ok: true, mock: true, message: "아직 구현 안 됨 · 모의 발송으로 기록" };
  return { ok: sent.ok, mock: false, message: sent.ok ? "보냈습니다" : `발송 실패: ${sent.result}` };
}

/** 관리자 모드: 그 날짜 링크 전부 (시간 흐름 확인 포함) + 알림 · 문자 기록 · 기사 목록 */
export async function officeState(date: string, sample = false): Promise<OfficeState> {
  const db = createSupabaseAdminClient();
  // [임시] 관리자 모드 '🎲 샘플'의 시험 기사(preview-sample.ts)는 [샘플] 칸에서만 보인다 (sample = true). 오늘 · 내일 · 다른 날짜에서는 뺀다
  const links = must<LinkRow[]>(await db.from("quote_delivery_driver_links").select(LINK_COLUMNS).eq("delivery_date", date).order("created_at"), "링크 읽기").filter(
    (l) => (l.truck_id === "preview-sample-driver") === sample,
  );
  const loaded = await loadMany(db, links);
  const now = Date.now();
  // 다음 차례 · 지연 문자, 늦음 경고 (원래는 1분 크론이 할 일. 크론이 생기기 전까지 이 화면이 열려 있을 때 확인)
  for (const l of loaded) {
    const ctx = makeCtx(now, l.samples, l.lateMsgMin);
    const before = stateKey(l.route);
    tick(l.route, ctx);
    if (stateKey(l.route) !== before || hasEffects(ctx.fx)) await save(db, l, ctx.fx).catch(() => false);
  }
  // 예전에 끝난 노선도 기록에 들어가게 (기록이 생기기 전에 끝난 것 등)
  await saveHistory(db, loaded.map((l) => historyRowOf(l.link, l.route)).filter((r): r is HistoryRow => r != null)).catch(() => {});
  const tokens = links.map((l) => l.token);
  const drivers = must<{ id: string; name: string; capacity_kg: number; phone: string | null }[]>(
    await db.from("quote_delivery_drivers").select("id, name, capacity_kg, phone").order("sort"),
    "기사 목록 읽기",
  );
  const phoneOf = new Map(drivers.map((d) => [d.id, d.phone]));
  const placeAlerts = await openPlaceAlerts(tokens).catch(() => []);
  const [alerts, messages] = tokens.length
    ? await Promise.all([
        db.from("quote_delivery_alerts").select("id, at, token, text, level").in("token", tokens).order("id", { ascending: false }).limit(80),
        db.from("quote_delivery_messages").select("id, at, token, seq, kind, to_label, text, channel, ok, result").in("token", tokens).order("id", { ascending: false }).limit(300),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  type AlertRow = { id: number; at: string; token: string; text: string; level: "info" | "warn" };
  type MsgRow = { id: number; at: string; token: string; seq: number | null; kind: OfficeMessage["kind"]; to_label: string; text: string; channel: OfficeMessage["channel"]; ok: boolean; result: string | null };
  return {
    now,
    links: loaded.map((l) =>
      officeView(
        l.route,
        {
          token: l.link.token,
          tripId: l.link.trip_id,
          truckId: l.link.truck_id,
          expiresAt: Date.parse(l.link.expires_at),
          stopKey: liveStopKeyOf(l.link.route.stops, cancelledOf(l.route)),
          hasPhone: !!last4(l.link.truck_id ? phoneOf.get(l.link.truck_id) : null),
          driverPhone: (l.link.truck_id ? phoneOf.get(l.link.truck_id) : null) ?? null,
          deliveryDate: l.link.delivery_date,
        },
        now,
        l.samples,
      ),
    ),
    alerts: must<AlertRow[]>(alerts, "알림 읽기").map((a): OfficeAlert => ({ id: a.id, at: Date.parse(a.at), token: a.token, text: a.text, level: a.level })),
    placeAlerts,
    messages: must<MsgRow[]>(messages, "문자 기록 읽기").map(
      (m): OfficeMessage => ({ id: m.id, at: Date.parse(m.at), token: m.token, seq: m.seq, kind: m.kind, toLabel: m.to_label, text: m.text, channel: m.channel, ok: m.ok, result: m.result }),
    ),
    drivers: drivers.map((d) => ({ id: d.id, name: d.name, capacityKg: d.capacity_kg, phone: d.phone ? maskPhone(d.phone) : null })),
    tmapKey: !!getTmapKey(),
    realSend: realSendEnabled(),
    company: company().name,
    today: kstDate(now),
  };
}

/**
 * 그날 기사 링크를 화면용으로만 읽는다 (홈 요약 public.ts). officeState 와 달리 알림 · 문자 · 기록을 건드리지 않는다.
 * 시험 기사(preview-sample-driver)는 뺀다.
 */
export async function readLinkViews(date: string): Promise<OfficeLinkView[]> {
  const db = createSupabaseAdminClient();
  const links = must<LinkRow[]>(await db.from("quote_delivery_driver_links").select(LINK_COLUMNS).eq("delivery_date", date).order("created_at"), "링크 읽기").filter(
    (l) => l.truck_id !== "preview-sample-driver",
  );
  const loaded = await loadMany(db, links);
  const now = Date.now();
  return loaded.map((l) =>
    officeView(
      l.route,
      { token: l.link.token, tripId: l.link.trip_id, truckId: l.link.truck_id, expiresAt: Date.parse(l.link.expires_at), stopKey: liveStopKeyOf(l.link.route.stops, cancelledOf(l.route)), hasPhone: false, deliveryDate: l.link.delivery_date },
      now,
      l.samples,
    ),
  );
}

export { claimLeg, nextPendingSeq, sendNext };

/**
 * 관리자 모드 날짜 버튼: 처리할 날짜 전부.
 * sent = 기사에게 보낸 노선 수 (오늘 이후만), toSend = 배차 확정했지만 아직 안 보낸 노선 수 (지난 날짜도 남아 있으면 보임)
 * ended = 그 날짜가 배송 완료 기록에 있고 남은 링크도 모두 끝남 (링크는 2일 뒤 지워지므로 기록으로 본다).
 *   지난 날짜는 sent·toSend 가 0 이어도 확정이나 링크가 있으면 들어간다
 */
export async function attentionDates(today: string): Promise<{ date: string; sent: number; toSend: number; done: number; ended: boolean }[]> {
  const db = createSupabaseAdminClient();
  const [lockRes, linkRes] = await Promise.all([
    db.from("quote_delivery_locks").select("delivery_date, truck_id, trip_no, driver_name, capacity_kg, region_id, stops"),
    db.from("quote_delivery_driver_links").select("delivery_date, token, trip_id, truck_id, route"),
  ]);
  type LockRow = { delivery_date: string; truck_id: string; trip_no: number; driver_name: string; capacity_kg: number; region_id: string; stops: LockedTrip["stops"] };
  type Row = { delivery_date: string; token: string; trip_id: string; truck_id: string | null; route: RouteSnapshot };
  const locks = must<LockRow[]>(lockRes, "확정 운행 읽기");
  const links = must<Row[]>(linkRes, "링크 읽기").filter((l) => l.truck_id !== "preview-sample-driver");
  const dates = new Set([...locks.map((l) => l.delivery_date), ...links.map((l) => l.delivery_date)]);
  // 다 끝난 운행 (모든 곳이 완료 · 못 내림 · 빠짐이면 기록에 남는다). 확정·링크가 있는 가장 이른 날짜부터
  const first = [...dates].sort()[0];
  const hist = first ? must<{ token: string; delivery_date: string }[]>(await db.from("quote_delivery_history").select("token, delivery_date").gte("delivery_date", first), "배송 완료 기록 읽기") : [];
  const finished = new Set(hist.map((h) => h.token));
  const histDates = new Set(hist.map((h) => h.delivery_date));
  const cancelled = await cancelledSeqs(links.map((l) => l.token));
  const out: { date: string; sent: number; toSend: number; done: number; ended: boolean }[] = [];
  for (const date of dates) {
    const mine = links.filter((l) => l.delivery_date === date);
    const lite: LinkLite[] = mine.map((l) => ({ token: l.token, tripId: l.trip_id, truckId: l.truck_id, stopKey: liveStopKeyOf(l.route?.stops ?? [], cancelled.get(l.token)) }));
    const dayLocks: LockedTrip[] = locks
      .filter((l) => l.delivery_date === date)
      .map((l) => ({ truckId: l.truck_id, driverName: l.driver_name, capacityKg: l.capacity_kg, tripNo: l.trip_no, regionId: l.region_id, stops: l.stops ?? [] }));
    const toSend = matchLocks(dayLocks, lite).unsent.length;
    // [빼기]로 모든 곳을 뺀 링크는 확정 목록에서 세지 않는다 (배차 이력에는 '빠짐'으로 남음)
    const live = mine.filter((_, i) => lite[i].stopKey !== "");
    const sent = date >= today ? live.length : 0;
    const done = date >= today ? live.filter((l) => finished.has(l.token)).length : 0;
    // 지난 날짜는 링크가 지워지면 확정이 '안 보냄'으로 세어지므로 toSend 는 보지 않는다
    const ended = histDates.has(date) && (date < today || toSend === 0) && mine.every((l) => finished.has(l.token));
    if (sent || toSend || date < today) out.push({ date, sent, toSend, done, ended });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** 사무실이 [빼기]로 뺀 곳의 순번 (불러온 링크) */
export const cancelledOf = (r: LinkRoute) => new Set(r.stops.filter((s) => s.failedAt != null && isCancelled(s.failReason)).map((s) => s.seq));

/** 링크마다 [빼기]로 뺀 곳의 순번 (진행 표만 읽는다) */
export async function cancelledSeqs(tokens: string[]): Promise<Map<string, Set<number>>> {
  const out = new Map<string, Set<number>>();
  if (!tokens.length) return out;
  const rows = must<{ token: string; seq: number }[]>(
    await createSupabaseAdminClient().from("quote_delivery_stop_status").select("token, seq").in("token", tokens).not("failed_at", "is", null).like("fail_reason", `${CANCEL_MARK}%`),
    "뺀 곳 읽기",
  );
  for (const r of rows) {
    if (!out.has(r.token)) out.set(r.token, new Set());
    out.get(r.token)!.add(r.seq);
  }
  return out;
}

/**
 * 관리자 모드 [빼기] (2026-12-14 바꿈): 보낸 운행에서 그 곳을 처음부터 없던 것처럼 지우고 대기 목록으로 돌려놓는다.
 * - 기사 링크의 운행 내용에서 그 곳을 뺀다 (기사님 화면에서도 사라짐). 남은 곳이 없으면 링크째 지운다
 * - 확정 노선에서도 그 곳을 뺀다 (남은 곳이 없으면 그 확정 운행을 지운다)
 * - 그 곳의 진행 · 도착/출발 기록 · 고객 문자 기록 · 사진 · 위치 확인 · 사무실 알림 · 배차 이력 줄을 지운다
 * - 배송일(확정일)은 그 날짜일 때만 지운다. 같은 날 다른 운행에도 같은 견적이 실려 있으면(5톤 넘어 나뉜 곳) 두기
 * 이미 도착했거나 끝난 곳은 빼지 않는다 (그런 곳은 [못 내림] · [출발]로).
 */
export async function removeStopFromRoute(token: string, seq: number): Promise<{ ok: true; apt: string; returned: boolean } | { ok: false; error: string }> {
  return serial(token, async () => {
    const db = createSupabaseAdminClient();
    const link = must<{ delivery_date: string; truck_id: string | null; trip_id: string; route: RouteSnapshot }[]>(
      await db.from("quote_delivery_driver_links").select("delivery_date, truck_id, trip_id, route").eq("token", token),
      "링크 읽기",
    )[0];
    const stop = link?.route?.stops?.find((s) => s.seq === seq);
    if (!link || !stop) return { ok: false as const, error: "없는 배송지입니다. 화면을 새로 고쳐 주세요." };
    const status = must<{ arrived_at: string | null; done_at: string | null; failed_at: string | null; fail_reason: string | null }[]>(
      await db.from("quote_delivery_stop_status").select("arrived_at, done_at, failed_at, fail_reason").eq("token", token).eq("seq", seq),
      "진행 읽기",
    )[0];
    if (status && (status.done_at || status.arrived_at || (status.failed_at && !isCancelled(status.fail_reason))))
      return { ok: false as const, error: `${stop.apt}은(는) 이미 도착했거나 끝난 곳이라 뺄 수 없습니다.` };

    const quoteNos = stop.quoteNos.filter(Boolean);
    const date = link.delivery_date;
    const tripNo = Number(/(\d+)(?:노선|회전|번째 운행)/.exec(link.trip_id)?.[1] ?? 0);
    const has = (keys: string[]) => keys.some((k) => quoteNos.includes(k));

    // 1) 기사 링크: 운행 내용에서 빼기 (남은 곳이 없으면 링크째 지움 · 딸린 기록은 연결 삭제로 같이 지워짐)
    const route = dropStopFromSnapshot(link.route, seq);
    if (route.stops.length) must(await db.from("quote_delivery_driver_links").update({ route }).eq("token", token), "운행 고치기");

    // 2) 그 곳의 기록 지우기
    must(await db.from("quote_delivery_stop_status").delete().eq("token", token).eq("seq", seq), "진행 기록 지우기");
    must(await db.from("quote_delivery_stop_events").delete().eq("token", token).eq("seq", seq), "도착·출발 기록 지우기");
    must(await db.from("quote_delivery_messages").delete().eq("token", token).eq("seq", seq), "문자 기록 지우기");
    must(await db.from("quote_delivery_place_checks").delete().eq("token", token).eq("seq", seq), "위치 확인 지우기");
    // 알림에는 배송지 번호가 없어 이름으로 찾는다 ('기사 · A-1 도착', '창고 → A-1' 등)
    if (stop.apt) must(await db.from("quote_delivery_alerts").delete().eq("token", token).like("text", `%${stop.apt}%`), "알림 지우기");
    await deletePhotosOfStop(token, seq);
    const hist = must<{ stops: { seq?: number; quoteNo?: string | null }[] | null }[]>(
      await db.from("quote_delivery_history").select("stops").eq("token", token),
      "배차 이력 읽기",
    )[0];
    if (hist) {
      const left = (hist.stops ?? []).filter((x) => x.seq !== seq);
      if (left.length) must(await db.from("quote_delivery_history").update({ stops: left }).eq("token", token), "배차 이력 고치기");
      else must(await db.from("quote_delivery_history").delete().eq("token", token), "배차 이력 지우기");
    }
    if (!route.stops.length) {
      await deletePhotosOf([token]);
      must(await db.from("quote_delivery_history").delete().eq("token", token), "배차 이력 지우기");
      must(await db.from("quote_delivery_driver_links").delete().eq("token", token), "링크 지우기");
    }

    // 3) 확정 노선에서 빼기 (예전 '뺌' 표시가 남은 것도 같이 정리)
    const rows = must<{ truck_id: string; trip_no: number; stops: LockedTrip["stops"] | null }[]>(
      await db.from("quote_delivery_locks").select("truck_id, trip_no, stops").eq("delivery_date", date),
      "확정 운행 읽기",
    );
    const mine = rows.find((r) => r.truck_id === link.truck_id && r.trip_no === tripNo);
    if (mine?.stops?.some((x) => has(x.keys))) {
      const stops = mine.stops.filter((x) => !has(x.keys));
      const q = db.from("quote_delivery_locks");
      if (stops.some((x) => !x.cancelled)) must(await q.update({ stops }).eq("delivery_date", date).eq("truck_id", mine.truck_id).eq("trip_no", mine.trip_no), "확정 운행 고치기");
      else must(await q.delete().eq("delivery_date", date).eq("truck_id", mine.truck_id).eq("trip_no", mine.trip_no), "확정 운행 지우기");
    }

    // 4) 배송일: 같은 날 다른 운행에도 실려 있으면 두기
    const elsewhere = rows.some((r) => r !== mine && (r.stops ?? []).some((x) => !x.cancelled && has(x.keys)));
    if (!elsewhere && quoteNos.length) must(await db.from("quote_delivery_dates").delete().in("quote_no", quoteNos).eq("delivery_date", date), "배송일 지우기");
    return { ok: true as const, apt: stop.apt, returned: !elsewhere };
  });
}

/** 취소한 링크 표시 (quote_delivery_replaced_links.changes). 새 토큰 칸에는 자기 토큰을 넣는다 */
export const CANCELED_MARK = "__취소__";

/**
 * [확정 목록] 확정 취소: 그 날짜(기사를 주면 그 기사만)의 확정 노선과 보낸 링크를 취소한다.
 * - 기사님이 이미 출발한 노선은 그대로 둔다 (관리자 모드에서 처리). 그 노선의 확정도 남긴다.
 * - 보낸 링크는 지우고 '취소됨'으로 남겨, 기사님이 열면 '취소된 노선입니다'가 보인다.
 * - 배송일(납품요청일)은 건드리지 않는다: 그 곳들은 같은 날짜에 확정 안 된 채로 남아 다시 짤 수 있다.
 */
export async function cancelRoutes(date: string, truckId: string | null, fromTrip?: number): Promise<{ canceled: number; kept: string[] }> {
  const db = createSupabaseAdminClient();
  let lq = db.from("quote_delivery_driver_links").select("token, truck_id, trip_id, driver_name, departed_at").eq("delivery_date", date);
  if (truckId) lq = lq.eq("truck_id", truckId);
  // 운행 id 는 "기사 · 2노선" (화면에는 운행으로 보임)
  const tripNoOf = (tripId: string) => Number(/(\d+)(?:노선|회전|번째 운행)/.exec(tripId)?.[1] ?? 0);
  // 운행 하나만 취소: 그 운행과 같은 기사의 뒤 운행 (확정은 앞에서부터라 뒤도 같이 풀린다)
  const inScope = (tripNo: number) => !truckId || fromTrip == null || tripNo >= fromTrip;
  const links = must<{ token: string; truck_id: string; trip_id: string; driver_name: string; departed_at: string | null }[]>(await lq, "링크 읽기").filter((l) =>
    inScope(tripNoOf(l.trip_id)),
  );
  const keep = links.filter((l) => l.departed_at);
  const keepKey = new Set(keep.map((l) => `${l.truck_id}#${tripNoOf(l.trip_id)}`));
  const drop = links.filter((l) => !l.departed_at);
  if (drop.length) {
    must(
      await db.from("quote_delivery_replaced_links").upsert(drop.map((l) => ({ token: l.token, new_token: l.token, delivery_date: date, changes: CANCELED_MARK }))),
      "취소 표시",
    );
    must(await db.from("quote_delivery_driver_links").delete().in("token", drop.map((l) => l.token)), "링크 취소");
  }
  let kq = db.from("quote_delivery_locks").select("truck_id, trip_no").eq("delivery_date", date);
  if (truckId) kq = kq.eq("truck_id", truckId);
  const locks = must<{ truck_id: string; trip_no: number }[]>(await kq, "확정 운행 읽기").filter((l) => inScope(l.trip_no));
  for (const l of locks.filter((x) => !keepKey.has(`${x.truck_id}#${x.trip_no}`)))
    must(await db.from("quote_delivery_locks").delete().eq("delivery_date", date).eq("truck_id", l.truck_id).eq("trip_no", l.trip_no), "확정 풀기");
  return { canceled: locks.filter((x) => !keepKey.has(`${x.truck_id}#${x.trip_no}`)).length, kept: keep.map((l) => `${l.driver_name} ${tripNoOf(l.trip_id)}번째 운행`) };
}

/** 관리자 모드 [확정 풀기]: 그 노선과 같은 기사의 뒤 노선 확정을 푼다 (배차 화면 unlockTrip 과 같은 규칙) */
export async function unlockRoute(date: string, truckId: string, tripNo: number): Promise<number> {
  const db = createSupabaseAdminClient();
  const rows = must<{ trip_no: number }[]>(
    await db.from("quote_delivery_locks").delete().eq("delivery_date", date).eq("truck_id", truckId).gte("trip_no", tripNo).select("trip_no"),
    "확정 풀기",
  );
  return rows.length;
}

/** 이 견적번호들이 들어 있는 기사 링크 (오늘 이후). 다른 곳에서 일정이 바뀐 건이 이미 기사에게 갔는지 볼 때 쓴다 */
export async function linksWithQuotes(fromDate: string, quoteNos: string[]): Promise<{ quoteNo: string; date: string; driver: string; tripId: string }[]> {
  if (!quoteNos.length) return [];
  const want = new Set(quoteNos);
  const db = createSupabaseAdminClient();
  const rows = must<{ delivery_date: string; trip_id: string; driver_name: string; route: RouteSnapshot }[]>(
    await db.from("quote_delivery_driver_links").select("delivery_date, trip_id, driver_name, route").gte("delivery_date", fromDate),
    "기사 링크 읽기",
  );
  const out: { quoteNo: string; date: string; driver: string; tripId: string }[] = [];
  for (const r of rows)
    for (const s of r.route?.stops ?? [])
      for (const q of s.quoteNos ?? []) if (want.has(q)) out.push({ quoteNo: q, date: r.delivery_date, driver: r.driver_name, tripId: r.trip_id });
  return out;
}

