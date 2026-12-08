"use server";

// 기사 화면이 부르는 서버 작업. 기사는 구글 로그인을 할 수 없으므로 로그인 대신 링크 토큰으로 확인한다.
//  - 토큰: 32자 hex, DB 에 있어야 하고 배송일 밤이 지나면 만료
//  - 버튼: 기사 관리에 기사 휴대폰이 있으면 뒷자리 4자리를 매번 서버에서 맞춰 본다 (번호는 화면에 보내지 않음)
// 위치(좌표)는 받지 않는다. 버튼 종류·배송지 순서·시각만 기록한다.

import { after } from "next/server";
import { changedLegs, computeRoute, handle, hhmm, legKey, movable, newEffects, promiseLateMins, relegs, type Ctx, type EventType, type LinkRoute } from "@/app/(app)/quote/delivery/_lib/driver-core";
import { windowLabel } from "@/app/(app)/quote/delivery/_lib/time-window";
import { CANCELED_MARK, checkPin, claimLeg, driverPhone, expiredGuard, loadLink, measureLegs, nextPendingSeq, refreshLeg, replacedLink, runOnLink, type Loaded } from "@/app/(app)/quote/delivery/_lib/driver-link-db";
import { driverView, last4, TOKEN_RE, type DriverView } from "@/app/(app)/quote/delivery/_lib/driver-view";

/** 순서를 바꾸면 약속에 늦는 곳 하나 (기사 화면 경고 창) */
export type LateStop = { apt: string; promise: string; eta: string; lateMin: number };
/** confirm: 순서를 바꾸면 약속에 늦는 곳이 생겨 바꾸지 않았다 (기사님이 [그래도 가기]를 누르면 force 로 다시) */
export type DriverResult = { ok: true; view: DriverView } | { ok: false; error: string; expired?: boolean; pin?: boolean; confirm?: LateStop[] };

/** leave: 이 곳 [출발] (완료 + 다음 곳 안내) */
export type DriverButton = Exclude<EventType, "done"> | "leave";

const viewOf = async (l: Loaded): Promise<DriverView> =>
  driverView(l.route, { deliveryDate: l.link.delivery_date, pinRequired: !!last4(await driverPhone(l.link.truck_id)) }, Date.now(), l.samples);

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
  const bad = await checkPin(token, l.link.truck_id, pin);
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
  const bad = await checkPin(token, head.link.truck_id, pin);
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
        if (a) a.text += ` · ⚠ 약속 놓칠 수 있음: ${items.map((x) => `${x.apt} (약속 ${x.promise}) → 예상 ${x.eta}`).join(", ")} · 기사님 판단으로 진행`;
      },
      expiredGuard,
    );
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    return { ok: true, view: await viewOf(r.loaded) };
  } catch (e) {
    if (e instanceof LateConfirm) return { ok: false, error: "약속 시간에 늦어요", confirm: e.items };
    return { ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" };
  }
}

/** 순서를 바꾸면 약속에 늦는 곳이 생김 (기사님께 물어본다) */
class LateConfirm extends Error {
  constructor(readonly items: LateStop[]) {
    super("약속 시간에 늦어요");
  }
}

const BUTTONS: DriverButton[] = ["depart", "nav", "arrive", "leave", "fail", "pick"];

export async function driverPress(token: string, button: DriverButton, seq: number | null, reason: string | null, pin: string | null): Promise<DriverResult> {
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다" };
  if (!BUTTONS.includes(button)) return { ok: false, error: "알 수 없는 버튼" };
  if (seq != null && !Number.isInteger(seq)) return { ok: false, error: "배송지 없음" };
  const head = await loadLink(token);
  if (!head) return { ok: false, error: await missing(token) };
  const expired = expiredGuard(head);
  if (expired) return { ok: false, error: expired, expired: true };
  const bad = await checkPin(token, head.link.truck_id, pin);
  if (bad) return { ok: false, error: bad, pin: true };

  // 순서 바꿈 (접힌 카드 누르기): 다시 계산해서 정한다
  if (button === "pick") {
    if (seq == null) return { ok: false, error: "배송지 없음" };
    // reason "force" = 약속에 늦을 수 있다는 걸 알고 [원하는 대로 가기]
    return changeOrder(token, pin, (r, ctx) => handle(r, "pick", seq, null, "driver", ctx), reason === "force");
  }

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
      }
      return;
    }
    handle(l.route, button, button === "depart" ? null : seq, why, "driver", ctx);
    if (button === "nav" && seq != null) leg = claimLeg(l.route, seq, ctx.now);
  };
  try {
    const r = await runOnLink(token, run, expiredGuard);
    if (!r.ok) return { ok: false, error: r.error, expired: r.status === 410 };
    const claimed = leg as ReturnType<typeof claimLeg>;
    // 그 구간만 TMAP 으로 다시 받기: 응답을 먼저 보내고 뒤에서 (기사 화면은 기다리지 않고 TMAP 을 엶)
    if (claimed) after(() => refreshLeg(token, claimed).catch(() => undefined));
    return { ok: true, view: await viewOf(r.loaded) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" };
  }
}
