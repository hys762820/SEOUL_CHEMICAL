"use server";

import { cookies } from "next/headers";
import { getAllowedUser } from "@/lib/auth/session";
import type { Channel, RecipientKind } from "@/lib/weather/types";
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
import { addRecipient, updateRecipient, type NewRecipient, type RecipientPatch } from "@/lib/weather/server/recipients";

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
export async function saveSettingsAction(raw: unknown) {
  return run((u) => saveSettingsRow(raw, u));
}
export async function saveFilterAction(f: { regionKey: string; kind: RecipientKind; issuedAt: string; sigunguOn: string[]; sigunguOff: string[]; unitOff: string[] }) {
  return run((u) => saveFilterRow(f, u));
}
export async function optoutAction(id: string, optout: boolean) {
  return run((u) => setOptout(id, optout, u));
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
/** 수신처 추가 (자동 분류) */
export async function recipientAddAction(input: NewRecipient) {
  return run(async (u) => addRecipient(input, (await cookies()).get("wx-sample")?.value === "1", u));
}
