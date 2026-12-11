"use server";

// 기사 화면이 부르는 서버 작업. 기사는 구글 로그인을 할 수 없으므로 로그인 대신 링크 토큰으로 확인한다.
//  - 토큰: 32자 hex, DB 에 있어야 하고 배송일 밤이 지나면 만료
//  - 버튼: 기사 관리에 기사 휴대폰이 있으면 뒷자리 4자리를 매번 서버에서 맞춰 본다 (번호는 화면에 보내지 않음)
// 버튼 종류·배송지 순서·시각만 기록한다. 위치는 [도착] 순간 한 번만 받아 목적지와 거리만 비교하고 좌표는 저장하지 않는다
// (그 기사님이 도착 위치 확인 켜짐 + 위치 수집 동의했을 때만 · place-check.ts).

import { after } from "next/server";
import { getAllowedUser } from "@/lib/auth/session";
import { pingOffice } from "@/app/(app)/quote/delivery/_lib/office-ping";
import { changedLegs, computeRoute, handle, hhmm, legKey, markNoPhoto, movable, newEffects, promiseLateMins, relegs, weighBlock, type Ctx, type EventType, type LinkRoute } from "@/app/(app)/quote/delivery/_lib/driver-core";
import { windowLabel } from "@/app/(app)/quote/delivery/_lib/time-window";
import { CANCELED_MARK, checkPin, claimLeg, sendNext, driverPhone, expiredGuard, loadLink, measureLegs, nextPendingSeq, refreshLeg, replacedLink, runOnLink, type Loaded } from "@/app/(app)/quote/delivery/_lib/driver-link-db";
import { driverView, last4, TOKEN_RE, type DriverView } from "@/app/(app)/quote/delivery/_lib/driver-view";
import { PHOTO_MAX_BYTES, photosOf, savePhoto } from "@/app/(app)/quote/delivery/_lib/photo-db";
import { checkArrival, recordConsent } from "@/app/(app)/quote/delivery/_lib/place-check-db";
import { cleanHere } from "@/app/(app)/quote/delivery/_lib/place-check";

/** 순서를 바꾸면 약속에 늦는 곳 하나 (기사 화면 경고 창) */
export type LateStop = { apt: string; promise: string; eta: string; lateMin: number };
/** confirm: 순서를 바꾸면 약속에 늦는 곳이 생겨 바꾸지 않았다 (기사님이 [그래도 가기]를 누르면 force 로 다시) */
/** away: [도착]을 누른 곳이 목적지 주소와 기준보다 멂 (기사님 화면에 띄울 글) */
export type DriverResult = { ok: true; view: DriverView; away?: string } | { ok: false; error: string; expired?: boolean; pin?: boolean; confirm?: LateStop[] };

/** leave: 이 곳 [출발] (완료 + 다음 곳 안내) */
export type DriverButton = Exclude<EventType, "done"> | "leave";

/**
 * 사무실 사람(로그인 · 허용 목록)이 관리자 모드에서 기사 화면을 볼 때는 휴대폰 뒷자리를 묻지 않는다.
 * 🎲 샘플 시험 기사는 뒷자리 창을 시험하려고 그대로 묻는다. 기사님(로그인 안 함)은 그대로 묻는다.
 */
async function officeSkipsPin(truckId: string | null): Promise<boolean> {
  if (truckId === "preview-sample-driver") return false;
  return !!(await getAllowedUser().catch(() => null));
}
/** 뒷자리 확인 (사무실 사람이면 건너뜀) */
async function pinCheck(token: string, truckId: string | null, pin: string | null): Promise<string | null> {
  return (await officeSkipsPin(truckId)) ? null : checkPin(token, truckId, pin);
}

const viewOf = async (l: Loaded): Promise<DriverView> =>
  driverView(
    l.route,
    { deliveryDate: l.link.delivery_date, pinRequired: !!last4(await driverPhone(l.link.truck_id)) && !(await officeSkipsPin(l.link.truck_id)) },
    Date.now(),
    l.samples,
  );

