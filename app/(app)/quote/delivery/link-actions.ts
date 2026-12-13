"use server";

// 관리자 모드(기사 카톡 링크 · 배송 알림)가 부르는 서버 작업. 모두 로그인 + 허용 목록을 먼저 확인한다.

import { headers } from "next/headers";
import { requireAllowedUser } from "@/lib/auth/session";
import { dayTripTokens, ensureDayLink } from "./_lib/day-link-db";
import { photosOf } from "./_lib/photo-db";
import { modeMismatch, type DeliveryMode } from "./_lib/sample-mode";
import { finishAllByOffice, handle, isCancelled, kstDate, sendDayBefore } from "./_lib/driver-core";
import { ackPlaceAlert } from "./_lib/place-check-db";
import { optoutList, optoutUndo, type OptoutRow } from "./_lib/optout-db";
import { dispatchStatusRows, STATUS_HEADER, STATUS_NUMBER_COLS, STATUS_TIME_COLS, STATUS_TIME_OPTIONS } from "./_lib/dispatch-status";
import { readOrderLines } from "./_lib/history-db";
import type { OrderLine } from "./_lib/history";
import { readDrivers } from "./_lib/store-db";
import { cancelRoutes, company, createLink, attentionDates, historyState, linksWithQuotes, loadLink, officeState, lateMsgSetting, returnCancelledStop, runOnLink, sendLink, setKeepMonths, setLateMsgMin, setLinkDriver, unlockRoute } from "./_lib/driver-link-db";
import { driverLinkBase, driverPath, linkMessage, TOKEN_RE, type HistoryRoute, type NewLinkInput, type OfficeState } from "./_lib/driver-view";

type Done = { ok: true; notice?: string } | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : "처리하지 못했습니다" });

/** 그 날짜 링크·진행·알림·문자 기록. 30분 전 문자·늦음 경고도 여기서 확인한다 (크론 대신, 20초마다) */
/** 관리자 모드: 처리할 날짜 (보낸 노선이 있는 오늘 이후 날짜 + 확정했지만 안 보낸 노선이 남은 날짜) */
export async function loadLinkDates(): Promise<{ ok: true; dates: { date: string; sent: number; toSend: number; done: number; ended: boolean }[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, dates: await attentionDates(kstDate(Date.now())) };
  } catch (e) {
    return fail(e);
  }
}

/** 배차 이력 [엑셀 내려받기]: 화면에서 거른 줄 그대로 .xlsx (base64). 사진은 '사진 n장' 글자만 */
export async function historyExcel(rows: (string | number)[][], header: string[]): Promise<{ ok: true; base64: string } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!Array.isArray(rows) || !Array.isArray(header) || rows.length > 20000 || header.length > 30) return { ok: false, error: "잘못된 입력입니다." };
  try {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("배차 이력");
    ws.addRow(header.map((h) => String(h).slice(0, 40)));
    ws.getRow(1).font = { bold: true };
    for (const r of rows) ws.addRow(r.map((c) => (typeof c === "number" ? c : String(c ?? "").slice(0, 300))));
    ws.columns.forEach((c, i) => (c.width = [12, 12, 24, 10, 6, 14, 28, 10, 8, 8, 30, 16, 12][i] ?? 14));
    // 금액 칸 (운반비): 천 단위 쉼표
    header.forEach((h, i) => String(h).includes("운반비") && (ws.getColumn(i + 1).numFmt = "#,##0"));
    ws.views = [{ state: "frozen", ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    return { ok: true, base64: Buffer.from(buf as ArrayBuffer).toString("base64") };
  } catch (e) {
    return fail(e);
  }
}

/** 관리자 모드 [배차 이력] [배차 현황 엑셀]: 회사 배차 현황 양식 칸으로 (keys = 화면에 보이는 줄 'token|seq') */
export async function dispatchStatusExcel(keys: string[], sample = false): Promise<{ ok: true; base64: string } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!Array.isArray(keys) || keys.length > 20000 || keys.some((k) => typeof k !== "string" || k.length > 120)) return { ok: false, error: "잘못된 입력입니다." };
  try {
    const want = new Set(keys);
    const [{ routes }, orders, drivers] = await Promise.all([historyState(sample === true), readOrderLines().catch(() => [] as OrderLine[]), readDrivers()]);
    const picked = routes
      .map((r) => ({ ...r, stops: r.stops.filter((s) => want.has(`${r.token}|${s.seq}`)) }))
      .filter((r) => r.stops.length);
    const byQuote = new Map(orders.map((o) => [String(o.quote_no).trim(), o]));
    const plate = new Map(drivers.map((d) => [d.id, d.vehicleNo ?? ""]));
    const rows = dispatchStatusRows(picked, (q) => byQuote.get(q.trim()), (id) => plate.get(id));
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("배차 현황");
    ws.addRow([...STATUS_HEADER]);
    ws.getRow(1).font = { bold: true };
    // 긴 제목은 칸 안에서 줄바꿈
    ws.getRow(1).alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    ws.getRow(1).height = 32;
    for (const r of rows) ws.addRow(r);
    // 납품희망 칸: 시각을 목록에서 고른다 (회사 양식처럼 ▼). 빈 줄 20개까지
    const last = rows.length + 21;
    STATUS_HEADER.forEach((h, i) => {
      if (!STATUS_TIME_COLS.includes(h)) return;
      for (let row = 2; row <= last; row++) {
        ws.getCell(row, i + 1).dataValidation = { type: "list", allowBlank: true, formulae: [`"${STATUS_TIME_OPTIONS.join(",")}"`] };
      }
    });
    ws.columns.forEach((c, i) => (c.width = [12, 11, 28, 14, 34, 12, 10, 8, 12, 18, 6, 6, 8, 12, 10, 11, 12, 12, 10][i] ?? 12));
    STATUS_HEADER.forEach((h, i) => STATUS_NUMBER_COLS.includes(h) && (ws.getColumn(i + 1).numFmt = "#,##0"));
    ws.views = [{ state: "frozen", ySplit: 1 }];
    const buf = await wb.xlsx.writeBuffer();
    return { ok: true, base64: Buffer.from(buf as ArrayBuffer).toString("base64") };
  } catch (e) {
    return fail(e);
  }
}

