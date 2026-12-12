// 식품첨가물 기준(F)이 가짜 변경으로 잡히지 않는지(2026-12-12). 기준값·추가 품목은 지어낸 것
import { describe, expect, it } from "vitest";
import type { FoodSpecRow } from "../_adapters/food-additive";
import { foodFactRows, foodFacts, foodNamesOf, matchFoodRows, newFoodItemCas } from "./food-additive";
import { buildCasLookup, planTable } from "./regulation-check";
import type { ChangeSource } from "./regulation-check";

const SODA = { no: 5, nameKo: "가성소다", cas: "1310-73-2" };
const NEW = { no: 29, nameKo: "시험품목", cas: "999999-90-5" };
const spec = (productName: string, max: string) =>
  ({ productName, testItem: "납", subItem: "", spec: "", min: "", max, unit: "ppm", validFrom: "", validTo: "" }) as FoodSpecRow;
const factsOf = (rows: FoodSpecRow[], items: { no: number; nameKo: string; cas: string }[]) =>
  foodFacts(foodFactRows(matchFoodRows(rows, items), "2026-12-12"), buildCasLookup(items));
const saved = (facts: ReturnType<typeof factsOf>, isActive = true) => facts.map((f, i) => ({ ...f, dbId: i + 1, isActive }));
const none = new Set<ChangeSource>();

describe("공전 이름 차례", () => {
  it("가성소다는 수산화나트륨이 먼저, 수산화나트륨액이 뒤", () => {
    expect(foodNamesOf([SODA]).get(5)).toEqual(["가성소다", "수산화나트륨", "수산화나트륨액"]);
  });

  it("받은 줄의 차례와 상관없이 수산화나트륨이 이름 없는 줄이라, 저장된 기준과 비교해 변경이 없다", () => {
    const a = spec("수산화나트륨", "0.5");
    const b = spec("수산화나트륨액", "2.0");
    const first = factsOf([a, b], [SODA]);
    expect(first.map((f) => [f.label, f.compare.value])).toEqual([
      ["식품첨가물 기준 > 납", "0.5 ppm 이하"],
      ["식품첨가물 기준 > 수산화나트륨액 > 납", "2.0 ppm 이하"],
    ]);
    expect(planTable("regulation_chem_facts", saved(first), factsOf([b, a], [SODA]), none).changes).toEqual([]);
  });
});

describe("새로 추가한 품목의 첫 식품첨가물 결과", () => {
  const soda = factsOf([spec("수산화나트륨", "0.5")], [SODA]);
  const both = [spec("수산화나트륨", "0.5"), spec("시험품목", "1.0")];
  const fresh = factsOf(both, [SODA, NEW]);
  const LAST = "2026-12-08T00:00:00Z";
  const baseline = (addedAt: string) => {
    const cas = newFoodItemCas([{ cas: SODA.cas, custom: false }, { cas: NEW.cas, custom: true, addedAt }], LAST);
    return (f: { source: ChangeSource; keyValue: string }) => f.source === "F" && cas.has(f.keyValue);
  };

  it("지난 받기 뒤에 추가했으면 저장만 하고 변경으로 잡지 않는다", () => {
    const r = planTable("regulation_chem_facts", saved(soda), fresh, none, baseline("2026-12-12T00:00:00Z"));
    expect(r.plan.insert.map((f) => f.keyValue)).toEqual([NEW.cas]);
    expect(r.changes).toEqual([]);
  });

  it("뺐다가 되살린 품목(꺼진 줄이 있음)도 다시 켜기만 한다", () => {
    const existing = [...saved(soda), ...saved(factsOf([both[1]], [NEW]), false).map((f) => ({ ...f, dbId: 99 }))];
    const r = planTable("regulation_chem_facts", existing, fresh, none, baseline("2026-12-12T00:00:00Z"));
    expect(r.plan.reactivate.map((x) => x.dbId)).toEqual([99]);
    expect(r.changes).toEqual([]);
  });

  it("한 번 받은 뒤(추가한 날이 지난 받기보다 앞)에 새로 생긴 기준은 그대로 알린다", () => {
    const r = planTable("regulation_chem_facts", saved(soda), fresh, none, baseline("2026-12-01T00:00:00Z"));
    expect(r.changes.map((c) => [c.change_type, c.item_no])).toEqual([["추가", 29]]);
  });

  it("기본 품목은 새 기준이 생기면 늘 알린다", () => {
    const r = planTable("regulation_chem_facts", saved(soda), factsOf([spec("수산화나트륨", "0.5"), spec("수산화나트륨액", "2.0")], [SODA]), none, baseline("2026-12-12T00:00:00Z"));
    expect(r.changes.map((c) => [c.change_type, c.item_no])).toEqual([["추가", 5]]);
  });

  it("지난 받기를 모르면 추가 품목은 모두 기준으로만", () => {
    expect([...newFoodItemCas([{ cas: SODA.cas, custom: false }, { cas: NEW.cas, custom: true, addedAt: "2026-01-01T00:00:00Z" }], null)]).toEqual([NEW.cas]);
  });
});
