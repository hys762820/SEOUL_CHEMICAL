// 품목 설정(regulation_item_settings): 품목마다 지금 조회할 HS 10자리와 알림 받기.
// 줄이 없거나 code_slots가 null이면 items.ts 기본값 그대로다. 설정 표가 비어 있으면 예전과 100% 같게 동작한다.
//
// code_slots: items.ts 후보 코드마다 { default: 원래 코드, code: 지금 코드, enabled: 켜짐 }.
// 코드를 바꾸면(저장 순간) 새 코드를 세관장확인 API로 바로 조회해 regulation_customs_requirements에 넣고
// 빠진 코드의 줄은 is_active=false로 바꾼다("기준 다시 저장"). 이것은 규제 변경이 아니라서 regulation_changes에는 넣지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomsRequirementsAdapter } from "../_adapters/customs-requirements";
import { HS_LIST, hsIndex } from "./hs-codes";
import type { HsList } from "./hs-codes";
import type { HskCandidate, RegulationItem } from "./items";

export const SETTINGS_TABLE = "regulation_item_settings";
export const SETTING_LOG_TABLE = "regulation_item_setting_log";

export type CodeSlot = { default: string; code: string; enabled: boolean };

export type ItemSetting = {
  itemNo: number;
  alertsEnabled: boolean;
  codeSlots: CodeSlot[] | null;
  updatedAt: string;
  updatedBy: string;
};

export type SettingAction = "코드 변경" | "코드 켜기" | "코드 끄기" | "알림 끄기" | "알림 켜기" | "원래대로" | "품목 추가" | "품목 빼기";

export type SettingLogRow = {
  id: number;
  changedAt: string;
  changedBy: string;
  itemNo: number;
  action: SettingAction;
  beforeValue: string | null;
  afterValue: string | null;
};

// ---- 읽기 ----

export async function loadItemSettings(db: SupabaseClient): Promise<Map<number, ItemSetting>> {
  const { data, error } = await db
    .from(SETTINGS_TABLE)
    .select("item_no, alerts_enabled, code_slots, updated_at, updated_by");
  if (error) throw new Error(`품목 설정 읽기 실패: ${error.message}`);
  return new Map(
    (data ?? []).map((r) => [
      Number(r.item_no),
      {
        itemNo: Number(r.item_no),
        alertsEnabled: r.alerts_enabled !== false,
        codeSlots: Array.isArray(r.code_slots) ? (r.code_slots as CodeSlot[]) : null,
        updatedAt: String(r.updated_at),
        updatedBy: String(r.updated_by ?? ""),
      },
    ]),
  );
}

export async function loadSettingLog(db: SupabaseClient, itemNos: number[], perItem = 5): Promise<Map<number, SettingLogRow[]>> {
  const out = new Map<number, SettingLogRow[]>();
  if (itemNos.length === 0) return out;
  const { data, error } = await db
    .from(SETTING_LOG_TABLE)
    .select("id, changed_at, changed_by, item_no, action, before_value, after_value")
    .in("item_no", itemNos)
    .order("changed_at", { ascending: false })
    .limit(perItem * itemNos.length);
  if (error) throw new Error(`품목 설정 기록 읽기 실패: ${error.message}`);
  for (const r of data ?? []) {
    const list = out.get(Number(r.item_no)) ?? [];
    if (list.length >= perItem) continue;
    list.push({
      id: Number(r.id),
      changedAt: String(r.changed_at),
      changedBy: String(r.changed_by ?? ""),
      itemNo: Number(r.item_no),
      action: r.action as SettingAction,
      beforeValue: r.before_value == null ? null : String(r.before_value),
      afterValue: r.after_value == null ? null : String(r.after_value),
    });
    out.set(Number(r.item_no), list);
  }
  return out;
}

// ---- 지금 조회할 코드 ----

