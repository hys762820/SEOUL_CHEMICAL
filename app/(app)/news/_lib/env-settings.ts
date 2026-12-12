// 이 파일은 환경설정(톱니바퀴) 뉴스 탭의 품목 값을 읽어 오는 역할을 한다. (서버 전용)
// 환경설정은 민지 담당(app/(app)/settings/)이고, 다른 분야의 값은 그쪽 _lib/public.ts 로만 받는다 (AGENTS.md).
//
// 2026-12-12: 연결함. 환경설정에서 켜고 끈 품목 · 검색어 · 제외어가 뉴스 수집 · 화면 규칙(loadRules)에 그대로 쓰인다.
// 표를 못 읽으면 오류를 던지고, loadRules 가 잡아서 지금 뉴스 규칙을 그대로 쓴다.

import { getNewsSettings } from "../../settings/_lib/public";
import type { NewsSettingsProduct } from "./rules";

/** 환경설정의 뉴스 품목 최종 값. 표를 못 읽으면 오류를 던진다. */
export async function loadEnvNewsSettings(): Promise<NewsSettingsProduct[] | null> {
  return getNewsSettings();
}
