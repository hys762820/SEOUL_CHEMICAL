"use server";

// 환경설정 팝업의 서버 액션. 모두 로그인과 허용 목록을 먼저 확인한다.

import { requireAllowedUser } from "@/lib/auth/session";
import { loadSettings, saveToggle } from "./settings-db";
import { isKind, isTopic, type ToggleTarget, type TopicData } from "./types";

/** 팝업을 열 때 세 주제의 품목·키워드를 읽는다. */
export async function loadSettingsAction(): Promise<{ ok: true; topics: TopicData[] } | { ok: false; message: string }> {
  await requireAllowedUser();
  try {
    return { ok: true, topics: await loadSettings() };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "환경설정을 읽지 못했습니다." };
  }
}

/** 품목이나 키워드 하나를 켜거나 끈다. 지금은 환경설정 표에만 저장한다(각 탭에는 아직 반영되지 않음). */
export async function setToggleAction(target: ToggleTarget, enabled: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await requireAllowedUser();
  const valid =
    target &&
    isTopic(target.topic) &&
    isKind(target.kind) &&
    typeof target.itemKey === "string" &&
    target.itemKey.trim().length > 0 &&
    target.itemKey.length <= 100 &&
    typeof target.keyword === "string" &&
    target.keyword.length <= 200 &&
    (target.kind === "") === (target.keyword === "") &&
    typeof enabled === "boolean";
  if (!valid) return { ok: false, message: "바꿀 수 없는 요청입니다." };
  try {
    await saveToggle({ topic: target.topic, itemKey: target.itemKey, kind: target.kind, keyword: target.keyword }, enabled, user.email);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "저장하지 못했습니다." };
  }
}