/**
 * 관리자 모드 · 배송 완료: 배송지 하나의 도착지 사진 (잠깐 쓰는 주소).
 * lines: 사진 아래 띄울 글자 (어디 · 주소 · 날짜 시각 · 기사님). 사진 파일에는 넣지 않아서 내려받으면 사진만 (2026-12-11)
 */
export async function loadStopPhotos(token: string, seq: number): Promise<{ ok: true; photos: { url: string; at: number; kind: string; lines: string[] }[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token) || !Number.isInteger(seq)) return { ok: false, error: "잘못된 입력입니다." };
  try {
    const [photos, l] = await Promise.all([photosOf(token, seq, true), loadLink(token)]);
    const when = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const at = (ms: number) => {
      const p = Object.fromEntries(when.formatToParts(ms).map((x) => [x.type, x.value]));
      return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
    };
    return {
      ok: true,
      photos: photos.map((p) => {
        const st = l?.route.stops.find((s) => s.seq === p.seq);
        const head = p.seq === 0 ? ["계근표", l?.route.depotName ?? ""] : [st?.apt ?? "", st?.addr ?? ""];
        return { url: p.url, at: p.at, kind: p.kind, lines: [...head, `${at(p.at)} · ${p.driver} 기사님`].filter(Boolean) };
      }),
    };
  } catch (e) {
    return fail(e);
  }
}

/** 관리자 모드 [확정 풀기]: 보내지 않을 노선의 배차 확정을 푼다 (같은 기사의 뒤 노선도) */
export async function unlockSentless(date: string, truckId: string, tripNo: number): Promise<{ ok: true; removed: number } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof truckId !== "string" || !truckId || truckId.length > 80 || !Number.isInteger(tripNo)) return { ok: false, error: "잘못된 입력입니다." };
  try {
    return { ok: true, removed: await unlockRoute(date, truckId, tripNo) };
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

/** 관리자 모드: 도착 위치가 주소와 먼 빨간 알림 [확인] */
export async function ackPlaceCheck(id: number): Promise<Done> {
  const user = await requireAllowedUser();
  try {
    await ackPlaceAlert(Number(id), user.email ?? "");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** 관리자 모드 [배송 완료]: 날짜별 완료 기록 (보관 기한이 지난 것은 이때 지운다) */
export async function loadDeliveryHistory(sample = false): Promise<{ ok: true; keepMonths: number; routes: HistoryRoute[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, ...(await historyState(sample === true)) };
  } catch (e) {
    return fail(e);
  }
}

/** 관리자 모드 [배송 완료]: 기록 보관 기한 (3·6·12·36개월) */
export async function saveHistoryKeep(months: number): Promise<Done> {
  const user = await requireAllowedUser();
  try {
    await setKeepMonths(Number(months), user.email ?? "");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function loadOffice(date: string, sample = false): Promise<{ ok: true; state: OfficeState } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜가 올바르지 않습니다." };
  try {
    // sample: [임시] 관리자 모드 [샘플] 칸 (🎲 샘플 시험 기사만)
    return { ok: true, state: await officeState(date, sample === true) };
  } catch (e) {
    return fail(e);
  }
}

export async function makeDriverLink(input: NewLinkInput, replace: boolean, mode?: DeliveryMode): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, error: wrong };
    const r = await createLink(input, user.email, replace);
    return "error" in r ? { ok: false, error: r.error } : { ok: true, token: r.token };
  } catch (e) {
    return fail(e);
  }
}

