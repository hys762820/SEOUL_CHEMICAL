"use server";

import { cookies } from "next/headers";
import { getAllowedUser } from "@/lib/auth/session";
import { issuedLabel } from "@/lib/weather/forecast";
import type { Rules } from "@/lib/weather/settings";
import { loadSettings, loadWeatherState } from "@/lib/weather/server/data";
import type { AlertRow, Channel, RecipientKind } from "@/lib/weather/types";
import {
  ackAlerts,
  approveJob,
  cancelJobs,
  editJob,
  resendFailed,
  saveFilterRow,
  saveSettingsRow,
  setOptout,
  type ApproveInput,
  type Result,
} from "@/lib/weather/server/jobs";
import { addRecipient, deleteRecipient, updateRecipient, type NewRecipient, type RecipientPatch } from "@/lib/weather/server/recipients";
import { mailEnv, sendMails } from "@/lib/adapters/sender/mail";

// 기상알림 Server Action. 모두 로그인과 허용 목록을 먼저 확인한다(직접 POST로도 부를 수 있으므로).
// 승인자·확인자는 로그인한 계정 이메일로 기록한다.

async function who(): Promise<string | null> {
  const u = await getAllowedUser();
  return u?.email ?? null;
}
const DENIED: Result = { ok: false, msg: "로그인이 필요합니다" };
async function run(fn: (user: string) => Promise<Result>): Promise<Result> {
  const user = await who();
  if (!user) return DENIED;
  try {
    return await fn(user);
  } catch (e) {
    return { ok: false, msg: `저장소 오류: ${(e as Error).message}` };
  }
}

export async function approveAction(input: ApproveInput) {
  return run((u) => approveJob(input, u));
}
export async function cancelAction(ids: number[]) {
  return run((u) => cancelJobs(ids, u));
}
export async function editAction(id: number, patch: { scheduledAt: string | null; channels: Channel[] }) {
  return run((u) => editJob(id, patch, u));
}
export async function resendAction(ids: number[]) {
  return run((u) => resendFailed(ids, u));
}
export async function ackAction(ids: number[]) {
  return run((u) => ackAlerts(ids, u));
}
/**
 * 다른 탭(시장동향·입찰·견적·배차 등)의 종 버튼이 20초마다 부른다: 이번 발표의 내부 알림 · 발표 시각 · 알림 기준.
 * 기상 화면과 같은 '샘플로 보기' 설정을 따른다. 로그인·허용 목록이 아니면 null.
 */
export async function bellAction(): Promise<{ alerts: AlertRow[]; issuedLabel: string; rules: Rules } | null> {
  if (!(await who())) return null;
  try {
    const sample = (await cookies()).get("wx-sample")?.value === "1";
    const [state, settings] = await Promise.all([loadWeatherState({ sample }), loadSettings()]);
    return { alerts: state.alerts, issuedLabel: issuedLabel(state.issuedAt), rules: settings.rules };
  } catch {
    return null;
  }
}
export async function saveSettingsAction(raw: unknown) {
  return run((u) => saveSettingsRow(raw, u));
}
export async function saveFilterAction(f: { regionKey: string; kind: RecipientKind; issuedAt: string; sigunguOn: string[]; sigunguOff: string[]; unitOff: string[] }) {
  return run((u) => saveFilterRow(f, u));
}
export async function optoutAction(id: string, optout: boolean) {
  return run((u) => setOptout(id, optout, u));
}

/**
 * 알림 설정의 '테스트 메일 보내기': 입력한 테스트 주소 한 곳에만 실제 메일 한 통 (거래처에는 보내지 않음).
 * SMTP 설정(.env.local)이 있어야 한다. 거래처 발송은 이와 별개로 REAL_SEND_ENABLED=true 일 때만 실제로 나간다.
 */
export async function testMailAction(to: string, subject: string, html: string, text: string): Promise<Result> {
  const user = await who();
  if (!user) return DENIED;
  const addr = to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return { ok: false, msg: "테스트 받는 주소를 바르게 넣으세요" };
  if (!mailEnv()) return { ok: false, msg: "메일 발송 설정이 없습니다 (.env.local 의 SMTP_HOST·SMTP_USER·SMTP_PASS)" };
  try {
    const r = await sendMails([addr], subject, html, text);
    return r.ok ? { ok: true, msg: `${addr} 로 테스트 메일을 보냈습니다` } : { ok: false, msg: `보내지 못했습니다: ${r.lastError ?? "알 수 없는 오류"}` };
  } catch (e) {
    return { ok: false, msg: `보내지 못했습니다: ${(e as Error).message}` };
  }
}

/** '샘플로 보기' 켜기·끄기 (이 브라우저에만) */
export async function setSampleModeAction(on: boolean) {
  const user = await who();
  if (!user) return DENIED;
  const c = await cookies();
  if (on) c.set("wx-sample", "1", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 12 });
  else c.delete("wx-sample");
  return { ok: true, msg: on ? "샘플 예보로 봅니다" : "기상청 예보로 봅니다" } as Result;
}

/** 수신처: 번호 고르기 · 분류 바꾸기(수동) · 지역 지정(수동) */
export async function recipientEditAction(id: string, patch: RecipientPatch) {
  return run((u) => updateRecipient(id, patch, u));
}
/** 수신처 삭제 ('삭제됨' 표시만 · 지난 발송 이력은 남음) */
export async function recipientDeleteAction(id: string) {
  return run((u) => deleteRecipient(id, u));
}
/** 수신처 추가 (자동 분류) */
export async function recipientAddAction(input: NewRecipient) {
  return run(async (u) => addRecipient(input, (await cookies()).get("wx-sample")?.value === "1", u));
}