/** 링크가 없을 때: 사무실이 노선을 바꿔 다시 보낸 링크면 "새 문자를 열어 주세요" */
async function missing(token: string): Promise<string> {
  const moved = await replacedLink(token).catch(() => null);
  if (moved?.changes === CANCELED_MARK) return "취소된 운행입니다. 사무실에 문의하세요.";
  return moved ? `운행이 바뀌었습니다 (${moved.changes}). 새로 받은 문자를 열어 주세요.` : "없는 링크입니다";
}

/** 화면 새로 고침 (30초마다). 보기는 링크만 있으면 된다 */
export async function driverLoad(token: string): Promise<DriverResult> {
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다" };
  const r = await runOnLink(token, () => null, expiredGuard);
  if (!r.ok) return { ok: false, error: r.status === 404 ? await missing(token) : r.error, expired: r.status === 410 };
  return { ok: true, view: await viewOf(r.loaded) };
}

/** 휴대폰 뒷자리 확인만 (처음 한 번) */
export async function driverCheckPin(token: string, pin: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다" };
  const l = await loadLink(token);
  if (!l) return { ok: false, error: await missing(token) };
  if (expiredGuard(l)) return { ok: false, error: expiredGuard(l)! };
  const bad = await pinCheck(token, l.link.truck_id, pin);
  return bad ? { ok: false, error: bad } : { ok: true };
}

/**
 * 순서 바꾸기 (기사 화면에서 접힌 카드 누르기 = 그곳을 다음 곳으로). 기사님이 바꾸면 그때부터 기사님 판단이다:
 * 1) 바꾼 순서를 미리 만들어 바뀐 구간을 TMAP 화물차로 잰다 (못 재면 직선 어림) → 도착 예정이 바로 정확해진다
 * 2) 그 시간으로 다시 계산해서 약속에 늦는 곳이 전보다 늘어나면 바꾸지 않고 confirm(늦는 곳 · 예상 시각)을 돌려준다.
 *    기사님이 [원하는 대로 가기]를 누르면 force 로 다시 와서 바꾸고, 사무실 알림에 '약속 놓칠 수 있음 · 기사님 판단'을 붙인다
 * 사무실 알림 '○○ 기사님 배차가 수정됐습니다'(주황)는 출발 전이면 [출발] 때 한 번, 배송 중이면 바로 (driver-core.ts).
 */