/** 기사 하루 링크 (없으면 만든다). 카톡엔 이것 하나만 보낸다 */
export async function makeDayLink(date: string, truckId: string): Promise<{ ok: true; token: string; created: boolean } | { ok: false; error: string }> {
  const user = await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜가 올바르지 않습니다." };
  try {
    return { ok: true, ...(await ensureDayLink(date, truckId, user.email)) };
  } catch (e) {
    return fail(e);
  }
}

/**
 * [모든 기사님께 카톡 보내기]: 기사 한 명에게 하루 링크를 보낸다 (노선 링크는 화면이 먼저 만든다).
 * REAL_SEND_ENABLED 가 true 가 아니면 보내지 않고 모의 발송으로 기록만 한다. 기록은 그 기사의 첫 노선에 남긴다.
 */
export async function sendDayLink(date: string, truckId: string, mode?: DeliveryMode): Promise<{ ok: boolean; mock: boolean; message: string }> {
  const user = await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof truckId !== "string" || !truckId || truckId.length > 80) return { ok: false, mock: false, message: "잘못된 입력입니다." };
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, mock: false, message: wrong };
    const tokens = await dayTripTokens(date, truckId);
    if (!tokens.length) return { ok: false, mock: false, message: "보낼 운행 링크가 없습니다." };
    const day = await ensureDayLink(date, truckId, user.email);
    const first = await loadLink(tokens[0]);
    if (!first) return { ok: false, mock: false, message: "없는 링크입니다." };
    const text = linkMessage({
      company: company().name,
      driver: first.link.driver_name,
      url: `${driverLinkBase(await origin())}${driverPath(day.token)}`,
      deliveryDate: date,
      today: kstDate(Date.now()),
    });
    return await sendLink(tokens[0], text);
  } catch (e) {
    return { ok: false, mock: false, message: e instanceof Error ? e.message : "보내지 못했습니다" };
  }
}

/** [확정 목록] 확정 취소 (기사를 주면 그 기사만). 출발한 노선은 남긴다. 배송일은 그대로 */
export async function cancelConfirmed(
  date: string,
  truckId: string | null,
  mode?: DeliveryMode,
  /** 이 운행부터 (같은 기사의 뒤 운행도 같이). 없으면 그 기사 전부 */
  fromTrip?: number,
): Promise<{ ok: true; canceled: number; kept: string[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (truckId !== null && (typeof truckId !== "string" || !truckId || truckId.length > 80))) return { ok: false, error: "잘못된 입력입니다." };
  if (fromTrip != null && (!Number.isInteger(fromTrip) || fromTrip < 1 || fromTrip > 20 || !truckId)) return { ok: false, error: "잘못된 입력입니다." };
  try {
    const wrong = await modeMismatch(mode);
    if (wrong) return { ok: false, error: wrong };
    return { ok: true, ...(await cancelRoutes(date, truckId, fromTrip)) };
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
    if (!r.ok) return { ok: false, error: r.error };
    // [빼기]: 뺀 곳을 대기 목록으로 돌려놓는다 (배차 이력의 '빠짐' 기록은 그대로)
    if (type === "fail" && isCancelled(reason) && r.loaded.route.stops.some((s) => s.seq === seq && isCancelled(s.failReason))) {
      const back = await returnCancelledStop(token, seq).catch((e) => {
        console.error("[배차] 뺀 곳 대기 목록으로 돌리기 실패", e);
        return null;
      });
      if (!back) return { ok: true, notice: "뺐습니다. 대기 목록으로는 돌리지 못했습니다. 배차 화면에서 배송일을 직접 지워 주세요." };
      if (!back.returned) return { ok: true, notice: "뺐습니다. 같은 날 다른 운행에도 실린 곳이라 배송일은 그대로 두었습니다." };
    }
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** [다 끝남으로 처리]: 시간이 지났는데 버튼 기록이 없는 노선의 남은 곳을 모두 완료로 */
export async function officeFinishAll(token: string): Promise<Done> {
  await requireAllowedUser();
  if (!TOKEN_RE.test(token)) return { ok: false, error: "없는 링크입니다." };
  try {
    const r = await runOnLink(token, (l, ctx) => finishAllByOffice(l.route, ctx));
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

/** 운영 관리 '문자 수신거부' 목록 */
export async function loadOptouts(): Promise<{ ok: true; rows: OptoutRow[] } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, rows: await optoutList() };
  } catch (e) {
    return fail(e);
  }
}

/** 운영 관리 '지연 안내 기준' (분) */
export async function loadLateMsgMin(): Promise<{ ok: true; min: number } | { ok: false; error: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, min: await lateMsgSetting() };
  } catch (e) {
    return fail(e);
  }
}

export async function saveLateMsgMin(min: number): Promise<Done> {
  const user = await requireAllowedUser();
  try {
    await setLateMsgMin(Number(min), user.email ?? "");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** 운영 관리 [다시 받기]: 수신거부를 푼다 */
export async function undoOptout(code: string): Promise<Done> {
  await requireAllowedUser();
  try {
    await optoutUndo(String(code));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