/** items.ts 기본 후보를 slot 모양으로. */
export function defaultSlots(item: RegulationItem): CodeSlot[] {
  return item.hsk10.map((h) => ({ default: h.code, code: h.code, enabled: true }));
}

/** 품목의 후보 slot(설정이 없거나 모양이 안 맞으면 기본값). items.ts 후보 순서를 따른다. */
export function slotsFor(item: RegulationItem, setting: ItemSetting | undefined): CodeSlot[] {
  const saved = setting?.codeSlots;
  if (!saved) return defaultSlots(item);
  return item.hsk10.map((h) => {
    const s = saved.find((x) => x.default === h.code);
    return s && /^\d{10}$/.test(s.code) ? { default: h.code, code: s.code, enabled: s.enabled !== false } : { default: h.code, code: h.code, enabled: true };
  });
}

/** 지금 조회할 코드(켜진 slot의 지금 코드). */
export function activeCodes(item: RegulationItem, setting: ItemSetting | undefined): string[] {
  return [...new Set(slotsFor(item, setting).filter((s) => s.enabled).map((s) => s.code))];
}

/** 조회에 넘길 품목 목록: hsk10을 "지금 조회할 코드"로 바꾼 것. 설정이 없으면 items.ts 그대로(같은 객체). */
export function itemsForLookup(settings: Map<number, ItemSetting>, items: readonly RegulationItem[]): RegulationItem[] {
  return items.map((item) => {
    const setting = settings.get(item.no);
    if (!setting?.codeSlots) return item;
    const labels = new Map(item.hsk10.map((h) => [h.code, h.label]));
    const hsk10: HskCandidate[] = slotsFor(item, setting)
      .filter((s) => s.enabled)
      .map((s) => ({ code: s.code, label: s.code === s.default ? (labels.get(s.default) ?? "") : `바꾼 코드 (원래 ${s.default})` }));
    return { ...item, hsk10 };
  });
}

/** 알림 꺼진 품목 번호. */
export function alertsOffItemNos(settings: Map<number, ItemSetting>): Set<number> {
  return new Set([...settings.values()].filter((s) => !s.alertsEnabled).map((s) => s.itemNo));
}

/**
 * 지금 조회할 코드 중 HS 목록(hs-codes.json)에 없는 것. 알림 꺼진 품목도 포함한다.
 * 파일은 품목들의 앞 6자리 아래 코드만 담는다. 파일에 그 6자리가 하나도 없으면(파일을 만든 뒤 더한 품목) 파일로는 판단하지 않고
 * 매일 HS 점검(UNI-PASS, hs-check.ts)에 맡긴다. 기본 28종은 모두 파일에 있어 결과가 같다.
 */
export function hsCodeIssues(
  settings: Map<number, ItemSetting>,
  items: readonly RegulationItem[],
  list?: HsList,
): { itemNo: number; nameKo: string; code: string }[] {
  const index = hsIndex(list);
  const covered = new Set((list ?? HS_LIST).rows.map((r) => r.hs6));
  const out: { itemNo: number; nameKo: string; code: string }[] = [];
  for (const item of items) {
    for (const code of activeCodes(item, settings.get(item.no))) {
      if (!covered.has(code.slice(0, 6))) continue;
      if (!index.has(code)) out.push({ itemNo: item.no, nameKo: item.nameKo, code });
    }
  }
  return out;
}

// ---- 저장 ----

export type SaveResult = { ok: true; message: string } | { ok: false; error: string };

export type SaveContext = {
  db: SupabaseClient;
  customs: CustomsRequirementsAdapter;
  user: string; // 바꾼 사람 메일
  settings: Map<number, ItemSetting>; // 지금 설정 전체(다른 품목이 같은 코드를 쓰는지 볼 때 씀)
  items: readonly RegulationItem[]; // 지금 품목 목록(item-list.ts loadItemList)
};

