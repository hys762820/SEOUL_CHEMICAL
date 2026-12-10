// EU 식품첨가물 DB 시험(98단계). 사이트에 요청하지 않는다: 목록은 작은 가짜 나무(가짜 code·id), DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import { displayLine, parseEufaList, parseFoodCategories, regulationOfTitle } from "../_adapters/overseas/eu-food-additives/parse";
import { createEufaSample } from "../_adapters/overseas/eu-food-additives/sample";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { eufaCategoryNames, eufaCategorySummary, eufaFullCategoriesFromNote } from "./eu-food-additives-view";
import { EUFA_RUN_SOURCE, eufaNoteWithState, euNamesFor, matchItems, normEn, runEufaCheck, shouldFetch, trackedOf, type EufaState } from "./eu-food-additives";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const MON = new Date("2026-12-13T21:30:00.000Z"); // 서울 2026-12-14(월) 06:30
const TUE = new Date("2026-12-14T21:30:00.000Z"); // 서울 12-15(화)

// 가짜 나무
let id = 1;
const v = (valueIdentifier: string, value: unknown, children: unknown[] = []) => ({ value, childrenValues: children, id: id++, lastModificationDate: "2026-01-01T00:00:00.000+00:00", valueIdentifier });
const restriction = (cat: string, type: string, val: string, comment = "", leg = "L1") =>
  v("foodCategoryRestriction", null, [v("foodCategory", null, [v("foodCategoryId", cat)]), v("restriction", null, [v("restrictionType", type), v("restrictionValue", val), v("restrictionUnit", val ? "mg/kg" : null), v("restrictionComment", comment)]), v("restrictionsSourceLegislationID", leg)]);
const item = (code: string, type: "group" | "substanceFAD", eNumber: string, name: string, conds: unknown[], memberOf: string[] = [], syn = "") =>
  v(null as never, null, [
    v("policyItemObject", null, [
      v("policyItemCode", code),
      v("policyItemSpecs", null, [v("policyItemType", type), v("displayName", name), v("identifyingName", name), v("substanceFAD", null, [v("eNumber", eNumber), v("synonyms", syn), ...memberOf.map((g) => v("memberOfFADGroup", g))])]),
      v("conditionsOfUse", null, conds),
      v("legislationWrapper", null, [v("legislation", null, [v("legislationRefId", "L1"), v("legislationTitle", "Commission Regulation (EU) 2026/9001 of 1 January 2026 amending Annex II to Regulation (EC) No 1333/2008"), v("eurlexLink", "x")])]),
    ]),
  ]);
const LIST = (naohMax = "") =>
  JSON.stringify([
    item("G1", "group", "Group I", "Group I, Additives", [restriction("100", "FAD_RT_QS", "")]),
    item("P524", "substanceFAD", "E 524", "Sodium hydroxide", [restriction("200", naohMax ? "FAD_RT_ML" : "FAD_RT_QS", naohMax, "only for pH adjustment")], ["G1"]),
    item("P500", "substanceFAD", "E 500", "Sodium carbonates", [restriction("300", "FAD_RT_QS", "")], ["G1"]),
    item("P222", "substanceFAD", "E 222", "Sodium hydrogen sulphite", [restriction("400", "FAD_RT_ML", "50")]),
    item("P451", "substanceFAD", "E 451", "Triphosphates", [restriction("500", "FAD_RT_ML", "5000")]),
    item("P576", "substanceFAD", "E 576", "Sodium gluconate", [restriction("600", "FAD_RT_QS", "")]),
    item("P261", "substanceFAD", "E 261", "Potassium acetates", [restriction("700", "FAD_RT_QS", "")]),
    item("P170", "substanceFAD", "E 170", "Calcium carbonate", [restriction("800", "FAD_RT_QS", "")]),
  ]);

