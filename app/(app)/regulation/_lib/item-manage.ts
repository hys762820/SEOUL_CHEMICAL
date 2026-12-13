// 규제 품목 관리 공통 함수(2026-12-11, 110단계). 다른 분야에 내놓는 값(public.ts → 환경설정 톱니 › 규제)이 쓴다.
// 110단계 3번부터 규제 탭에는 편집 칸이 없다(품목 추가·알림·빼기는 환경설정에서만). previewItem·addItem 은 용도·메모까지 받는 공통 모양으로 남겨 둔다.
// - 로그인·허용 목록 확인은 부르는 쪽(규제 탭 서버 동작, 환경설정 서버 동작)이 한다. 여기서는 바꾼 사람 이메일(by)만 받는다.
// - 실제 읽기·저장(custom-items.ts·item-settings.ts·item-list.ts·broad-rematch.ts)은 deps 로 받는다(item-manage-deps.ts 가 묶음).
//   그래서 이 파일은 공용 코드(@/…)를 부르지 않아 가짜 DB·가짜 함수로 시험할 수 있다.
// - 품목 추가의 "용도"는 판단에 쓰이지 않아 받지 않는다(DB 칸은 그대로, "미확인"으로 저장). 메모도 받지 않는다(빈 글자).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { HsCandidates, ItemCandidates, NewItemInput, NewItemPreview, SaveNewItemResult } from "./custom-items";
import type { ItemSetting, SaveContext, SaveResult } from "./item-settings";
import type { ListItem } from "./item-list";

/** 실제 읽기·저장 함수 묶음(item-manage-deps.ts REAL_ITEM_DEPS) */
export type ItemManageDeps = {
  loadItemList: (db: SupabaseClient) => Promise<ListItem[]>;
  loadItemSettings: (db: SupabaseClient) => Promise<Map<number, ItemSetting>>;
  activeCodes: (item: ListItem, setting: ItemSetting | undefined) => string[];
  saveAlertsEnabled: (ctx: SaveContext, itemNo: number, enabled: boolean) => Promise<SaveResult>;
  previewNewItem: (db: SupabaseClient, input: NewItemInput) => Promise<NewItemPreview>;
  saveNewItem: (db: SupabaseClient, input: NewItemInput, by: string) => Promise<SaveNewItemResult>;
  removeItem: (db: SupabaseClient, itemNo: number, by: string) => Promise<SaveResult>;
  /** 58단계: 새 품목으로 화학 전반 줄 다시 맞추기(110단계 3번: 기록표에 고친 줄을 남김). 채운 줄 수 */
  rematch: (db: SupabaseClient, item: ListItem, by: string) => Promise<number>;
  /** 110단계 3번: 뺀 품목으로 다시 맞춘 줄 되돌리기(기록표 "화학 전반 맞추기"). 되돌린 줄 수 */
  undoRematch: (db: SupabaseClient, itemNo: number) => Promise<number>;
  /** 110단계 3번: 품목별 마지막 변경(기록표의 가장 최근 줄) */
  loadLastChanges: (db: SupabaseClient) => Promise<Map<number, { at: string; by: string }>>;
  searchItemCandidates: (name: string) => Promise<ItemCandidates>;
  searchHs6Candidates: (hs6: string) => Promise<HsCandidates>;
};

/** 다른 분야(환경설정)에 보이는 품목 한 줄 */
export type RegulationItemView = {
  no: number;
  nameKo: string;
  cas: string;
  /** 지금 조회하는 HS 10자리(규제 탭에서 바꾼 것이 있으면 그것, 아니면 기본 후보) */
  hs10: { code: string; label: string }[];
  alertsEnabled: boolean;
  /** 추가한 품목(기본 28종이 아님) */
  custom: boolean;
  /** 뺄 수 있는지(추가한 품목만) */
  removable: boolean;
  /** 마지막으로 바꾼 시각·사람(기록표의 가장 최근 줄: 품목 추가·알림 끄기·켜기 등, 없으면 설정표, 둘 다 없으면 null) */
  changedAt: string | null;
  changedBy: string | null;
};

/** 다른 분야에서 받는 품목 추가 입력(용도·메모 없음) */
export type RegulationNewItemInput = { nameKo: string; cas: string; codes: { code: string; label: string }[] };

const toInput = (raw: RegulationNewItemInput): NewItemInput => ({
  nameKo: String(raw?.nameKo ?? ""),
  cas: String(raw?.cas ?? ""),
  codes: Array.isArray(raw?.codes) ? raw.codes.map((c) => ({ code: String(c?.code ?? ""), label: String(c?.label ?? "") })) : [],
  use: "미확인",
  note: "",
});

