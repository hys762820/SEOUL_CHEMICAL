// 일본 소비자청 식품첨가물 시험(97단계). 사이트에 요청하지 않는다: 화면·신구대조표는 작은 가짜 글(가짜 번호·주소), DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import { headingNames, parseKokujiList, parseNotices, tableHeadings, warekiToIso } from "../_adapters/overseas/jp-caa/parse";
import { createJpCaaSample } from "../_adapters/overseas/jp-caa/sample";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { JP_CAA_RUN_SOURCE, additiveTerms, caaNoteWithState, matchHeadings, matchText, noticeKind, runJpCaaCheck } from "./jp-caa";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z");
const A = "/policies/policy/standards_evaluation/food_additives/assets";

const NOTICES = `<div class="food_additives">
<a href="${A}/n1.pdf">[令和8年9月1日付け消食基第900号]ポリリン酸ナトリウムの規格基準改正について[PDF: 100KB]</a>
<a href="${A}/n2.pdf">[令和8年8月28日付け消食基第901号]「食品、添加物等の規格基準の一部を改正する件について」[PDF:131KB]</a>
<a href="${A}/n3.pdf">[令和7年1月23日付け消食基第902号]ポリリン酸カリウムの規格基準改正について [PDF: 100KB]</a>
<a href="/other">お知らせ</a></div>`;
const KOKUJI = `<div>
<a href="${A}/k104.pdf">食品、添加物等の規格基準の一部を改正する告示(令和8年8月28日内閣府告示第９０４号)[PDF: 142KB]</a> <a href="${A}/t104.pdf">新旧対照表[[PDF: 175KB]</a>
<a href="${A}/k33.pdf">食品、添加物等の規格基準の一部を改正する告示(令和8年4月7日内閣府告示第903号)[PDF: 102KB]</a> <a href="${A}/t33.pdf">新旧対照表[[PDF: 207KB]</a>
<a href="${A}/k9.pdf">既存添加物名簿の一部を改正する告示(令和7年8月25日消費者庁告示第909号)[PDF: 71KB]</a> <a href="${A}/t9.pdf">新旧対照表[[PDF: 104KB]</a></div>`;
// 8/28: 시약·시액만(본문에 水酸化ナトリウム試液) → 저장 안 함. 4/7: 각조 ポリリン酸ナトリウム → STPP
const T_REAGENT = "改正後 改正前 第２ 添加物 Ｃ 試薬・試液等 水酸化ナトリウム試液（１mol／Ｌ） リン酸 グリセリン ［略］ グルタミナーゼ Glutaminase ［略］";
const T_POLY = "改正後 改正前 第２ 添加物 Ｄ 成分規格・保存基準各条 ［略］ ポリリン酸ナトリウム Sodium Polyphosphate ［略］ 定量法 本品を乾燥し 水酸化ナトリウム ［略］ ポリリン酸カリウム Potassium Polyphosphate";

function fakeDb(state: { runs?: { success: boolean; note: string; started_at: string }[]; docs?: { doc_key: string }[] } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      let like: string | null = null;
      const result = (n?: number) => {
        if (table === "collection_runs") {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
          return { data: n ? runs.slice(0, n) : runs, error: null };
        }
        return { data: state.docs ?? [], error: null };
      };
      const q = {
        select: () => q,
        eq: () => q,
        gte: () => q,
        or: () => q,
        like: (c: string, p: string) => (c === "note" && (like = p.replace(/%/g, "")), q),
        order: () => q,
        limit: (n: number) => Promise.resolve(n > 1000 ? { data: state.docs ?? [], error: null } : table === "regulation_overseas_docs" ? { data: [], error: null } : result(n)),
        insert: (rows: Record<string, unknown>[]) => (inserted.push(...rows), Promise.resolve({ error: null })),
      };
      return q;
    },
  };
  return { db: db as never, inserted };
}
const prevRun = (kokuji: string[] = [], notices: string[] = []) => ({ success: true, note: caaNoteWithState("매일", { kokuji, notices }), started_at: "2026-12-09T21:30:00Z" });
const url = (f: string) => `https://www.caa.go.jp${A}/${f}`;

