// 규제 품목 관리 공통 함수 시험(110단계). 개발 DB 에 쓰지 않는다: DB 는 가짜 객체, 실제 읽기·저장 함수는 가짜 묶음(deps)으로 바꿔 끼운다.
// 실제 함수(custom-items.ts 등)는 공용 코드(@/…)를 불러 vitest 에서 직접 부를 수 없어, 규칙(없는 품목·기본 28종 거절 등)은 실제와 같은 모양으로 흉내 낸다.
import { describe, expect, it } from "vitest";
import type { NewItemInput, NewItemPreview, SaveNewItemResult } from "./custom-items";
import type { ItemSetting, SaveContext } from "./item-settings";
import type { ListItem } from "./item-list";
import { REGULATION_ITEMS } from "./items";
import { addItem, addItemFor, listItemsView, previewItemFor, removeCustomItem, searchCandidates, searchHs6, setItemAlerts, type ItemManageDeps } from "./item-manage";

const BASE: ListItem[] = REGULATION_ITEMS.slice(0, 2).map((it) => ({ ...it, custom: false }));
const CUSTOM: ListItem = { ...REGULATION_ITEMS[0], no: 101, nameKo: "시험 품목 A-1", cas: "1111-11-1", hsk10: [{ code: "2827200000", label: "시험" }], custom: true };
const DB = { fake: "db" } as never;

/** 가짜 묶음: 부른 것을 적어 두고, 실제 함수와 같은 규칙으로 답한다 */
function fakeDeps(over: Partial<ItemManageDeps> = {}) {
  const calls: { fn: string; args: unknown[] }[] = [];
  const settings = new Map<number, ItemSetting>([[2, { itemNo: 2, alertsEnabled: false, codeSlots: null, updatedAt: "2026-12-10T01:00:00Z", updatedBy: "a-1@example.invalid" }]]);
  const items = [...BASE, CUSTOM];
  const deps: ItemManageDeps = {
    loadItemList: async () => items,
    loadItemSettings: async () => settings,
    activeCodes: (item) => item.hsk10.map((c) => c.code),
    saveAlertsEnabled: async (ctx: SaveContext, itemNo, enabled) => {
      calls.push({ fn: "saveAlertsEnabled", args: [ctx.user, itemNo, enabled, ctx.items.length, ctx.db] });
      return { ok: true, message: enabled ? "알림을 켰습니다." : "알림을 껐습니다." };
    },
    previewNewItem: async (_db, input: NewItemInput) => {
      calls.push({ fn: "previewNewItem", args: [input] });
      return {
        canSave: true,
        errors: [],
        input,
        hs6: "282720",
        revive: null,
        codes: [],
        candidates: [],
        chem: { A: "", B: "", C: "", failures: [] },
        unwatchedLaws: [],
        overseasNames: { source: "근거 글자", error: "오류 원문", checkedOn: "2026-12-11" },
        _reqs: new Map(),
      } as unknown as NewItemPreview;
    },
    saveNewItem: async (_db, input, by): Promise<SaveNewItemResult> => {
      calls.push({ fn: "saveNewItem", args: [input, by] });
      return { ok: true, message: "품목을 더했습니다.", itemNo: 101, customsRows: 1, chemRows: 0, unwatchedLaws: [] };
    },
    // 실제 removeItem 과 같은 규칙: 추가 품목만 뺄 수 있다
    removeItem: async (_db, itemNo, by) => {
      calls.push({ fn: "removeItem", args: [itemNo, by] });
      return itemNo === 101 ? { ok: true, message: "품목을 뺐습니다." } : { ok: false, error: "뺄 수 있는 품목이 아닙니다(기본 품목이거나 이미 뺐습니다)." };
    },
    rematch: async (_db, item, by) => {
      calls.push({ fn: "rematch", args: [item.no, by] });
      return 2;
    },
    undoRematch: async (_db, itemNo) => {
      calls.push({ fn: "undoRematch", args: [itemNo] });
      return 0;
    },
    // 기록표 마지막 줄: 101번은 알림을 다시 켜서 설정표 줄이 없음(기록만 남음)
    loadLastChanges: async () => new Map([[101, { at: "2026-12-11T02:00:00Z", by: "a-2@example.invalid" }]]),
    searchItemCandidates: async (name) => ({ name, cas: [], hs: [] }) as never,
    searchHs6Candidates: async (hs6) => ({ hs6, codes: [] }) as never,
    ...over,
  };
  return { deps, calls };
}

