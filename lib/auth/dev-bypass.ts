import type { AllowedUser } from "./session";

/**
 * 로그인을 건너뛰는 두 가지 경우.
 *
 * 1) 로컬 개발 서버 (isDevBypassed): .env.local 에 AUTH_BYPASS_DEV=true 를 넣은 사람에게만 적용된다.
 *    - 개발 서버(next dev)일 것. 빌드해서 띄운 서버와 배포 환경은 NODE_ENV 가 production 이다.
 *    - Vercel 이 아닐 것. Vercel 은 모든 환경에 VERCEL=1 을 넣는다.
 *    - AUTH_BYPASS_DEV 가 정확히 "true" 일 것.
 *    배포 환경에 AUTH_BYPASS_DEV 를 넣어도 로그인은 꺼지지 않는다.
 *
 * 2) 배포 환경 (isDeployBypassed, 2026-12-09 PM 결정): Vercel 환경 변수에 AUTH_BYPASS_DEPLOY=true 를 넣으면
 *    배포 사이트를 로그인 없이 누구나 연다. Vercel 에서만 적용되고(VERCEL=1), 값을 지우고 다시 배포하면 로그인이 다시 켜진다.
 *    AUTH_BYPASS_DEV 와 이름을 나눠, 개인 .env.local 설정이 배포에 섞여 열리는 일이 없게 했다.
 *    예약 실행 경로(/api/cron/)는 이것과 상관없이 CRON_SECRET 으로 확인한다.
 */
export function isDevBypassed(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL &&
    process.env.AUTH_BYPASS_DEV === "true"
  );
}

export function isDeployBypassed(): boolean {
  return !!process.env.VERCEL && process.env.AUTH_BYPASS_DEPLOY === "true";
}

export function isAuthBypassed(): boolean {
  return isDevBypassed() || isDeployBypassed();
}

/** 로그인을 건너뛸 때 쓰는 가짜 사용자. 실제 계정이 아니다. */
export const DEV_BYPASS_USER: AllowedUser = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "dev@localhost",
};