describe("읽기·맞추기", () => {
  it("통지·고시 목록, 와레키 날짜, 각조 제목과 별명", () => {
    expect(warekiToIso("令和８年４月７日")).toBe("2026-04-07");
    expect(parseNotices(NOTICES)!.map((n) => [n.date, n.docNo, n.title])).toEqual([
      ["2026-09-01", "消食基第900号", "ポリリン酸ナトリウムの規格基準改正について"],
      ["2026-08-28", "消食基第901号", "食品、添加物等の規格基準の一部を改正する件について"],
      ["2025-01-23", "消食基第902号", "ポリリン酸カリウムの規格基準改正について"],
    ]);
    expect(parseKokujiList(KOKUJI)!.map((k) => [k.id, k.kind, k.date, k.tableUrl?.split("/").pop()])).toEqual([
      ["内閣府告示第904号", "standards", "2026-08-28", "t104.pdf"],
      ["内閣府告示第903号", "standards", "2026-04-07", "t33.pdf"],
      ["消費者庁告示第909号", "existing", "2025-08-25", "t9.pdf"],
    ]);
    expect(tableHeadings(T_REAGENT)).toEqual([{ ja: "グルタミナーゼ", en: "Glutaminase" }]); // 시약 줄(水酸化ナトリウム試液)은 제목이 아님
    expect(tableHeadings(T_POLY).map((h) => h.ja)).toEqual(["ポリリン酸ナトリウム", "ポリリン酸カリウム"]);
    expect(headingNames("ピロ亜硫酸ナトリウム（別名亜硫酸水素ナトリウム、メタ重亜硫酸ナトリウム又は酸性亜硫酸ソーダ）")).toEqual(["ピロ亜硫酸ナトリウム", "亜硫酸水素ナトリウム", "メタ重亜硫酸ナトリウム", "酸性亜硫酸ソーダ"]);
  });

  it("각조 제목은 이름이 통째로 같을 때만(ポリリン酸カリウム 속 リン酸 아님), 이름 규칙·별명", () => {
    const terms = additiveTerms(ITEMS);
    const h = (ja: string, en = "Xxxx") => [{ ja, en }];
    expect(matchHeadings(h("ポリリン酸カリウム"), terms).itemNos).toEqual([]);
    expect(matchHeadings(h("ポリリン酸ナトリウム"), terms)).toMatchObject({ itemNos: [13], polyphosphate: true });
    expect(matchHeadings(h("ヒドロキシプロピルメチルセルロース"), terms).itemNos).toEqual([28]);
    expect(matchHeadings(h("リン酸水素二アンモニウム（別名リン酸二アンモニウム）"), terms).itemNos).toEqual([24]);
    expect(matchHeadings(h("ピロ亜硫酸ナトリウム（別名亜硫酸水素ナトリウム）"), terms).itemNos).toEqual([11]);
    expect(matchHeadings(h("リン酸"), terms).itemNos).toEqual([4]);
  });

  it("일반 글: 긴 이름부터·가리기, 앞뒤가 이어진 화학 이름이면 아님", () => {
    const terms = additiveTerms(ITEMS);
    expect(matchText("ポリリン酸カリウムの規格基準改正", terms).itemNos).toEqual([]);
    expect(matchText("リン酸二水素アンモニウムの規格", terms).itemNos).toEqual([23]); // 4 인산 아님
    expect(matchText("リン酸三ナトリウムの規格", terms).itemNos).toEqual([]);
    expect(matchText("水酸化ナトリウム及びグリセリンの規格基準改正", terms).itemNos).toEqual([5, 19]);
    expect(noticeKind("二炭酸ジメチルの新規指定等について")).toBe("일본 식품첨가물 지정");
  });

  it("이름 규칙은 품목 번호가 아니라 이름으로: 같은 ja 이름의 추가 품목에도", () => {
    const custom = { no: 101, nameKo: "시험 HPMC", cas: "9004-65-3", hs6: "391239", custom: true, overseasNames: { en: "x", zh: "", ja: "ヒプロメロース", vi: "", de: "", sv: "", enAlt: [], viAlt: [] } } as unknown as ListItem;
    expect(matchHeadings([{ ja: "ヒドロキシプロピルメチルセルロース", en: "Hypromellose" }], additiveTerms([custom])).itemNos).toEqual([101]);
  });
});