describe("listItemsView(listRegulationItems)", () => {
  it("기본·추가 품목, 알림 상태, 지금 HS 10자리, 뺄 수 있는지(추가 품목만), 마지막 변경", async () => {
    const { deps } = fakeDeps();
    const rows = await listItemsView(deps, DB);
    expect(rows.map((r) => [r.no, r.alertsEnabled, r.custom, r.removable])).toEqual([
      [1, true, false, false],
      [2, false, false, false],
      [101, true, true, true],
    ]);
    expect(rows[2].hs10).toEqual([{ code: "2827200000", label: "시험" }]);
    expect([rows[1].changedAt, rows[1].changedBy]).toEqual(["2026-12-10T01:00:00Z", "a-1@example.invalid"]);
    expect([rows[0].changedAt, rows[0].changedBy]).toEqual([null, null]);
  });
  it("마지막 변경은 기록표 마지막 줄이 먼저(알림을 다시 켜 설정표 줄이 없어도 보임, 110단계 3번)", async () => {
    const { deps } = fakeDeps({
      loadLastChanges: async () =>
        new Map([
          [2, { at: "2026-12-11T03:00:00Z", by: "a-3@example.invalid" }],
          [101, { at: "2026-12-11T02:00:00Z", by: "a-2@example.invalid" }],
        ]),
    });
    const rows = await listItemsView(deps, DB);
    expect([rows[1].changedAt, rows[1].changedBy]).toEqual(["2026-12-11T03:00:00Z", "a-3@example.invalid"]);
    expect([rows[2].changedAt, rows[2].changedBy, rows[2].alertsEnabled]).toEqual(["2026-12-11T02:00:00Z", "a-2@example.invalid", true]);
  });
});

describe("setItemAlerts(setRegulationItemAlerts)", () => {
  it("있는 품목은 같은 저장(바꾼 사람·DB 그대로 넘김)", async () => {
    const { deps, calls } = fakeDeps();
    expect(await setItemAlerts(deps, DB, 2, true, "a-1@example.invalid")).toEqual({ ok: true, message: "알림을 켰습니다." });
    expect(calls).toEqual([{ fn: "saveAlertsEnabled", args: ["a-1@example.invalid", 2, true, 3, DB] }]);
  });
  it("없는 품목·잘못된 번호는 거절(저장하지 않음)", async () => {
    const { deps, calls } = fakeDeps();
    expect(await setItemAlerts(deps, DB, 999, false, "x")).toEqual({ ok: false, error: "없는 품목입니다." });
    expect(await setItemAlerts(deps, DB, -1 as number, false, "x")).toEqual({ ok: false, error: "잘못된 요청입니다." });
    expect(await setItemAlerts(deps, DB, "abc" as unknown as number, false, "x")).toEqual({ ok: false, error: "잘못된 요청입니다." });
    expect(calls).toEqual([]);
  });
});

describe("previewItemFor(previewRegulationItem)", () => {
  it("용도는 '미확인'·메모는 빈 글자로 넣고, 근거 글자·오류 원문·안쪽 원본은 돌려주지 않음", async () => {
    const { deps, calls } = fakeDeps();
    const p = await previewItemFor(deps, DB, { nameKo: "시험 품목 A-2", cas: "2222-22-2", codes: [{ code: "2827200000", label: "" }] });
    expect(calls[0].args[0]).toEqual({ nameKo: "시험 품목 A-2", cas: "2222-22-2", codes: [{ code: "2827200000", label: "" }], use: "미확인", note: "" });
    expect(p.overseasNames).toMatchObject({ source: "", error: "", checkedOn: "2026-12-11" });
    expect("_reqs" in p).toBe(false);
  });
  it("모양이 이상한 입력도 글자로 바꿔 넘긴다(막는 이유는 previewNewItem 이 정함)", async () => {
    const { deps, calls } = fakeDeps();
    await previewItemFor(deps, DB, { nameKo: undefined as never, cas: 7 as never, codes: "x" as never });
    expect(calls[0].args[0]).toEqual({ nameKo: "", cas: "7", codes: [], use: "미확인", note: "" });
  });
});