function fakeDb(state: { runs?: { success: boolean; note: string; started_at: string }[]; measures?: Record<string, unknown>[]; cellar?: { doc_key: string; title: string; url: string }[] } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const measureInserts: Record<string, unknown>[] = [];
  const updates: { id: number; cols: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      let like: string | null = null;
      let src = "";
      const result = (n?: number) => {
        if (table === "collection_runs") {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
          return { data: n ? runs.slice(0, n) : runs, error: null };
        }
        if (table === "regulation_overseas_measures") return { data: state.measures ?? [], error: null };
        return { data: src === "eu-cellar" ? (state.cellar ?? []) : [], error: null };
      };
      const q = {
        select: () => q,
        eq: (c: string, val: string) => (c === "source" && (src = val), q),
        in: () => Promise.resolve(result()),
        like: (c: string, p: string) => (c === "note" && (like = p.replace(/%/g, "")), q),
        order: () => q,
        limit: (n: number) => Promise.resolve(result(n)),
        then: (res: (x: unknown) => unknown) => Promise.resolve(result()).then(res),
        insert: (rows: Record<string, unknown>[]) => ((table === "regulation_overseas_measures" ? measureInserts : inserted).push(...rows), Promise.resolve({ error: null })),
        update: (cols: Record<string, unknown>) => ({ eq: (_c: string, i: number) => (updates.push({ id: i, cols }), Promise.resolve({ error: null })) }),
      };
      return q;
    },
  };
  return { db: db as never, inserted, measureInserts, updates };
}
const CATS = { "200": "1.4 Flavoured fermented milk products", "100": "0 All categories", "300": "1.0 Dairy" };
const stateRun = (s: EufaState, started = "2026-12-06T21:30:00Z", success = true) => ({ success, note: eufaNoteWithState("주간", s), started_at: started });

describe("읽기·맞추기", () => {
  it("나무 → 첨가물(E번호·그룹·조건·근거 규정), 규정 번호 → CELEX", () => {
    const l = parseEufaList(LIST())!;
    expect(l.find((x) => x.code === "P524")).toMatchObject({ type: "substance", eNumber: "E 524", memberOf: ["G1"], conditions: [{ categoryId: "200", legislationId: "L1" }] });
    expect(regulationOfTitle("Commission Regulation (EU) No 1129/2011 of 11 November 2011")).toEqual({ number: "1129/2011", celex: "32011R1129" });
    expect(regulationOfTitle("Commission Regulation (EU) 2026/2298 of 16 October 2026")).toEqual({ number: "2026/2298", celex: "32026R2298" });
    expect(regulationOfTitle("Commission Regulation (EU) 438/2013 of 13/05/2013")).toEqual({ number: "438/2013", celex: "32013R0438" });
  });

  it("영어 이름 → EU 이름 규칙(철자·묶음·복수·d-), CAS 없이 이름으로만", () => {
    expect(normEn("Sodium hydrogen sulfite")).toBe("sodium hydrogen sulphite");
    expect(euNamesFor("sodium d-gluconate")).toContain("sodium gluconate");
    expect(euNamesFor("sodium bicarbonate")).toContain("sodium carbonates");
    const m = matchItems(parseEufaList(LIST())!, ITEMS);
    expect(Object.fromEntries(m)).toEqual({ 5: ["P524"], 8: ["P500"], 9: ["P261"], 11: ["P222"], 13: ["P451"], 14: ["P576"], 21: ["P500"] });
  });

  it("품목 번호가 아니라 이름 규칙: 같은 영어 이름의 추가 품목도", () => {
    const custom = { no: 101, nameKo: "시험 탄산칼슘", cas: "471-34-1", hs6: "283650", custom: true, overseasNames: { en: "calcium carbonate", zh: "", ja: "", vi: "", de: "", sv: "", enAlt: [], viAlt: [] } } as unknown as ListItem;
    expect(Object.fromEntries(matchItems(parseEufaList(LIST())!, [custom]))).toEqual({ 101: ["P170"] });
  });

  it("그룹 조건을 함께 기억하고 '그룹 조건(그룹 이름)'으로 구분", () => {
    const t = trackedOf(parseEufaList(LIST())!, ITEMS);
    const g = t.find((x) => x.code === "G1")!;
    expect([g.kind, g.label, g.itemNos]).toEqual(["group", "그룹 조건(Group I)", [5, 8, 21]]);
    expect(t.find((x) => x.code === "P524")!.lines).toEqual(["식품 분류 200 · quantum satis (only for pH adjustment) · 근거 2026/9001"]);
  });

  it("받는 날: 월요일·지난번 받은 지 7일·실패 다음 날·--baseline 만", () => {
    const s = (o: Partial<EufaState>): EufaState => ({ fetchedOn: "2026-12-07", retry: false, fps: {}, lines: {}, ...o });
    expect(shouldFetch(s({}), MON, false)).toBe(true);
    expect(shouldFetch(s({ fetchedOn: "2026-12-14" }), MON, false)).toBe(false); // 오늘 이미 받음
    expect(shouldFetch(s({ fetchedOn: "2026-12-14" }), TUE, false)).toBe(false);
    expect(shouldFetch(s({ fetchedOn: "2026-12-07", retry: true }), TUE, false)).toBe(true);
    expect(shouldFetch(s({ fetchedOn: "2026-12-07" }), TUE, false)).toBe(true); // 7일 넘음(월요일을 놓침)
    expect(shouldFetch(null, TUE, false)).toBe(false); // 첫 실행은 월요일까지
    expect(shouldFetch(null, TUE, true)).toBe(true);
  });
});

