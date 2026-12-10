// 규제 품목 관리 공통 함수(item-manage.ts)에 넘기는 실제 읽기·저장 함수 묶음(2026-12-11, 110단계). 서버에서만 쓴다.
// 다른 분야에 내놓는 값(public.ts)이 이 묶음을 쓴다.

import { applyBroadRematch, planBroadRematch, undoBroadRematch } from "./broad-rematch";
import { previewNewItem, removeItem, saveNewItem, searchHs6Candidates, searchItemCandidates } from "./custom-items";
import { activeCodes, loadItemSettings, loadLastChanges, saveAlertsEnabled } from "./item-settings";
import { loadItemList } from "./item-list";
import type { ItemManageDeps } from "./item-manage";

export const REAL_ITEM_DEPS: ItemManageDeps = {
  loadItemList,
  loadItemSettings,
  activeCodes,
  saveAlertsEnabled,
  previewNewItem,
  saveNewItem,
  removeItem,
  rematch: async (db, item, by) => applyBroadRematch(db, item, await planBroadRematch(db, item), by),
  undoRematch: undoBroadRematch,
  loadLastChanges,
  searchItemCandidates,
  searchHs6Candidates,
};
