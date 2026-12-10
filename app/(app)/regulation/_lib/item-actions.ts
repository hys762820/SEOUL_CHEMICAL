"use server";

// "현재 적용 규제" 탭의 서버 동작: 알림 받기, 품목 추가(이름으로 찾기·미리보기·저장)·빼기.
// HS 10자리 바꾸기·켜기/끄기·원래대로(previewCodeAction, saveCodeAction, toggleCodeAction, resetItemCodesAction)는 없앴다(팀 결정).
// 모두 requireAllowedUser()로 로그인과 허용 목록을 먼저 확인한다. DB는 서버에서만 secret 키로 읽고 쓴다.

// 110단계(2026-12-11): 안쪽 로직은 공통 함수(item-manage.ts + 실제 함수 묶음 item-manage-deps.ts)를 쓴다. 다른 분야(환경설정)는 public.ts 로 같은 함수를 부른다.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SaveResult } from "./item-settings";
import type { HsCandidates, ItemCandidates, NewItemInput, NewItemPreview, SaveNewItemResult } from "./custom-items";
import { addItem, previewItem, removeCustomItem, searchCandidates, searchHs6, setItemAlerts } from "./item-manage";
import { REAL_ITEM_DEPS } from "./item-manage-deps";

/** 알림 받기 켜기/끄기(없는 품목이면 거절) */
export async function setItemAlertsAction(itemNo: number, enabled: boolean): Promise<SaveResult> {
  const user = await requireAllowedUser();
  const result = await setItemAlerts(REAL_ITEM_DEPS, createSupabaseAdminClient(), itemNo, enabled, user.email);
  if (result.ok) refresh();
  return result;
}

// ---- 품목 추가·빼기 (custom-items.ts) ----

/** 품목 추가 미리보기(DB 쓰기 없음). 안쪽 조회 원본은 브라우저로 보내지 않는다. */
export async function previewNewItemAction(input: NewItemInput): Promise<NewItemPreview> {
  await requireAllowedUser();
  return previewItem(REAL_ITEM_DEPS, createSupabaseAdminClient(), input);
}

/** 품목 추가 저장: 다시 확인하고 품목 + 세관장확인·A·B·C 지금 기준 + 기록, 화학 전반 줄 다시 맞추기(58단계). */
export async function saveNewItemAction(input: NewItemInput): Promise<SaveNewItemResult> {
  const user = await requireAllowedUser();
  const result = await addItem(REAL_ITEM_DEPS, createSupabaseAdminClient(), input, user.email);
  if (result.ok) refresh();
  return result;
}

/** 추가 품목 빼기. 기본 품목은 뺄 수 없다. */
export async function removeItemAction(itemNo: number): Promise<SaveResult> {
  const user = await requireAllowedUser();
  const result = await removeCustomItem(REAL_ITEM_DEPS, createSupabaseAdminClient(), itemNo, user.email);
  if (result.ok) refresh();
  return result;
}

/** 품목 추가: 물질 이름으로 찾기(DB 쓰기 없음). CAS 후보(화학물질 정보, 영문명만)와 HS 후보(관세청 HS부호·표준품명 파일, 2026-12-05 40단계). */
export async function searchItemCandidatesAction(name: string): Promise<ItemCandidates> {
  await requireAllowedUser();
  return searchCandidates(REAL_ITEM_DEPS, name);
}

/** 품목 추가: HS 6자리로 찾기(DB 쓰기 없음). 그 6자리 아래 10자리를 HS부호 전체 목록(파일)에서 꺼낸다. */
export async function searchHs6Action(hs6: string): Promise<HsCandidates> {
  await requireAllowedUser();
  return searchHs6(REAL_ITEM_DEPS, hs6);
}