describe("addItem·addItemFor(addRegulationItem)", () => {
  it("저장되면 화학 전반 줄 다시 맞추기, 채운 수를 안내에 붙임", async () => {
    const { deps, calls } = fakeDeps();
    const r = await addItemFor(deps, DB, { nameKo: "시험 품목 A-2", cas: "2222-22-2", codes: [] }, "a-1@example.invalid");
    expect(r).toMatchObject({ ok: true, itemNo: 101, message: "품목을 더했습니다. 화학 전반으로 남겨 둔 2건에 이 품목을 관련 품목으로 채웠습니다." });
    expect(calls.map((c) => c.fn)).toEqual(["saveNewItem", "rematch"]);
    expect(calls[0].args[1]).toBe("a-1@example.invalid");
    expect(calls[1].args).toEqual([101, "a-1@example.invalid"]); // 기록표에 남길 바꾼 사람
  });
  it("다시 맞추기가 실패해도 저장은 그대로 + 안내", async () => {
    const { deps } = fakeDeps({ rematch: async () => Promise.reject(new Error("x")) });
    const r = await addItem(deps, DB, { nameKo: "a", cas: "1-1-1", codes: [], use: "미확인", note: "" }, "x");
    expect(r.ok && r.message).toContain("화학 전반 줄 다시 맞추기는 하지 못했습니다");
  });
  it("저장이 거절되면 그대로 돌려주고 다시 맞추기는 하지 않음", async () => {
    const { deps, calls } = fakeDeps({ saveNewItem: async () => ({ ok: false, error: "같은 CAS 품목이 이미 있습니다." }) });
    expect(await addItemFor(deps, DB, { nameKo: "a", cas: "1-1-1", codes: [] }, "x")).toEqual({ ok: false, error: "같은 CAS 품목이 이미 있습니다." });
    expect(calls.some((c) => c.fn === "rematch")).toBe(false);
  });
});

describe("removeCustomItem(removeRegulationItem)", () => {
  it("추가 품목은 뺌(바꾼 사람 넘김)", async () => {
    const { deps, calls } = fakeDeps();
    expect(await removeCustomItem(deps, DB, 101, "a-1@example.invalid")).toEqual({ ok: true, message: "품목을 뺐습니다." });
    expect(calls).toEqual([
      { fn: "removeItem", args: [101, "a-1@example.invalid"] },
      { fn: "undoRematch", args: [101] },
    ]);
  });
  it("빼고 나면 다시 맞춘 화학 전반 줄을 되돌리고 수를 안내에 붙임(110단계 3번)", async () => {
    const { deps } = fakeDeps({ undoRematch: async () => 3 });
    expect(await removeCustomItem(deps, DB, 101, "x")).toEqual({ ok: true, message: "품목을 뺐습니다. 이 품목으로 채웠던 화학 전반 3건을 원래대로 돌렸습니다." });
  });
  it("되돌리기가 실패해도 빼기는 그대로 + 안내", async () => {
    const { deps } = fakeDeps({ undoRematch: async () => Promise.reject(new Error("x")) });
    expect(await removeCustomItem(deps, DB, 101, "x")).toEqual({ ok: true, message: "품목을 뺐습니다. (화학 전반 줄 되돌리기는 하지 못했습니다.)" });
  });
  it("기본 28종·없는 품목은 거절, 잘못된 번호는 부르지도 않음", async () => {
    const { deps, calls } = fakeDeps();
    expect(await removeCustomItem(deps, DB, 1, "x")).toMatchObject({ ok: false });
    expect(await removeCustomItem(deps, DB, 999, "x")).toMatchObject({ ok: false });
    expect(await removeCustomItem(deps, DB, 0, "x")).toEqual({ ok: false, error: "잘못된 요청입니다." });
    expect(calls.map((c) => c.args[0])).toEqual([1, 999]);
    expect(calls.some((c) => c.fn === "undoRematch")).toBe(false); // 거절되면 되돌리기도 하지 않음
  });
});

describe("찾기(searchRegulationItemCandidates·searchRegulationHs6)", () => {
  it("글자로 바꿔 넘긴다(DB 쓰기 없음)", async () => {
    const { deps } = fakeDeps();
    expect(await searchCandidates(deps, "calcium chloride")).toMatchObject({ name: "calcium chloride" });
    expect(await searchHs6(deps, null as never)).toMatchObject({ hs6: "" });
  });
});