async function changeOrder(token: string, pin: string | null, mutate: (r: LinkRoute, ctx: Ctx) => void, force = false): Promise<DriverResult> {
  const head = await loadLink(token);
  if (!head) return { ok: false, error: await missing(token) };
  const expired = expiredGuard(head);
  if (expired) return { ok: false, error: expired, expired: true };
  const bad = await pinCheck(token, head.link.truck_id, pin);
  if (bad) return { ok: false, error: bad, pin: true };
  const now = Date.now();
  try {
    // 1) 미리 바꿔 보고 바뀐 구간 재기
    const sim = structuredClone(head.route);
    const before = sim.stops.map((s) => s.seq);
    mutate(sim, { now, samples: head.samples, companyName: "", companyTel: "", fx: newEffects() });
    const measured = await measureLegs(head, changedLegs(sim, before));
    // 2) 진짜로 바꾸고 다시 계산해서 약속 확인
    const r = await runOnLink(
      token,
      (l, ctx) => {
        const was = l.route.stops.map((s) => s.seq);
        const lateBefore = promiseLateMins(l.route, ctx.now, l.samples);
        mutate(l.route, ctx);
        relegs(l.route, was, (from, to) => measured.get(legKey(from, to)) ?? null);
        const rest = l.route.stops.filter(movable).map((s) => s.seq);
        const planned = (l.route.plannedOrder ?? []).filter((q) => rest.includes(q));
        if (planned.join() === rest.join()) return;
        // 약속보다 더 늦어지는 곳 (새로 늦거나, 이미 늦던 곳이 2분 넘게 더 늦어짐)
        const lateAfter = promiseLateMins(l.route, ctx.now, l.samples);
        const worse = [...lateAfter].filter(([seq, m]) => m > (lateBefore.get(seq) ?? 0) + 2).map(([seq]) => seq);
        if (!worse.length) return;
        const eta = new Map(computeRoute(l.route, ctx.now, l.samples).stops.map((s) => [s.seq, s.eta]));
        const items: LateStop[] = l.route.stops
          .filter((x) => worse.includes(x.seq))
          .map((x) => ({ apt: x.apt, promise: x.window ? windowLabel(x.window) : "-", eta: eta.get(x.seq) != null ? hhmm(eta.get(x.seq)!) : "-", lateMin: lateAfter.get(x.seq) ?? 0 }));
        if (!force) throw new LateConfirm(items);
        // 사무실 알림: '아파트 (약속 ~11:30) → 예상 11:50'
        const a = ctx.fx.alerts.at(-1);
        if (a) a.text += ` · 약속 놓칠 수 있음: ${items.map((x) => `${x.apt} (약속 ${x.promise}) → 예상 ${x.eta}`).join(", ")} · 기사님 판단으로 진행`;
      },
      expiredGuard,
    );
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    // 관리자 화면에 '바뀜' 신호 (응답 뒤에, 실패해도 괜찮음)
    after(() => pingOffice(r.loaded.link.delivery_date));
    return { ok: true, view: await viewOf(r.loaded) };
  } catch (e) {
    if (e instanceof LateConfirm) return { ok: false, error: "약속 시간에 늦어요", confirm: e.items };
    return { ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" };
  }
}

/** [도착] 위치 확인 (켜져 있을 때만). 실패해도 도착은 그대로 → null */
async function placeCheck(head: Loaded, stop: { seq: number; apt: string; addr: string }, here: unknown): Promise<string | null> {
  return checkArrival({ token: head.link.token, driverName: head.link.driver_name, truckId: head.link.truck_id }, stop, cleanHere(here)).catch((e) => {
    console.warn("[배차] 도착 위치 확인 실패", e);
    return null;
  });
}

/**
 * 위치정보 수집 동의 ([동의합니다]). 회사가 따로 받은 동의서 내용에 동의한다는 확인 버튼.
 * 그 기사님이 도착 위치 확인 켜짐이고 아직 동의 날짜가 없을 때만 오늘 날짜를 기사 관리에 넣는다.
 */
export async function driverConsent(token: string, pin: string | null): Promise<{ ok: true } | { ok: false; error: string; pin?: boolean }> {
  const g = await guardLink(token, pin);
  if (!g.ok) return g.res.ok ? { ok: false, error: "처리하지 못했습니다" } : { ok: false, error: g.res.error, pin: g.res.pin };
  try {
    await recordConsent(g.head.link.truck_id);
    return { ok: true };
  } catch {
    return { ok: false, error: "동의를 기록하지 못했습니다. 다시 눌러 주세요." };
  }
}

/** 순서를 바꾸면 약속에 늦는 곳이 생김 (기사님께 물어본다) */
class LateConfirm extends Error {
  constructor(readonly items: LateStop[]) {
    super("약속 시간에 늦어요");
  }
}

/** 링크 · 만료 · 휴대폰 뒷자리 확인 (버튼 처리 앞에 공통) */
async function guardLink(token: string, pin: string | null): Promise<{ ok: true; head: Loaded } | { ok: false; res: DriverResult }> {
  if (!TOKEN_RE.test(token)) return { ok: false, res: { ok: false, error: "없는 링크입니다" } };
  const head = await loadLink(token);
  if (!head) return { ok: false, res: { ok: false, error: await missing(token) } };
  const expired = expiredGuard(head);
  if (expired) return { ok: false, res: { ok: false, error: expired, expired: true } };
  const bad = await pinCheck(token, head.link.truck_id, pin);
  if (bad) return { ok: false, res: { ok: false, error: bad, pin: true } };
  return { ok: true, head };
}

/**
 * 도착지 사진 (피드백 6-4). 휴대폰에서 줄인 사진(form 의 file)을 올린다.
 * arrive = [📷 도착]: 사진을 올린 뒤 도착으로 기록 (사진을 찍어야 도착). 아니면 [📷 사진 더 찍기]
 */
export async function driverPhoto(token: string, seq: number, form: FormData, pin: string | null, arrive: boolean, here?: unknown): Promise<DriverResult> {
  if (!Number.isInteger(seq)) return { ok: false, error: "배송지 없음" };
  const g = await guardLink(token, pin);
  if (!g.ok) return g.res;
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "사진이 없습니다" };
  if (file.size > PHOTO_MAX_BYTES) return { ok: false, error: "사진이 너무 큽니다" };
  const stop = g.head.route.stops.find((s) => s.seq === seq);
  if (!stop) return { ok: false, error: "배송지 없음" };
  const wb = arrive ? weighBlock(g.head.route) : null;
  if (wb) return { ok: false, error: wb };
  try {
    await savePhoto(
      { token, deliveryDate: g.head.link.delivery_date, tripId: g.head.link.trip_id, driverName: g.head.link.driver_name, seq, quoteNo: stop.quoteNo, apt: stop.apt },
      new Uint8Array(await file.arrayBuffer()),
      file.type || "image/jpeg",
      arrive ? "arrive" : "extra",
    );
    const r = await runOnLink(token, (l, ctx) => arrive && handle(l.route, "arrive", seq, null, "driver", ctx), expiredGuard);
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    const away = arrive && stop.arrivedAt == null ? await placeCheck(g.head, stop, here) : null;
    // 관리자 화면에 '바뀜' 신호 (응답 뒤에, 실패해도 괜찮음)
    after(() => pingOffice(r.loaded.link.delivery_date));
    return { ok: true, view: await viewOf(r.loaded), ...(away ? { away } : {}) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "사진을 올리지 못했습니다" };
  }
}