/**
 * 품목의 code_slots를 바꿔 저장한다(코드 변경·코드 켜기/끄기·원래대로).
 * 1) 새로 조회할 코드를 세관장확인 API로 먼저 조회한다. 하나라도 실패하면 아무것도 저장하지 않는다.
 * 2) 새 코드의 요건을 regulation_customs_requirements에 넣고(있으면 다시 살림), 빠진 코드의 줄은 is_active=false.
 * 3) 설정 표 저장, 기록 표에 한 줄. regulation_changes에는 넣지 않는다.
 */
export async function saveCodeSlots(
  ctx: SaveContext,
  itemNo: number,
  nextSlots: CodeSlot[] | null,
  action: SettingAction,
  beforeText: string,
  afterText: string,
): Promise<SaveResult> {
  const item = ctx.items.find((it) => it.no === itemNo);
  if (!item) return { ok: false, error: "없는 품목입니다." };
  const current = ctx.settings.get(itemNo);

  const next = nextSlots ? slotsFor(item, { ...(current ?? emptySetting(itemNo)), codeSlots: nextSlots }) : defaultSlots(item);
  const nextActive = [...new Set(next.filter((s) => s.enabled).map((s) => s.code))];
  if (nextActive.length === 0) return { ok: false, error: "후보 코드를 모두 끌 수는 없습니다. 최소 1개는 켜 두세요." };
  if (new Set(next.map((s) => s.code)).size !== next.length) {
    return { ok: false, error: "같은 품목 안에서 같은 코드를 두 번 쓸 수 없습니다." };
  }
  const index = hsIndex();
  for (const s of next) {
    if (s.code.slice(0, 6) !== s.default.slice(0, 6)) return { ok: false, error: `앞 6자리는 바꿀 수 없습니다: ${s.code}` };
    if (s.code !== s.default && !index.has(s.code)) return { ok: false, error: `HS 목록에 없는 코드입니다: ${s.code}` };
  }

  const prevActive = activeCodes(item, current);
  const added = nextActive.filter((c) => !prevActive.includes(c));
  const removed = prevActive.filter((c) => !nextActive.includes(c));

  // 1) 새 코드 조회 (실패하면 저장하지 않는다)
  const fetched = new Map<string, Awaited<ReturnType<CustomsRequirementsAdapter["getRequirements"]>>>();
  for (const code of added) {
    try {
      fetched.set(code, await ctx.customs.getRequirements(code));
    } catch (e) {
      return { ok: false, error: `세관장확인 조회에 실패해 저장하지 않았습니다 (${code}): ${e instanceof Error ? e.message : e}` };
    }
  }

  // 2) 기준 다시 저장
  const now = new Date().toISOString();
  for (const [code, reqs] of fetched) {
    if (reqs.length === 0) continue;
    const rows = reqs.map((r) => ({
      hs_code: code,
      law_code: r.lawCode,
      law_name: r.lawName,
      agency_code: r.agencyCode,
      agency_name: r.agencyName,
      document_name: r.documentName,
      start_date: r.startDate,
      last_seen_at: now,
      is_active: true,
    }));
    const { error } = await ctx.db
      .from("regulation_customs_requirements")
      .upsert(rows, { onConflict: "hs_code,law_code,agency_code,document_name" });
    if (error) return { ok: false, error: `세관장확인 기준 저장 실패: ${error.message}` };
  }
  // 다른 품목이 아직 쓰는 코드는 끄지 않는다.
  const otherActive = new Set(
    ctx.items.filter((it) => it.no !== itemNo).flatMap((it) => activeCodes(it, ctx.settings.get(it.no))),
  );
  const toDeactivate = removed.filter((c) => !otherActive.has(c));
  if (toDeactivate.length > 0) {
    const { error } = await ctx.db
      .from("regulation_customs_requirements")
      .update({ is_active: false })
      .in("hs_code", toDeactivate)
      .eq("is_active", true);
    if (error) return { ok: false, error: `빠진 코드 정리 실패: ${error.message}` };
  }

  // 3) 설정·기록
  const isDefault = !nextSlots || next.every((s) => s.enabled && s.code === s.default);
  const saveError = await writeSetting(ctx, itemNo, {
    alertsEnabled: current?.alertsEnabled ?? true,
    codeSlots: isDefault ? null : next,
  });
  if (saveError) return { ok: false, error: saveError };
  await writeLog(ctx, itemNo, action, beforeText, afterText);

  const parts = [
    added.length ? `새로 조회한 코드 ${added.map((c) => `${c}(요건 ${fetched.get(c)?.length ?? 0}건)`).join(", ")}` : "",
    toDeactivate.length ? `기준에서 뺀 코드 ${toDeactivate.join(", ")}` : "",
  ].filter(Boolean);
  return { ok: true, message: `저장했습니다.${parts.length ? ` ${parts.join(" / ")}` : ""}` };
}

