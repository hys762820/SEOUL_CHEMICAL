"use server";

// 기사 화면이 부르는 서버 작업. 기사는 구글 로그인을 할 수 없으므로 로그인 대신 링크 토큰으로 확인한다.
//  - 토큰: 32자 hex, DB 에 있어야 하고 배송일 밤이 지나면 만료
//  - 버튼: 기사 관리에 기사 휴대폰이 있으면 뒷자리 4자리를 매번 서버에서 맞춰 본다 (번호는 화면에 보내지 않음)
// 위치(좌표)는 받지 않는다. 버튼 종류·배송지 순서·시각만 기록한다.

import { after } from "next/server";
import { handle, type Ctx, type EventType } from "@/app/(app)/quote/delivery/_lib/driver-core";
import { CANCELED_MARK, checkPin, claimLeg, driverPhone, expiredGuard, loadLink, nextPendingSeq, refreshLeg, replacedLink, runOnLink, type Loaded } from "@/app/(app)/quote/delivery/_lib/driver-link-db";
import { driverView, last4, TOKEN_RE, type DriverView } from "@/app/(app)/quote/delivery/_lib/driver-view";

export type DriverResult = { ok: true; view: DriverView } | { ok: false; error: string; expired?: boolean; pin?: boolean };

/** leave: 이 곳 [출발] (완료 + 다음 곳 안내) */
export type DriverButton = Exclude<EventType, "done"> | "leave";

const viewOf = async (l: Loaded): Promise<DriverView> =>
  driverView(l.route, { deliveryDate: l.link.delivery_date, pinRequired: !!last4(await driverPhone(l.link.truck_id)) }, Date.now(), l.samples);

/** 링크가 없을 때: 사무실이 노선을 바꿔 다시 보낸 링크면 "새 문자를 열어 주세요" */
async function missing(token: string): Promise<string> {
  const moved = await replacedLink(token).catch(() => null);
  if (moved?.changes === CANCELED_MARK) return "취소된 회전입니다. 사무실에 문의하세요.";
  return moved ? `회전이 바뀌었습니다 (${moved.changes}). 새로 받은 문자를 열어 주세요.` : "없는 링크입니다";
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

const BUTTONS: DriverButton[] = ["depart", "nav", "arrive", "leave", "fail"];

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

  let leg: ReturnType<typeof claimLeg> = null;
  const run = (l: Loaded, ctx: Ctx) => {
    const why = reason ? String(reason).slice(0, 100) : null;
    if (button === "leave") {
      if (seq == null) throw new Error("배송지 없음");
      handle(l.route, "done", seq, null, "driver", ctx);
      const next = nextPendingSeq(l.route, seq);
      if (next != null) {
        handle(l.route, "nav", next, null, "driver", ctx);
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
