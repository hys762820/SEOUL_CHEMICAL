"use server";

// 관리자 모드(기사 카톡 링크 · 배송 알림)가 부르는 서버 작업. 모두 로그인 + 허용 목록을 먼저 확인한다.

import { headers } from "next/headers";
import { requireAllowedUser } from "@/lib/auth/session";
import { handle, kstDate, sendDayBefore } from "./_lib/driver-core";
import { company, createLink, deleteLinksOn, linkDates, linksWithQuotes, loadLink, officeState, runOnLink, sendLink, setLinkDriver } from "./_lib/driver-link-db";
import { driverLinkBase, driverPath, linkMessage, TOKEN_RE, type NewLinkInput, type OfficeState } from "./_lib/driver-view";

type Done = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" });

/** 그 날짜 링크·진행·알림·문자 기록. 30분 전 문자·늦음 경고도 여기서 확인한다 (크론 대신, 20초마다) */
/** 관리자 모드: 링크가 있는 날짜 (오늘 이후) */
export async function loadLinkDates(): Promise<{ ok: true; dates: { date: string; count: number }[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, dates: await linkDates(kstDate(Date.now())) };
  } catch (e) {
    return fail(e);
  }
}

/** 다른 곳에서 일정이 바뀐 견적번호 중 이미 기사 링크로 나간 것 */
export async function findLinkedQuotes(quoteNos: string[]): Promise<{ quoteNo: string; date: string; driver: string; tripId: string }[]> {
  await requireAllowedUser();
  const list = (Array.isArray(quoteNos) ? quoteNos : []).filter((q) => typeof q === "string" && q.length <= 40).slice(0, 500);
  try {
    return await linksWithQuotes(kstDate(Date.now()), list);
  } catch {
    return [];
  }
}

/** 관리자 모드: 그 날짜 링크를 모두 지운다 (날짜 버튼의 ✕) */
export async function removeLinksOn(date: string): Promise<{ ok: true; removed: number } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜가 올바르지 않습니다." };
  try {
    return { ok: true, removed: await deleteLinksOn(date) };
  } catch (e) {
    return fail(e);
  }
}

export async function loadOffice(date: string): Promise<{ ok: true; state: OfficeState } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜가 올바르지 않습니다." };
  try {
    return { ok: true, state: await officeState(date) };
  } catch (e) {
    return fail(e);
  }
}

export async function makeDriverLink(input: NewLinkInput, replace: boolean): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    const r = await createLink(input, user.email, replace);
    return "error" in r ? { ok: false, error: r.error } : { ok: true, token: r.token };
  } catch (e) {
    return fail(e);
  }
}

export async function changeLinkDriver(token: string, driverId: string): Promise<Done> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다." };
  try {
    const bad = await setLinkDriver(token, driverId);
    return bad ? { ok: false, error: bad } : { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** 사이트 주소 (요청 머리글에서) */
async function origin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** [기사에게 카톡 발송]: REAL_SEND_ENABLED 가 true 가 아니면 보내지 않고 모의 발송으로 기록 */
export async function sendLinkToDriver(token: string): Promise<{ ok: boolean; mock: boolean; message: string }> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token)) return { ok: false, mock: false, message: "없는 링크입니다." };
  try {
    const l = await loadLink(token);
    if (!l) return { ok: false, mock: false, message: "없는 링크입니다." };
    const text = linkMessage({
      company: company().name,
      driver: l.link.driver_name,
      url: `${driverLinkBase(await origin())}${driverPath(token)}`,
      deliveryDate: l.link.delivery_date,
      today: kstDate(Date.now()),
    });
    return await sendLink(token, text);
  } catch (e) {
    return { ok: false, mock: false, message: e instanceof Error ? e.message : "보내지 못했습니다" };
  }
}

/** 전화로 확인한 것을 사무실에서 대신 입력: 도착 / 출발(이 곳 완료) / 못 내림 */
export async function officePress(token: string, type: "arrive" | "leave" | "fail", seq: number, reason: string | null): Promise<Done> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token) || !Number.isInteger(seq) || !["arrive", "leave", "fail"].includes(type)) return { ok: false, error: "잘못된 입력입니다." };
  try {
    const r = await runOnLink(token, (l, ctx) => handle(l.route, type === "leave" ? "done" : type, seq, reason ? String(reason).slice(0, 100) : null, "office", ctx));
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  } catch (e) {
    return fail(e);
  }
}

/** [전날 안내] 아파트 담당자 문자 (받는 번호가 없으면 모의 기록) */
export async function sendDayBeforeMessages(token: string): Promise<Done> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다." };
  try {
    const r = await runOnLink(token, (l, ctx) => sendDayBefore(l.route, ctx));
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  } catch (e) {
    return fail(e);
  }
}
