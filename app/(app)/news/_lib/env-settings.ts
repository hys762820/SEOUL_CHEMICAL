// 이 파일은 환경설정(톱니바퀴) 뉴스 탭의 품목 값을 읽어 오는 역할을 한다. (서버 전용)
// 환경설정은 민지 담당(app/(app)/settings/)이고, 다른 분야의 값은 그쪽 _lib/public.ts 로만 받는다 (AGENTS.md).
//
// 2026-12-10: getNewsSettings() 가 든 public.ts 는 민지 브랜치가 합쳐진 뒤에 생긴다.
// 합쳐지면 아래 함수의 본문을 다음 두 줄로 바꾼다 (맨 위에 import 도 더한다).
//   import { getNewsSettings } from "../../settings/_lib/public";
//   return getNewsSettings();
// 그전까지는 null 을 돌려주고, loadRules 는 지금 뉴스 규칙을 그대로 쓴다.

import type { NewsSettingsProduct } from "./rules";

/** 환경설정의 뉴스 품목 최종 값. 아직 연결 전이면 null. 표를 못 읽으면 오류를 던진다. */
export async function loadEnvNewsSettings(): Promise<NewsSettingsProduct[] | null> {
  return null;
}