/** 알림 받기 켜기/끄기 */
export async function saveAlertsEnabled(ctx: SaveContext, itemNo: number, enabled: boolean): Promise<SaveResult> {
  if (!ctx.items.some((it) => it.no === itemNo)) return { ok: false, error: "없는 품목입니다." };
  const current = ctx.settings.get(itemNo);
  if ((current?.alertsEnabled ?? true) === enabled) return { ok: true, message: "이미 그 상태입니다." };
  const saveError = await writeSetting(ctx, itemNo, { alertsEnabled: enabled, codeSlots: current?.codeSlots ?? null });
  if (saveError) return { ok: false, error: saveError };
  await writeLog(ctx, itemNo, enabled ? "알림 켜기" : "알림 끄기", enabled ? "꺼짐" : "켜짐", enabled ? "켜짐" : "꺼짐");
  return { ok: true, message: enabled ? "알림을 켰습니다." : "알림을 껐습니다." };
}

function emptySetting(itemNo: number): ItemSetting {
  return { itemNo, alertsEnabled: true, codeSlots: null, updatedAt: "", updatedBy: "" };
}

/** 기본값(알림 켜짐 + 코드 기본)이면 줄을 지우고, 아니면 저장한다. */
async function writeSetting(
  ctx: SaveContext,
  itemNo: number,
  v: { alertsEnabled: boolean; codeSlots: CodeSlot[] | null },
): Promise<string | null> {
  if (v.alertsEnabled && v.codeSlots === null) {
    const { error } = await ctx.db.from(SETTINGS_TABLE).delete().eq("item_no", itemNo);
    return error ? `품목 설정 저장 실패: ${error.message}` : null;
  }
  const { error } = await ctx.db.from(SETTINGS_TABLE).upsert(
    {
      item_no: itemNo,
      alerts_enabled: v.alertsEnabled,
      code_slots: v.codeSlots,
      updated_at: new Date().toISOString(),
      updated_by: ctx.user,
    },
    { onConflict: "item_no" },
  );
  return error ? `품목 설정 저장 실패: ${error.message}` : null;
}

export async function writeLog(ctx: Pick<SaveContext, "db" | "user">, itemNo: number, action: SettingAction, before: string, after: string) {
  const { error } = await ctx.db.from(SETTING_LOG_TABLE).insert({
    changed_by: ctx.user,
    item_no: itemNo,
    action,
    before_value: before,
    after_value: after,
  });
  // 기록 실패로 이미 저장한 설정을 되돌리지는 않는다. 서버 로그에만 남긴다.
  if (error) console.error(`[regulation] 품목 설정 기록 저장 실패: ${error.message}`);
}

/** 화면·기록에 쓰는 slot 글자. 예: "2501001010→2501001090, 2501009090(꺼짐)" */
export function slotsText(slots: CodeSlot[]): string {
  return slots
    .map((s) => `${s.code !== s.default ? `${s.default}→${s.code}` : s.code}${s.enabled ? "" : "(꺼짐)"}`)
    .join(", ");
}