/**
 * 관공서 운행 계근표 사진 (피드백 10번). 창고에서 싣고 계근한 뒤 찍는다. 이 사진이 있어야 출발([다 실었어요 · 계근표 사진 찍고 출발])이 된다.
 * 배송지가 아니라 운행에 붙어서 seq 0, kind 'weigh' 로 둔다.
 */
export async function driverWeighPhoto(token: string, form: FormData, pin: string | null): Promise<DriverResult> {
  const g = await guardLink(token, pin);
  if (!g.ok) return g.res;
  if (!g.head.route.gov) return { ok: false, error: "관공서 운행이 아닙니다" };
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, error: "사진이 없습니다" };
  if (file.size > PHOTO_MAX_BYTES) return { ok: false, error: "사진이 너무 큽니다" };
  try {
    await savePhoto(
      { token, deliveryDate: g.head.link.delivery_date, tripId: g.head.link.trip_id, driverName: g.head.link.driver_name, seq: 0, quoteNo: g.head.route.stops[0]?.quoteNo ?? null, apt: "계근표" },
      new Uint8Array(await file.arrayBuffer()),
      file.type || "image/jpeg",
      "weigh",
    );
    const l = await loadLink(token);
    if (!l) return { ok: false, error: await missing(token) };
    after(() => pingOffice(l.link.delivery_date));
    return { ok: true, view: await viewOf(l) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "사진을 올리지 못했습니다" };
  }
}

/** 기사님이 올린 사진 다시 보기 (그 링크의 그 곳 사진만, 1시간 쓰는 주소). 보기는 링크만 있으면 된다 */
export async function driverStopPhotos(token: string, seq: number): Promise<{ ok: true; urls: string[] } | { ok: false; error: string }> {
  if (!TOKEN_RE.test(token) || !Number.isInteger(seq)) return { ok: false, error: "없는 링크입니다" };
  const head = await loadLink(token);
  if (!head) return { ok: false, error: await missing(token) };
  if (expiredGuard(head)) return { ok: false, error: expiredGuard(head)! };
  try {
    return { ok: true, urls: (await photosOf(token, seq)).map((p) => p.url) };
  } catch {
    return { ok: false, error: "사진을 읽지 못했습니다" };
  }
}

