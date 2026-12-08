"use server";

// "현재 적용 규제" 탭의 서버 동작: 알림 받기, 품목 추가(이름으로 찾기·미리보기·저장)·빼기.
// HS 10자리 바꾸기·켜기/끄기·원래대로(previewCodeAction, saveCodeAction, toggleCodeAction, resetItemCodesAction)는 없앴다(팀 결정).
// 모두 requireAllowedUser()로 로그인과 허용 목록을 먼저 확인한다. DB는 서버에서만 secret 키로 읽고 쓴다.

import { applyBroadRematch, planBroadRematch } from "./broad-rematch";
import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadItemSettings, saveAlertsEnabled } from "./item-settings";
import type { SaveResult } from "./item-settings";
import { loadItemList } from "./item-list";
import { previewNewItem, removeItem, saveNewItem, searchHs6Candidates, searchItemCandidates } from "./custom-items";
import type { HsCandidates, ItemCandidates, NewItemInput, NewItemPreview, SaveNewItemResult } from "./custom-items";
import type { ListItem } from "./item-list";

function findItem(items: readonly ListItem[], itemNo: number) {
  const item = items.find((it) => it.no === Number(itemNo));
  if (!item) throw new Error("없는 품목입니다.");
  return item;
}

async function context() {
  const user = await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const [settings, items] = await Promise.all([loadItemSettings(db), loadItemList(db)]);
  return { db, user: user.email, settings, items };
}

/** 알림 받기 켜기/끄기 */
export async function setItemAlertsAction(itemNo: number, enabled: boolean): Promise<SaveResult> {
  const ctx = await context();
  findItem(ctx.items, itemNo);
  const result = await saveAlertsEnabled(ctx, Number(itemNo), enabled === true);
  if (result.ok) refresh();
  return result;
}

// ---- 품목 추가·빼기 (custom-items.ts) ----

/** 품목 추가 미리보기(DB 쓰기 없음). 안쪽 조회 원본은 브라우저로 보내지 않는다. */
export async function previewNewItemAction(input: NewItemInput): Promise<NewItemPreview> {
  await requireAllowedUser();
  const p = await previewNewItem(createSupabaseAdminClient(), input);
  return {
    canSave: p.canSave,
    errors: p.errors,
    input: p.input,
    hs6: p.hs6,
    revive: p.revive,
    codes: p.codes,
    candidates: p.candidates,
    chem: p.chem,
    unwatchedLaws: p.unwatchedLaws,
    // 해외 검색 이름: 근거 글자(항목 번호)·오류 원문은 브라우저로 보내지 않는다(화면은 조회 날짜만 쉬운 말로)
    overseasNames: p.overseasNames ? { ...p.overseasNames, source: "", error: "" } : null,
  };
}

/** 품목 추가 저장: 다시 확인하고 품목 + 세관장확인·A·B·C 지금 기준 + 기록. */
export async function saveNewItemAction(input: NewItemInput): Promise<SaveNewItemResult> {
  const user = await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const result = await saveNewItem(db, input, user.email);
  if (result.ok) {
    // 58단계: 화학 전반 줄(관련 품목 없이 남겨 둔 해외 문서·미국 조사·관보 화학 원료 공고)을 새 품목 이름·HS 로 다시 맞춘다(요청 없음).
    // 실패해도 품목 저장은 그대로 두고 안내만 붙인다.
    try {
      const item = (await loadItemList(db)).find((it) => it.no === result.itemNo);
      if (item) {
        const n = await applyBroadRematch(db, item, await planBroadRematch(db, item));
        if (n > 0) result.message += ` 화학 전반으로 남겨 둔 ${n}건에 이 품목을 관련 품목으로 채웠습니다.`;
      }
    } catch {
      result.message += " (화학 전반 줄 다시 맞추기는 하지 못했습니다. 다음 매일 확인부터 새로 맞춥니다.)";
    }
    refresh();
  }
  return result;
}

/** 추가 품목 빼기. 기본 품목은 뺄 수 없다. */
export async function removeItemAction(itemNo: number): Promise<SaveResult> {
  const user = await requireAllowedUser();
  const no = Number(itemNo);
  if (!Number.isInteger(no) || no <= 0) return { ok: false, error: "잘못된 요청입니다." };
  const result = await removeItem(createSupabaseAdminClient(), no, user.email);
  if (result.ok) refresh();
  return result;
}

/** 품목 추가: 물질 이름으로 찾기(DB 쓰기 없음). CAS 후보(화학물질 정보, 영문명만)와 HS 후보(관세청 HS부호·표준품명 파일, 2026-12-05 40단계). */
export async function searchItemCandidatesAction(name: string): Promise<ItemCandidates> {
  await requireAllowedUser();
  return searchItemCandidates(String(name ?? ""));
}

/** 품목 추가: HS 6자리로 찾기(DB 쓰기 없음). 그 6자리 아래 10자리를 HS부호 전체 목록(파일)에서 꺼낸다. */
export async function searchHs6Action(hs6: string): Promise<HsCandidates> {
  await requireAllowedUser();
  return searchHs6Candidates(String(hs6 ?? ""));
}