/** 품목 목록(기본 28종 + 켜진 추가 품목, 번호 순) */
export async function listItemsView(deps: ItemManageDeps, db: SupabaseClient): Promise<RegulationItemView[]> {
  const [items, settings, last] = await Promise.all([deps.loadItemList(db), deps.loadItemSettings(db), deps.loadLastChanges(db)]);
  return items.map((it) => {
    const s = settings.get(it.no);
    const l = last.get(it.no);
    const active = new Set(deps.activeCodes(it, s));
    const labelOf = new Map(it.hsk10.map((c) => [c.code, c.label]));
    return {
      no: it.no,
      nameKo: it.nameKo,
      cas: it.cas,
      hs10: [...active].map((code) => ({ code, label: labelOf.get(code) ?? "" })),
      alertsEnabled: s?.alertsEnabled ?? true,
      custom: it.custom,
      removable: it.custom,
      changedAt: l?.at ?? s?.updatedAt ?? null,
      changedBy: (l ? l.by : s?.updatedBy) || null,
    };
  });
}

/** 알림 받기 켜기·끄기(없는 품목이면 거절). 설정표 + 기록표에 저장 */
export async function setItemAlerts(deps: ItemManageDeps, db: SupabaseClient, itemNo: number, enabled: boolean, by: string): Promise<SaveResult> {
  const no = Number(itemNo);
  if (!Number.isInteger(no) || no <= 0) return { ok: false, error: "잘못된 요청입니다." };
  const [settings, items] = await Promise.all([deps.loadItemSettings(db), deps.loadItemList(db)]);
  if (!items.some((it) => it.no === no)) return { ok: false, error: "없는 품목입니다." };
  return deps.saveAlertsEnabled({ db, user: by, settings, items }, no, enabled === true);
}

/** 품목 추가 미리보기(DB 쓰기 없음). 안쪽 조회 원본(근거 글자·오류 원문·_reqs)은 돌려주지 않는다 */
export async function previewItem(deps: ItemManageDeps, db: SupabaseClient, input: NewItemInput): Promise<NewItemPreview> {
  const p = await deps.previewNewItem(db, input);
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
/** 다른 분야용 미리보기(용도 "미확인"·메모 "" 고정) */
export const previewItemFor = (deps: ItemManageDeps, db: SupabaseClient, input: RegulationNewItemInput) => previewItem(deps, db, toInput(input));

/**
 * 품목 추가 저장: 다시 확인하고 품목 + 세관장확인·A·B·C 지금 기준 + 기록(saveNewItem), 저장되면 화학 전반 줄 다시 맞추기(58단계).
 * 다시 맞추기가 실패해도 품목 저장은 그대로 두고 안내만 붙인다.
 */
export async function addItem(deps: ItemManageDeps, db: SupabaseClient, input: NewItemInput, by: string): Promise<SaveNewItemResult> {
  const result = await deps.saveNewItem(db, input, by);
  if (!result.ok) return result;
  try {
    const item = (await deps.loadItemList(db)).find((it) => it.no === result.itemNo);
    if (item) {
      const n = await deps.rematch(db, item, by);
      if (n > 0) result.message += ` 화학 전반으로 남겨 둔 ${n}건에 이 품목을 관련 품목으로 채웠습니다.`;
    }
  } catch {
    result.message += " (화학 전반 줄 다시 맞추기는 하지 못했습니다. 다음 매일 확인부터 새로 맞춥니다.)";
  }
  return result;
}
/** 다른 분야용 추가(용도 "미확인"·메모 "" 고정) */
export const addItemFor = (deps: ItemManageDeps, db: SupabaseClient, input: RegulationNewItemInput, by: string) => addItem(deps, db, toInput(input), by);

/**
 * 추가 품목 빼기. 기본 28종·없는 품목은 removeItem 이 거절한다.
 * 빼고 나면 그 품목으로 다시 맞춘 화학 전반 줄을 되돌린다(110단계 3번). 되돌리기가 실패해도 빼기는 그대로 두고 안내만 붙인다.
 */
export async function removeCustomItem(deps: ItemManageDeps, db: SupabaseClient, itemNo: number, by: string): Promise<SaveResult> {
  const no = Number(itemNo);
  if (!Number.isInteger(no) || no <= 0) return { ok: false, error: "잘못된 요청입니다." };
  const result = await deps.removeItem(db, no, by);
  if (!result.ok) return result;
  try {
    // 되돌리기는 여러 번 해도 같은 결과라, 실패하면 한 번 더 해 본다
    const n = await deps.undoRematch(db, no).catch(() => deps.undoRematch(db, no));
    if (n > 0) return { ...result, message: `${result.message} 이 품목으로 채웠던 화학 전반 ${n}건을 원래대로 돌렸습니다.` };
  } catch {
    return { ...result, message: `${result.message} (화학 전반 줄 되돌리기는 하지 못했습니다.)` };
  }
  return result;
}

/** 품목 추가: 물질 이름으로 CAS·HS 후보(DB 쓰기 없음) */
export const searchCandidates = (deps: ItemManageDeps, name: string) => deps.searchItemCandidates(String(name ?? ""));
/** 품목 추가: HS 6자리 아래 10자리(DB 쓰기 없음) */
export const searchHs6 = (deps: ItemManageDeps, hs6: string) => deps.searchHs6Candidates(String(hs6 ?? ""));