describe("실행", () => {
  it("받는 날이 아니면 요청 0번·기록 없음", async () => {
    const { db } = fakeDb({ runs: [stateRun({ fetchedOn: "2026-12-14", retry: false, fps: {}, lines: {} }, "2026-12-13T21:30:00Z")] });
    const a = createEufaSample({ json: LIST() });
    const notes: string[] = [];
    const r = await runEufaCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: TUE, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect([a.calls, notes.length, r.fetched]).toEqual([0, 0, false]);
  });

  it("첫 월요일: 우리 E번호·그룹 조건을 기억만(줄 없음)", async () => {
    const { db, inserted, measureInserts } = fakeDb();
    const notes: string[] = [];
    await runEufaCheck({ db, adapter: createEufaSample({ json: LIST(), categories: CATS }), items: ITEMS, dryRun: false, now: MON, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect(inserted).toEqual([]);
    expect(measureInserts.filter((m) => m.hs6 === "281511").map((m) => [m.measure_type, m.measure_name, m.goods_desc])).toEqual([
      ["식품첨가물 허용", "E 524 Sodium hydroxide", "식품 분류 1개: 1.4 Flavoured fermented milk products"],
      ["그룹 조건", "그룹 조건(Group I)", "식품 분류 1개: 0 All categories"],
    ]);
    expect(notes[0]).toContain('"fetchedOn":"2026-12-14"');
  });

  it("다음 월요일: 사용 조건 지문이 바뀐 E번호만 줄(빠진/새 조건), 근거 규정이 eu-cellar 에 있으면 참고(메일 한 번)", async () => {
    const t = trackedOf(parseEufaList(LIST())!, ITEMS);
    const prev: EufaState = { fetchedOn: "2026-12-07", retry: false, fps: Object.fromEntries(t.map((x) => [x.code, x.fp])), lines: Object.fromEntries(t.map((x) => [x.code, x.lines])) };
    const { db, inserted } = fakeDb({ runs: [stateRun(prev)], cellar: [{ doc_key: "32026R9001", title: "Commission Regulation (EU) 2026/9001 …", url: "https://eur-lex.europa.eu/x" }] });
    await runEufaCheck({ db, adapter: createEufaSample({ json: LIST("10"), categories: CATS }), items: ITEMS, dryRun: false, now: MON, log: () => {} });
    expect(inserted.map((d) => [d.title, d.doc_type, d.item_nos])).toEqual([["E 524 Sodium hydroxide", "EU 식품첨가물 사용 조건 변경", [5]]]);
    const s = String(inserted[0].summary);
    expect(s).toContain("빠진 조건: 식품 분류 1.4 Flavoured fermented milk products · quantum satis (only for pH adjustment) · 근거 2026/9001");
    expect(s).toContain("새 조건: 식품 분류 1.4 Flavoured fermented milk products · 최대 10 mg/kg (only for pH adjustment) · 근거 2026/9001");
    expect(s).toContain("같은 개정(EU 관보): Commission Regulation (EU) 2026/9001 … (https://eur-lex.europa.eu/x)");
    expect(inserted[0].matched_terms).toContain("같은 개정(EU 관보)");
  });

  it("분류 이름: 번호+영어 이름으로 보이고, 이름만 바뀐 것은 지문에 안 들어감, 못 찾으면 '이름 확인 안 됨'", () => {
    expect(parseFoodCategories(JSON.stringify([{ id: 200, value: null, valueIdentifier: null, childrenValues: [v("refDataFoodCategoryLevel", "1.4"), v("refDataFoodCategoryKey", "Flavoured fermented milk products")] }]))).toEqual({ "200": "1.4 Flavoured fermented milk products" });
    expect(displayLine("식품 분류 200 · quantum satis", CATS)).toBe("식품 분류 1.4 Flavoured fermented milk products · quantum satis");
    expect(displayLine("식품 분류 999 · quantum satis", CATS)).toBe("식품 분류(이름 확인 안 됨) · quantum satis");
    const t = trackedOf(parseEufaList(LIST())!, ITEMS);
    expect(t.find((x) => x.code === "P524")!.lines[0]).toContain("식품 분류 200"); // 지문·상태는 분류 번호(id)로
  });

  it("분류 이름 목록을 못 받아도 감시는 계속(지난번 이름), 탄산수소나트륨 줄에 E 500 안내", async () => {
    const prev: EufaState = { fetchedOn: "2026-12-07", retry: false, fps: {}, lines: {}, cats: { "300": "1.0 Old name" } };
    const { db, measureInserts } = fakeDb({ runs: [stateRun(prev)] });
    const logs: string[] = [];
    const notes: string[] = [];
    const r = await runEufaCheck({ db, adapter: createEufaSample({ json: LIST(), categories: new Error("HTTP 500") }), items: ITEMS, dryRun: false, now: MON, log: (l) => logs.push(l), record: async (x) => void notes.push(x.note) });
    expect(r.errors).toEqual([]);
    expect(logs.some((l) => l.includes("식품 분류 이름 목록을 받지 못함"))).toBe(true);
    const e500 = (hs: string) => measureInserts.find((m) => m.hs6 === hs && m.measure_type === "식품첨가물 허용")?.goods_desc;
    expect(e500("283630")).toBe("식품 분류 1개: 1.0 Old name · EU DB에서 E 500(ii) 개별 조건이 없어 E 500 탄산나트륨류 조건으로 보여 줌"); // 21 탄산수소나트륨
    expect(e500("283620")).toBe("식품 분류 1개: 1.0 Old name"); // 8 소다회는 안내 없음
  });

  describe("'현재 적용 규제' 요약 줄(앞 2개, 이름 40자, 외 N-2개)", () => {
    const LONG = {
      "11": "4.2.3 canned or bottled fruit and vegetables",
      "12": "7.1.1 Bread prepared solely with the following ingredients: wheat flour, water, yeast or leaven, salt",
      "13": "7.1.2 Pain courant français; Friss búzakenyér, fehér és félbarna kenyerek",
      "14": "8.3.1 Non-heat-treated meat products",
      "15": "9.2 Processed fish",
    };
    it("긴 이름 3개 이상(E 261 같은 경우): 앞 2개만, 40자에서 자르고 …, 잘린 채 다음 이름을 붙이지 않음", () => {
      const s = eufaCategorySummary(5, eufaCategoryNames(["13", "11", "12", "14", "15"], LONG));
      expect(s).toBe("식품 분류 5개: 4.2.3 canned or bottled fruit and vegeta…, 7.1.1 Bread prepared solely with the fol… 외 3개");
      expect(s).not.toContain("Friss");
    });
    it("2개 이하: '외' 없음, 짧은 이름은 그대로", () => {
      expect(eufaCategorySummary(2, eufaCategoryNames(["15", "11"], LONG))).toBe("식품 분류 2개: 4.2.3 canned or bottled fruit and vegeta…, 9.2 Processed fish");
      expect(eufaCategorySummary(1, eufaCategoryNames(["15"], LONG))).toBe("식품 분류 1개: 9.2 Processed fish");
    });
    it("이름 확인 안 된 번호가 섞이면 확인된 이름이 앞, 안 된 것은 '식품 분류(이름 확인 안 됨)'으로 뒤에", () => {
      expect(eufaCategorySummary(3, eufaCategoryNames(["999", "15", "998"], LONG))).toBe("식품 분류 3개: 9.2 Processed fish, 식품 분류(이름 확인 안 됨) 외 1개");
      expect(eufaCategorySummary(2, eufaCategoryNames(["999", "998"], {}))).toBe("식품 분류 2개: 식품 분류(이름 확인 안 됨), 식품 분류(이름 확인 안 됨)");
    });
    it("분류 번호 순(1.9 → 1.10 → 13.1), 전체 목록은 상태 note 에서(펼침용)", () => {
      const cats = { "71": "13.1.5.1 Foods for special medical purposes", "72": "1.10 Milk-based drinks", "73": "1.9 Edible caseinates" };
      expect(eufaCategoryNames(["71", "72", "73"], cats)).toEqual(["1.9 Edible caseinates", "1.10 Milk-based drinks", "13.1.5.1 Foods for special medical purposes"]);
      const note = eufaNoteWithState("기준", { fetchedOn: "2026-12-10", retry: false, fps: {}, lines: { P1: ["식품 분류 71 · quantum satis", "식품 분류 73 · 최대 10 mg/kg", "식품 분류 71 · 각주 1"] }, cats });
      expect(eufaFullCategoriesFromNote(note)).toEqual({ P1: ["1.9 Edible caseinates", "13.1.5.1 Foods for special medical purposes"] });
      expect(eufaFullCategoriesFromNote("상태 없음")).toEqual({});
    });
  });

  it("분류 영어 이름은 refDataFoodCategoryEN, 없으면 키의 밑줄을 띄어쓰기로", () => {
    const cat = (cid: number, level: string, key: string, en?: string) => ({ id: cid, value: null, valueIdentifier: null, childrenValues: [v("refDataFoodCategoryLevel", level), v("refDataFoodCategoryKey", key), ...(en ? [v("refDataFoodCategoryEN", en)] : [])] });
    expect(parseFoodCategories(JSON.stringify([cat(1, "1.5", "dehydrated_milk_as_defined", "dehydrated milk as defined"), cat(2, "6.3", "breakfast_cereals"), cat(3, "14.1.4", "flavoured_drinks", "Flavoured_drinks")]))).toEqual({ "1": "1.5 dehydrated milk as defined", "2": "6.3 breakfast cereals", "3": "14.1.4 Flavoured drinks" });
  });

  it("빈 자리 조건(분류·값·각주·근거 없음, 예 E 222)은 버리고 '개별 조건 없음', 예전 기억의 빈 줄 때문에 변경 줄이 생기지 않음", async () => {
    const list = JSON.stringify([...JSON.parse(LIST()).filter((x: { childrenValues: { childrenValues: { value: unknown }[] }[] }) => x.childrenValues[0].childrenValues[0].value !== "P222"), item("P222", "substanceFAD", "E 222", "Sodium hydrogen sulphite", [restriction("", "", "", "", "")])]);
    const t = trackedOf(parseEufaList(list)!, ITEMS);
    const e222 = t.find((x) => x.code === "P222")!;
    expect([e222.lines, e222.categories]).toEqual([[], 0]);
    // 2026-12-10 첫 기준처럼 빈 줄("식품 분류 ")을 기억한 상태
    const prev: EufaState = { fetchedOn: "2026-12-07", retry: false, fps: { ...Object.fromEntries(t.map((x) => [x.code, x.fp])), P222: "old" }, lines: { ...Object.fromEntries(t.map((x) => [x.code, x.lines])), P222: ["식품 분류 "] } };
    const { db, inserted, measureInserts } = fakeDb({ runs: [stateRun(prev)] });
    const notes: string[] = [];
    await runEufaCheck({ db, adapter: createEufaSample({ json: list, categories: CATS }), items: ITEMS, dryRun: false, now: MON, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect(inserted).toEqual([]);
    expect(measureInserts.find((m) => m.measure_name === "E 222 Sodium hydrogen sulphite")?.goods_desc).toBe("개별 조건 없음, 그룹 조건 적용");
    expect(notes[0]).not.toContain('"P222":"old"'); // 새 지문으로 기억
  });

  it("받기 실패: 지난 지문은 그대로 두고 retry → 다음 날(화요일) 다시 받음", async () => {
    const prev: EufaState = { fetchedOn: "2026-12-07", retry: false, fps: { P524: "x" }, lines: {} };
    const day1 = fakeDb({ runs: [stateRun(prev)] });
    const notes: string[] = [];
    const r = await runEufaCheck({ db: day1.db, adapter: createEufaSample({ error: new Error("The operation was aborted due to timeout") }), items: ITEMS, dryRun: false, now: MON, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect(r.errors.length).toBe(1);
    expect(notes[0]).toContain('"retry":true');
    expect(notes[0]).toContain('"P524":"x"');
    const day2 = fakeDb({ runs: [stateRun(prev), { success: false, note: notes[0], started_at: MON.toISOString() }] });
    const a2 = createEufaSample({ json: LIST() });
    await runEufaCheck({ db: day2.db, adapter: a2, items: ITEMS, dryRun: true, now: TUE, log: () => {} });
    expect(a2.calls).toBe(2); // 목록 + 분류 이름
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: EUFA_RUN_SOURCE, startedAt: MON.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · EU 식품첨가물 DB", key: "" }]);
  });
});
