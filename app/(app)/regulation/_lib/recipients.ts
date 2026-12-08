// 규제 알림 메일 받는 사람 (regulation_alert_recipients 표).
// 화면의 "알림 받는 사람" 탭과 알림 단계(run-check.ts)가 같이 쓴다.
// 메일 주소는 화면과 터미널(모의 발송)에만 보이고, collection_runs note와 오류 메시지에는 넣지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";

export const RECIPIENTS_TABLE = "regulation_alert_recipients";

export type Recipient = {
  id: number;
  email: string;
  label: string;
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
  const { data, error } = await db
    .from(RECIPIENTS_TABLE)
    .select("id, email, label, enabled, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`알림 받는 사람 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    email: String(r.email),
    label: String(r.label ?? ""),
    enabled: r.enabled === true,
    createdAt: String(r.created_at),
  }));
}

export type AddRecipientResult = { ok: true; email: string } | { ok: false; error: string };

/** 받는 사람 추가. 형식이 틀리거나 이미 있는 주소면 추가하지 않고 이유를 돌려준다. */
export async function addRecipient(db: SupabaseClient, rawEmail: string, rawLabel: string): Promise<AddRecipientResult> {
  const email = normalizeEmail(rawEmail);
  const label = rawLabel.trim().slice(0, 100);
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
