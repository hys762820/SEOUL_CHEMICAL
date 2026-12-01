"use server";

// "품목별 현재 규제" 탭의 서버 동작: 알림 받기, HS 10자리 바꾸기(미리 보기·저장), 후보 켜기/끄기, 원래대로, 품목 추가(미리보기·저장)·빼기.
// 모두 requireAllowedUser()로 로그인과 허용 목록을 먼저 확인한다. DB는 서버에서만 secret 키로 읽고 쓴다.
// 앞 6자리는 바꿀 수 없고, 같은 6자리 아래 HS 목록(hs-codes.json)에 있는 코드만 고를 수 있다.

import { refresh } from "next/cache";
import { requireAllowedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getCustomsRequirementsAdapter } from "../_adapters/customs-requirements";
import { customsApplies } from "./applicability";
import type { Applies } from "./applicability";
import { hsIndex } from "./hs-codes";
import { loadItemSettings, saveAlertsEnabled, saveCodeSlots, slotsFor, slotsText } from "./item-settings";
import type { CodeSlot, SaveResult } from "./item-settings";
import { loadItemList } from "./item-list";
import { previewNewItem, removeItem, saveNewItem } from "./custom-items";
import type { NewItemInput, NewItemPreview, SaveNewItemResult } from "./custom-items";
import type { ListItem } from "./item-list";

export type RequirementView = { lawName: string; agencyName: string; documentName: string; startDate: string; applies: Applies };

export type PreviewResult =
  | { ok: true; code: string; codeName: string; current: RequirementView[]; next: RequirementView[]; noRequirement: boolean }
  | { ok: false; error: string };

function findItem(items: readonly ListItem[], itemNo: number) {
  const item = items.find((it) => it.no === Number(itemNo));
  if (!item) throw new Error("없는 품목입니다.");
  return item;
}

/** 고른 코드가 그 후보의 앞 6자리 아래 HS 목록에 있는지. */
function checkCode(slotDefault: string, code: string): string | null {
  if (!/^\d{10}$/.test(code)) return "10자리 코드를 골라 주세요.";
  if (code.slice(0, 6) !== slotDefault.slice(0, 6)) return "앞 6자리는 바꿀 수 없습니다.";
  if (!hsIndex().has(code)) return "HS 목록에 없는 코드입니다.";
  return null;
}

async function context() {
  const user = await requireAllowedUser();
  const db = createSupabaseAdminClient();
  const [settings, items] = await Promise.all([loadItemSettings(db), loadItemList(db)]);
  return { db, user: user.email, settings, items, customs: getCustomsRequirementsAdapter() };
}

/** 알림 받기 켜기/끄기 */
export async function setItemAlertsAction(itemNo: number, enabled: boolean): Promise<SaveResult> {
  const ctx = await context();
  findItem(ctx.items, itemNo);
  const result = await saveAlertsEnabled(ctx, Number(itemNo), enabled === true);
  if (result.ok) refresh();
  return result;
}

/** 미리 보기: 지금 코드의 요건(DB 현재 상태)과 고른 코드의 요건(세관장확인 API 바로 조회)을 나란히. */
export async function previewCodeAction(itemNo: number, slotDefault: string, code: string): Promise<PreviewResult> {
  const ctx = await context();
  const item = findItem(ctx.items, itemNo);
  if (!item.hsk10.some((h) => h.code === slotDefault)) return { ok: false, error: "없는 후보입니다." };
  const bad = checkCode(slotDefault, code);
  if (bad) return { ok: false, error: bad };

  const slot = slotsFor(item, ctx.settings.get(item.no)).find((s) => s.default === slotDefault)!;
  const { data, error } = await ctx.db
    .from("regulation_customs_requirements")
    .select("law_name, agency_name, document_name, start_date")
    .eq("hs_code", slot.code)
    .eq("is_active", true);
  if (error) return { ok: false, error: "지금 요건을 읽지 못했습니다." };

  let next;
  try {
    next = await ctx.customs.getRequirements(code);
  } catch (e) {
    return { ok: false, error: `세관장확인 조회에 실패했습니다: ${e instanceof Error ? e.message : e}` };
  }
  const current: RequirementView[] = (data ?? []).map((r) => ({
    lawName: String(r.law_name),
    agencyName: String(r.agency_name),
    documentName: String(r.document_name),
    startDate: String(r.start_date ?? ""),
    applies: customsApplies(slot.code, String(r.law_name)),
  }));
  return {
    ok: true,
    code,
    codeName: hsIndex().get(code)?.nameKo ?? "",
    current,
    next: next.map((r) => ({
      lawName: r.lawName,
      agencyName: r.agencyName,
      documentName: r.documentName,
      startDate: r.startDate,
      applies: customsApplies(code, r.lawName),
    })),
    noRequirement: next.length === 0,
  };
}

/** 후보 하나를 다른 10자리로 바꿔 저장(기준 다시 저장). */
export async function saveCodeAction(itemNo: number, slotDefault: string, code: string): Promise<SaveResult> {
  const ctx = await context();
  const item = findItem(ctx.items, itemNo);
  const bad = checkCode(slotDefault, code);
  if (bad) return { ok: false, error: bad };
  const before = slotsFor(item, ctx.settings.get(item.no));
  const target = before.find((s) => s.default === slotDefault);
  if (!target) return { ok: false, error: "없는 후보입니다." };
  if (target.code === code) return { ok: false, error: "지금 코드와 같습니다." };
  const next: CodeSlot[] = before.map((s) => (s.default === slotDefault ? { ...s, code } : s));
  const result = await saveCodeSlots(ctx, item.no, next, "코드 변경", target.code, code);
  if (result.ok) refresh();
  return result;
}

/** 후보 켜기/끄기 (최소 1개는 켜 둔다). */
export async function toggleCodeAction(itemNo: number, slotDefault: string, enabled: boolean): Promise<SaveResult> {
  const ctx = await context();
  const item = findItem(ctx.items, itemNo);
  const before = slotsFor(item, ctx.settings.get(item.no));
  const target = before.find((s) => s.default === slotDefault);
  if (!target) return { ok: false, error: "없는 후보입니다." };
  if (target.enabled === enabled) return { ok: true, message: "이미 그 상태입니다." };
  const next = before.map((s) => (s.default === slotDefault ? { ...s, enabled } : s));
  const result = await saveCodeSlots(
    ctx,
    item.no,
    next,
    enabled ? "코드 켜기" : "코드 끄기",
    `${target.code} ${enabled ? "꺼짐" : "켜짐"}`,
    `${target.code} ${enabled ? "켜짐" : "꺼짐"}`,
  );
  if (result.ok) refresh();
  return result;
}

/** 원래대로: 코드를 items.ts 기본 후보로 되돌린다(알림 받기 설정은 그대로). */
export async function resetItemCodesAction(itemNo: number): Promise<SaveResult> {
  const ctx = await context();
  const item = findItem(ctx.items, itemNo);
  const before = slotsFor(item, ctx.settings.get(item.no));
  if (!ctx.settings.get(item.no)?.codeSlots) return { ok: true, message: "이미 기본값입니다." };
  const result = await saveCodeSlots(ctx, item.no, null, "원래대로", slotsText(before), item.hsk10.map((h) => h.code).join(", "));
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
  };
}

/** 품목 추가 저장: 다시 확인하고 품목 + 세관장확인·A·B·C 지금 기준 + 기록. */
export async function saveNewItemAction(input: NewItemInput): Promise<SaveNewItemResult> {
  const user = await requireAllowedUser();
  const result = await saveNewItem(createSupabaseAdminClient(), input, user.email);
  if (result.ok) refresh();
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