/** 사진 없이 진행: 버튼으로 고른 이유를 남기고 사무실에 알림. arrive = 이어서 도착으로 기록 */
export async function driverNoPhoto(token: string, seq: number, reason: string, pin: string | null, arrive: boolean, here?: unknown): Promise<DriverResult> {
  if (!Number.isInteger(seq)) return { ok: false, error: "배송지 없음" };
  const g = await guardLink(token, pin);
  if (!g.ok) return g.res;
  const stop = g.head.route.stops.find((s) => s.seq === seq);
  const wb = arrive ? weighBlock(g.head.route) : null;
  if (wb) return { ok: false, error: wb };
  try {
    const r = await runOnLink(
      token,
      (l, ctx) => {
        markNoPhoto(l.route, seq, String(reason), ctx);
        if (arrive) handle(l.route, "arrive", seq, null, "driver", ctx);
      },
      expiredGuard,
    );
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    const away = arrive && stop && stop.arrivedAt == null ? await placeCheck(g.head, stop, here) : null;
    // 관리자 화면에 '바뀜' 신호 (응답 뒤에, 실패해도 괜찮음)
    after(() => pingOffice(r.loaded.link.delivery_date));
    return { ok: true, view: await viewOf(r.loaded), ...(away ? { away } : {}) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" };
  }
}

const BUTTONS: DriverButton[] = ["depart", "nav", "arrive", "leave", "fail", "pick"];

export async function driverPress(token: string, button: DriverButton, seq: number | null, reason: string | null, pin: string | null, here?: unknown): Promise<DriverResult> {
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다" };
  if (!BUTTONS.includes(button)) return { ok: false, error: "알 수 없는 버튼" };
  if (seq != null && !Number.isInteger(seq)) return { ok: false, error: "배송지 없음" };
  const head = await loadLink(token);
  if (!head) return { ok: false, error: await missing(token) };
  const expired = expiredGuard(head);
  if (expired) return { ok: false, error: expired, expired: true };
  const bad = await pinCheck(token, head.link.truck_id, pin);
  if (bad) return { ok: false, error: bad, pin: true };

  // 순서 바꿈 (접힌 카드 누르기): 다시 계산해서 정한다
  if (button === "pick") {
    if (seq == null) return { ok: false, error: "배송지 없음" };
    // reason "force" = 약속에 늦을 수 있다는 걸 알고 [원하는 대로 가기]
    return changeOrder(token, pin, (r, ctx) => handle(r, "pick", seq, null, "driver", ctx), reason === "force");
  }
  // 관공서 운행: 계근표 사진 없이 출발 · 도착 못 함
  const wb = weighBlock(head.route);
  if (wb) return { ok: false, error: wb };

  let leg: ReturnType<typeof claimLeg> = null;
  const run = (l: Loaded, ctx: Ctx) => {
    const why = reason ? String(reason).slice(0, 100) : null;
    if (button === "leave") {
      if (seq == null) throw new Error("배송지 없음");
      handle(l.route, "done", seq, null, "driver", ctx);
      const next = nextPendingSeq(l.route, seq);
      if (next != null) {
        // reason 'leave': 방금 '출발 → 다음 곳' 알림이 갔으니 '이동' 알림은 안 보낸다
        handle(l.route, "nav", next, "leave", "driver", ctx);
        leg = claimLeg(l.route, next, ctx.now);
        // 이 구간을 전에 이미 다시 받았으면 (같은 구간은 하루 1번) 그 시간으로 다음 차례 문자를 바로
        if (!leg) sendNext(l.route, next, ctx);
      }
      return;
    }
    handle(l.route, button, button === "depart" ? null : seq, why, "driver", ctx);
    if (button === "nav" && seq != null) {
      leg = claimLeg(l.route, seq, ctx.now);
      if (!leg) sendNext(l.route, seq, ctx);
    }
  };
  try {
    const r = await runOnLink(token, run, expiredGuard);
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    const claimed = leg as ReturnType<typeof claimLeg>;
    // 그 구간만 TMAP 으로 다시 받기: 응답을 먼저 보내고 뒤에서 (기사 화면은 기다리지 않고 TMAP 을 엶)
    if (claimed) after(() => refreshLeg(token, claimed).catch(() => undefined));
    const stop = button === "arrive" && seq != null ? head.route.stops.find((s) => s.seq === seq) : undefined;
    const away = stop && stop.arrivedAt == null ? await placeCheck(head, stop, here) : null;
    // 관리자 화면에 '바뀜' 신호 (응답 뒤에, 실패해도 괜찮음)
    after(() => pingOffice(r.loaded.link.delivery_date));
    return { ok: true, view: await viewOf(r.loaded), ...(away ? { away } : {}) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" };
  }
}
