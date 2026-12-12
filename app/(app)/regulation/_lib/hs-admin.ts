// HS 목록 파일 올리기를 할 수 있는 사람(2026-12-09, 76-2b단계). 서버에서만 쓴다.
// - REGULATION_ADMIN_EMAILS(쉼표로 여러 주소, 대소문자·앞뒤 공백 무시)에 로그인 이메일이 있을 때만.
// - 배포에서 로그인이 꺼져 있으면(lib/auth isDeployBypassed, AUTH_BYPASS_DEPLOY) 누가 보는지 알 수 없어 아무도 못 올린다.
// - 로컬 개발에서 로그인을 끈 경우(isDevBypassed, AUTH_BYPASS_DEV)는 시험용으로 허용한다.
// 버튼을 보여 줄 때(public.ts getRegulationHsInfo)와 서버 동작 때(hs-upload-actions.ts) 둘 다 이 함수로 확인한다.

import { isDeployBypassed, isDevBypassed } from "@/lib/auth/dev-bypass";

export type HsUploadGate = { allowed: true } | { allowed: false; reason: string | null };

/** 관리자 이메일 목록 */
export function hsAdminEmails(): string[] {
  return (process.env.REGULATION_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * 이 사람이 HS 목록 파일을 올릴 수 있는지. reason 은 화면에 그대로 보여 줄 말(없으면 아무 말도 하지 않음, 관리자가 아닌 사람).
 */
export function hsUploadGate(email: string | null | undefined): HsUploadGate {
  if (isDeployBypassed()) return { allowed: false, reason: "로그인을 켠 뒤에 올릴 수 있습니다." };
  if (isDevBypassed()) return { allowed: true };
  const me = (email ?? "").trim().toLowerCase();
  if (me && hsAdminEmails().includes(me)) return { allowed: true };
  return { allowed: false, reason: null };
}
