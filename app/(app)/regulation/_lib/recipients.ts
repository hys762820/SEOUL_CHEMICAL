// 규제 알림 메일 받는 사람 (regulation_alert_recipients 표).
// 화면의 "알림 받는 사람" 탭과 알림 단계(run-check.ts)가 같이 쓴다.
// 메일 주소는 화면과 터미널(모의 발송)에만 보이고, collection_runs note와 오류 메시지에는 넣지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";

export const RECIPIENTS_TABLE = "regulation_alert_recipients";

/** 이름(label)·메모(memo) 글자 수 상한. 메모는 DB 제약과 같다 */
export const NAME_MAX = 100;
export const MEMO_MAX = 500;

export type Recipient = {
  id: number;
  email: string;
  label: string; // 이름(비어도 됨)
  memo: string | null; // 메모. null = 메모 칸이 아직 없는 DB(표 파일 반영 전)
  enabled: boolean;
  createdAt: string;
};

/** 앞뒤 공백을 지우고 소문자로. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** 간단한 메일 주소 형식 검사: 공백 없이 "이름@도메인.끝" 모양인지. */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function listRecipients(db: SupabaseClient): Promise<Recipient[]> {
  const read = (cols: string) => db.from(RECIPIENTS_TABLE).select(cols).order("created_at", { ascending: true }).order("id", { ascending: true });
  let { data, error } = await read("id, email, label, memo, enabled, created_at");
  // 메모 칸이 아직 없으면(표 파일 반영 전) 메모 없이
  if (error?.code === "42703") ({ data, error } = await read("id, email, label, enabled, created_at"));
  if (error) throw new Error(`알림 받는 사람 읽기 실패: ${error.message}`);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
    id: Number(r.id),
    email: String(r.email),
    label: String(r.label ?? ""),
    memo: typeof r.memo === "string" ? r.memo : null,
    enabled: r.enabled === true,
    createdAt: String(r.created_at),
  }));
}

export type AddRecipientResult = { ok: true; email: string } | { ok: false; error: string };

/** 받는 사람 추가. 형식이 틀리거나 이미 있는 주소면 추가하지 않고 이유를 돌려준다. */
export async function addRecipient(db: SupabaseClient, rawEmail: string, rawLabel: string): Promise<AddRecipientResult> {
  const email = normalizeEmail(rawEmail);
  const label = rawLabel.trim().slice(0, NAME_MAX);
  if (!email) return { ok: false, error: "메일 주소를 입력하세요." };
  if (!isValidEmail(email)) return { ok: false, error: "메일 주소 형식이 아닙니다. 예: name@example.com" };

  const { data: existing, error: readError } = await db.from(RECIPIENTS_TABLE).select("id").eq("email", email).limit(1);
  if (readError) return { ok: false, error: "저장하지 못했습니다. 잠시 뒤 다시 해 보세요." };
  if (existing && existing.length > 0) return { ok: false, error: "이미 등록된 주소입니다." };

  const { error } = await db.from(RECIPIENTS_TABLE).insert({ email, label });
  if (error) {
    // 동시에 같은 주소를 넣은 경우(유일 제약)
    if (error.code === "23505") return { ok: false, error: "이미 등록된 주소입니다." };
    return { ok: false, error: "저장하지 못했습니다. 잠시 뒤 다시 해 보세요." };
  }
  return { ok: true, email };
}

export async function setRecipientEnabled(db: SupabaseClient, id: number, enabled: boolean): Promise<void> {
  const { error } = await db.from(RECIPIENTS_TABLE).update({ enabled }).eq("id", id);
  if (error) throw new Error("받기 설정을 바꾸지 못했습니다.");
}

/** 이름·메모 저장. memo 가 null 이면(메모 칸이 없는 DB) 이름만. 길이가 넘거나 이미 지워진 사람이면 이유를 돌려준다 */
export async function saveRecipientInfo(db: SupabaseClient, id: number, rawLabel: string, rawMemo: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const label = rawLabel.trim();
  const memo = rawMemo?.trim();
  if (label.length > NAME_MAX) return { ok: false, error: `이름은 ${NAME_MAX}자까지 적을 수 있습니다.` };
  if (memo != null && memo.length > MEMO_MAX) return { ok: false, error: `메모는 ${MEMO_MAX}자까지 적을 수 있습니다.` };
  const { data, error } = await db.from(RECIPIENTS_TABLE).update(memo == null ? { label } : { label, memo }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  return data?.length ? { ok: true } : { ok: false, error: "이미 지워진 사람입니다. 화면을 새로 열어 주세요." };
}

/** 두 칸으로 나눔: 앞 절반은 왼쪽, 뒤 절반은 오른쪽(홀수면 왼쪽이 하나 더). 한 명이면 한 칸 */
export function splitColumns<T>(list: T[]): T[][] {
  const half = Math.ceil(list.length / 2);
  return list.length < 2 ? [list] : [list.slice(0, half), list.slice(half)];
}

export async function deleteRecipient(db: SupabaseClient, id: number): Promise<void> {
  const { error } = await db.from(RECIPIENTS_TABLE).delete().eq("id", id);
  if (error) throw new Error("삭제하지 못했습니다.");
}

/**
 * 알림을 보낼 주소: 표의 enabled = true 주소 + 환경 변수 주소. 소문자로 맞춰 겹치면 한 번만.
 * db가 없으면(샘플 실행) 환경 변수 주소만.
 */
export async function getAlertRecipientEmails(
  db: SupabaseClient | null,
  envEmails: string[],
): Promise<{ emails: string[]; fromTable: number; fromEnv: number; tableError?: string }> {
  const fromTable: string[] = [];
  let tableError: string | undefined;
  if (db) {
    const { data, error } = await db.from(RECIPIENTS_TABLE).select("email").eq("enabled", true).order("created_at");
    if (error) tableError = "알림 받는 사람 표를 읽지 못해 환경 변수 주소만 씁니다.";
    else fromTable.push(...(data ?? []).map((r) => normalizeEmail(String(r.email))));
  }
  const env = envEmails.map(normalizeEmail).filter(Boolean);
  const emails = [...new Set([...fromTable, ...env])];
  return { emails, fromTable: fromTable.length, fromEnv: env.length, ...(tableError ? { tableError } : {}) };
}
