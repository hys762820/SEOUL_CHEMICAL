"use server";

// 고객 안내 문자 수신거부 [그만 받기]. 로그인 없이 링크 코드로만 확인한다 (코드는 번호마다 무작위).
import { optoutConfirm, OPTOUT_CODE_RE } from "@/app/(app)/quote/delivery/_lib/optout-db";

export async function confirmOptout(code: string): Promise<{ ok: boolean; error?: string }> {
  if (typeof code !== "string" || !OPTOUT_CODE_RE.test(code)) return { ok: false, error: "없는 링크입니다." };
  try {
    return (await optoutConfirm(code)) ? { ok: true } : { ok: false, error: "없는 링크입니다." };
  } catch {
    return { ok: false, error: "잠시 뒤 다시 눌러 주세요." };
  }
}
