// 품목 더하기·빼기의 저장 순서 시험. 가짜 DB(메모리)만 쓴다.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sameNameKey, storeNewItem, storeRemoval } from "./item-store";

type Row = Record<string, unknown>;
type Call = { table: string; op: string; values: Row | Row[] };

/** fail 이 true 를 돌려주는 쓰기는 영어 오류로 실패한다 */
function fakeDb(tables: Record<string, Row[]>, fail: (c: Call) => boolean = () => false) {
  return {
    from(table: string) {
      const where: ((r: Row) => boolean)[] = [];
      let op = "";
      let values: Row | Row[] = {};
      let single = false;
      const run = () => {
        if (fail({ table, op, values })) return { data: null, error: { code: "XX000", message: "connection refused" } };
        const hit = (tables[table] ?? []).filter((r) => where.every((w) => w(r)));
        let out = hit;
        if (op === "insert") tables[table].push(...(out = [{ item_no: 31, ...(values as Row) }]));
        if (op === "upsert") tables[table].push(...(out = (values as Row[]).map((v, i) => ({ id: 900 + i, ...v }))));
        if (op === "update") for (const r of hit) Object.assign(r, values);
        if (op === "delete") tables[table] = tables[table].filter((r) => !hit.includes(r));
        return single ? { data: out[0] ?? null, error: out[0] ? null : { message: "no rows" } } : { data: out, error: null };
      };
      const set = (name: string) => (v: Row | Row[] = {}) => ((op = name), (values = v), q);
      const q: Record<string, unknown> = {
        insert: set("insert"), update: set("update"), upsert: set("upsert"), delete: set("delete"), select: () => q,
        eq: (k: string, v: unknown) => (where.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (where.push((r) => v.includes(r[k])), q),
        single: () => ((single = true), q),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      };
      return q;
    },
  } as never;
}
const CUSTOMS = "regulation_customs_requirements";
const FACTS = "regulation_chem_facts";
const ITEMS = "regulation_custom_items";
const own = { codes: ["2827200000"], cas: "1111-11-1" };
const input = (reviveNo: number | null = null) => ({
  row: { name_ko: "시험 A-1", cas: "1111-11-1" }, names: {}, reviveNo, user: "a-1@example.invalid", own,
  customsRows: [{ hs_code: "2827200000", is_active: true }], chemRows: () => [{ cas: "1111-11-1", is_active: true }],
});
const empty = () => ({ [ITEMS]: [] as Row[], [CUSTOMS]: [] as Row[], [FACTS]: [] as Row[] });

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

describe("품목 더하기", () => {
  it("기준까지 저장한 뒤에 품목을 켠다", async () => {
    const t = empty();
    expect(await storeNewItem(fakeDb(t), input())).toEqual({ ok: true, itemNo: 31, chemRows: 1 });
    expect(t[ITEMS]).toMatchObject([{ item_no: 31, is_active: true }]);
  });
  it.each([
    ["화학 기준 저장", (c: Call) => c.table === FACTS && c.op === "upsert"],
    ["품목 켜기", (c: Call) => c.table === ITEMS && c.op === "update"],
  ])("%s이 실패하면 처음 상태로 되돌리고 한국어로 알린다", async (_name, fail) => {
    const t = empty();
    const r = await storeNewItem(fakeDb(t, fail), input());
    expect(r).toEqual({ ok: false, error: "품목을 저장하지 못했어요. 잠시 뒤 다시 해 주세요." });
    expect(t[ITEMS]).toEqual([]);
    expect([...t[CUSTOMS], ...t[FACTS]].some((x) => x.is_active)).toBe(false);
  });
  it("되살리다 실패하면 뺀 채로 남아 다시 할 수 있다", async () => {
    const t = { ...empty(), [ITEMS]: [{ item_no: 30, is_active: false }] as Row[] };
    expect(await storeNewItem(fakeDb(t, (c) => c.table === FACTS && c.op === "upsert"), input(30))).toMatchObject({ ok: false });
    expect(t[ITEMS]).toMatchObject([{ item_no: 30, is_active: false }]);
    expect(await storeNewItem(fakeDb(t), input(30))).toMatchObject({ ok: true, itemNo: 30 });
    expect(t[ITEMS]).toMatchObject([{ item_no: 30, is_active: true }]);
  });
});

describe("품목 빼기", () => {
  const start = () => ({
    [ITEMS]: [{ item_no: 30, is_active: true }] as Row[],
    [CUSTOMS]: [{ id: 1, hs_code: "2827200000", is_active: true }, { id: 2, hs_code: "2827200000", is_active: false }] as Row[],
    [FACTS]: [{ id: 3, cas: "1111-11-1", is_active: true }] as Row[],
  });
  it("기준과 품목을 모두 끈다", async () => {
    const t = start();
    expect(await storeRemoval(fakeDb(t), 30, own)).toEqual({ ok: true });
    expect(Object.values(t).flat().some((r) => r.is_active)).toBe(false);
  });
  it.each([
    ["화학 기준", (c: Call) => c.table === FACTS],
    ["품목", (c: Call) => c.table === ITEMS],
  ])("%s 끄기가 실패하면 원래대로 켜 두고, 다시 빼면 된다", async (_name, fail) => {
    const t = start();
    const r = await storeRemoval(fakeDb(t, fail), 30, own);
    expect(r).toEqual({ ok: false, error: "빼지 못했어요. 바뀐 것은 없습니다. 잠시 뒤 다시 해 주세요." });
    expect(t).toEqual(start());
    expect(await storeRemoval(fakeDb(t), 30, own)).toEqual({ ok: true });
  });
});

it("이름 비교는 공백·대소문자·전각을 무시한다", () => {
  expect(sameNameKey(" 염화 칼슘 cMc")).toBe(sameNameKey("염화칼슘CMC"));
  expect(sameNameKey("ＣＭＣ")).toBe("cmc");
  expect(sameNameKey("인산")).not.toBe(sameNameKey("인산염"));
});