describe("실행", () => {
  it("첫 실행은 상태만(요청 2번)", async () => {
    const { db, inserted } = fakeDb();
    const a = createJpCaaSample({ notices: NOTICES, kokuji: KOKUJI });
    const notes: string[] = [];
    const r = await runJpCaaCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect([r.errors, inserted, a.calls]).toEqual([[], [], 2]);
    expect(notes[0]).toContain("첫 실행");
  });

  it("다음 날: 각조 제목에 우리 품목이 있는 고시만 저장(STPP 안내), 시약만 바뀐 고시는 상태에만, 이름 있는 통지만", async () => {
    const { db, inserted } = fakeDb({ runs: [prevRun(["消費者庁告示第909号"], [url("n3.pdf")])] });
    const a = createJpCaaSample({ notices: NOTICES, kokuji: KOKUJI, tables: { [url("t104.pdf")]: T_REAGENT, [url("t33.pdf")]: T_POLY } });
    await runJpCaaCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    expect(inserted.map((d) => [d.doc_key, d.doc_type, d.item_nos])).toEqual([
      ["jp-caa:kokuji:内閣府告示第903号", "일본 식품첨가물 기준 개정", [13]],
      [`jp-caa:notice:${url("n1.pdf")}`, "일본 식품첨가물 기준 개정", [13]],
    ]);
    const s = String(inserted[0].summary);
    expect(s).toContain("바뀐 각조: ポリリン酸ナトリウム (Sodium Polyphosphate)");
    expect(s).toContain("일본 첨가물 이름은 ポリリン酸ナトリウム(트리폴리인산나트륨 포함 여부는 원문 확인)");
    expect(s).toContain("바뀐 내용은 원문(신구대조표)에서 확인");
    expect(a.calls).toBe(2 + 2); // 화면 2 + 새 고시 신구대조표 2
  });

  it("신구대조표를 못 받으면 상태를 넘기지 않고 다음 날 다시", async () => {
    const { db, inserted } = fakeDb({ runs: [prevRun(["消費者庁告示第909号", "内閣府告示第904号"], [url("n1.pdf"), url("n2.pdf"), url("n3.pdf")])] });
    const notes: string[] = [];
    const r = await runJpCaaCheck({
      db,
      adapter: createJpCaaSample({ notices: NOTICES, kokuji: KOKUJI, tables: { [url("t33.pdf")]: new Error("HTTP 500") } }),
      items: ITEMS, dryRun: false, now: NOW, log: () => {}, record: async (x) => void notes.push(x.note),
    });
    expect([r.errors.length, inserted.length, notes[0].includes("STATE:")]).toEqual([1, 0, false]);
  });

  it("--baseline: since 이후 고시·통지를 기준 등록", async () => {
    const { db, inserted } = fakeDb();
    const a = createJpCaaSample({ notices: NOTICES, kokuji: KOKUJI, tables: { [url("t104.pdf")]: T_REAGENT, [url("t33.pdf")]: T_POLY } });
    await runJpCaaCheck({ db, adapter: a, items: ITEMS, dryRun: false, baseline: { since: "2026-01-01" }, now: NOW, log: () => {} });
    expect(inserted.map((d) => [d.doc_key, d.published_on, (d.matched_terms as string[]).at(-1)])).toEqual([
      ["jp-caa:kokuji:内閣府告示第903号", "2026-04-07", "기준 등록"],
      [`jp-caa:notice:${url("n1.pdf")}`, "2026-09-01", "기준 등록"],
    ]);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: JP_CAA_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 일본 소비자청 식품첨가물", key: "" }]);
  });
});
