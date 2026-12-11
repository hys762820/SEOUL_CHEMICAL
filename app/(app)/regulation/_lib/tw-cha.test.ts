// 대만 화학물질관리서 시험(96단계). 사이트에 요청하지 않는다: 화면은 작은 가짜 글(가짜 metaid·주소), DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import { isoToRoc7, parseChaDetail, parseChaNews, parseFoodRiskList, parseLawResult, parseOaoutList, rocToIso } from "../_adapters/overseas/tw-cha/parse";
import { createTwChaSample } from "../_adapters/overseas/tw-cha/sample";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { TW_CHA_RUN_SOURCE, chaMatch, chaNoteWithState, designationKind, foodRiskOurs, isDesignation, runTwChaCheck, type ChaState } from "./tw-cha";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z");

const oaRow = (n: number, date: string, title: string, href: string, pre = "") =>
  `<tr><td> ${n}.</td><td> ${date}</td><td><a href="${href}" target="_blank">${title}</a>${pre}</td><td> 實質法規</td></tr>`;
const oaList = (rows: string[]) => `<table><tr><th>序</th><th>資料日期</th><th>主旨</th><th>法規類別</th></tr>${rows.join("")}</table>`;
const RULES = oaList([
  oaRow(1, "115.12.09", "環境部公告：修正「列管毒性化學物質及其運作管理事項」，自即日生效", "https://gazette.nat.gov.tw/egFront/detail.do?metaid=900001&amp;log=detailLog"),
  oaRow(2, "115.12.01", "環境部公告：修正「限制含汞產品輸入」依據，自即日生效", "https://gazette.nat.gov.tw/egFront/detail.do?metaid=900002&amp;log=detailLog"),
  oaRow(3, "115.11.20", "環境部公告：修正「環境部支援毒性及關注化學物質與懸浮微粒物質災害處理作業規定」", "https://gazette.nat.gov.tw/egFront/detail.do?metaid=900003&amp;log=detailLog"),
  oaRow(4, "115.11.10", "環境部公告：修正「限制含氫氧化鈉之測試產品輸入」，自即日生效", "https://gazette.nat.gov.tw/egFront/detail.do?metaid=900004&amp;log=detailLog"),
]);
const DRAFTS = oaList([
  oaRow(1, "115.12.07", "環境部公告：預告「列管關注化學物質及其運作管理事項」修正草案", "https://join.gov.tw/policies/gazette/metaId/900010", "<span class=\"date\">（預告起迄日： 115.12.08 ～ 115.12.21）</span>"),
  oaRow(2, "115.12.03", "環境部公告：預告「廢鉛蓄電池回收貯存清除處理方法及設施標準」修正草案", "https://join.gov.tw/policies/gazette/metaId/900011"),
]);
const news = (rows: [string, string, string][]) =>
  `<section class="list01" role="region"><ul role="list">${rows.map(([href, title, date]) => `<li role="listitem"><span class="number">1</span><a href="${href}" title="移至 ${title}">${title}</a><span>(評估管理組)</span><time datetime="${date}">${date}</time></li>`).join("")}</ul></section>`;
const TOXIC = news([
  ["https://enews.moenv.gov.tw/moenv-news/zh-tw/News/9001", "強化毒性化學物質風險控管 環境部公告修正「列管毒性化學物質及其運作管理事項」", "115-12-10"],
  ["https://www.cha.gov.tw/cp-91-9002-aaaa1-1.html", "加嚴有機錫禁限用規定 強化化學物質源頭管理", "115-12-10"],
]);
const CONCERN = news([["https://www.cha.gov.tw/cp-492-9003-bbbb1-1.html", "環境部新增列管3種關注化學物質", "115-09-29"]]);
const DETAIL = `<div>本文</div><a href="https://www.cha.gov.tw/dl-1-x.html">附件.pdf</a><p>資料發布日期：115-09-29 資料更新日期：115-10-01</p>`;
/** lp-91 소식의 실제 발표일은 예전(목록 날짜 115-12-10 은 사이트 갱신일) */
const DETAIL_OLD = `<div>本文</div><p>資料發布日期：112-02-20 資料更新日期：112-11-10</p>`;
const foodTable = (title: string, cas: string, use = "經衛福部查驗登記者為准用食品添加物") =>
  `<table><tr><th>標題</th><td>${title}</td></tr><tr><th>英文名稱</th><td>x</td></tr><tr><th>分子式</th><td>x</td></tr><tr><th>CAS No.</th><td>${cas}</td></tr><tr><th>管理現況</th><td>由衛福部依《食品安全衛生管理法》管理</td></tr><tr><th>主要用途</th><td>${use}</td></tr><tr><th>誤用情形</th><td>曾有業者使用工業用品</td></tr></table>`;
const FOOD = [foodTable("氫氧化鈉 / （燒鹼）", "1310-73-2"), foodTable("亞硝酸鉀", "7758-09-0"), foodTable("碳酸氫鈉 / （小蘇打）", "144-55-8"), foodTable("甲醛", "50-00-0")].join("");
const LAW = `<p>法規檢索結果</p><table><tr><th>序</th><th>日期</th><th>標題</th><th>法規類別</th></tr>
<tr><td> 1.</td><td> 115.04.27</td><td><a href="LawContent.aspx?id=FL900020">列管毒性化學物質及其運作管理事項</a></td><td> 實質法規命令 </td></tr>
<tr><td> 2.</td><td> 115.01.27</td><td><a href="LawContent.aspx?id=GL900021">毒性及關注化學物質管理法公民訴訟書面告知格式</a></td><td> 行政規則 </td></tr></table>`;

function fakeDb(state: { runs?: { success: boolean; note: string; started_at: string }[]; measures?: Record<string, unknown>[]; docs?: { doc_key: string }[]; recent?: { title: string; url: string }[] } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const measureInserts: Record<string, unknown>[] = [];
  const updates: { id: number; cols: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      let src = "";
      let like: string | null = null;
      let docType = false;
      const result = (n?: number) => {
        if (table === "collection_runs") {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
          return { data: n ? runs.slice(0, n) : runs, error: null };
        }
        if (table === "regulation_overseas_measures") return { data: state.measures ?? [], error: null };
        if (src === "tw-moj") return { data: [], error: null };
        return { data: docType ? (state.recent ?? []) : (state.docs ?? []), error: null };
      };
      const q = {
        select: () => q,
        eq: (c: string, v: string) => (c === "source" && (src = v), q),
        in: (c: string) => (c === "doc_type" && (docType = true), q),
        gte: () => q,
        like: (c: string, p: string) => (c === "note" && (like = p.replace(/%/g, "")), q),
        order: () => q,
        limit: (n: number) => Promise.resolve(result(n)),
        then: (res: (v: unknown) => unknown) => Promise.resolve(result()).then(res),
        insert: (rows: Record<string, unknown>[]) => ((table === "regulation_overseas_measures" ? measureInserts : inserted).push(...rows), Promise.resolve({ error: null })),
        update: (cols: Record<string, unknown>) => ({ eq: (_c: string, id: number) => (updates.push({ id, cols }), Promise.resolve({ error: null })) }),
      };
      return q;
    },
  };
  return { db: db as never, inserted, measureInserts, updates };
}
const sample = (over: Partial<Parameters<typeof createTwChaSample>[0]> = {}) =>
  createTwChaSample({ rules: RULES, drafts: { 1: DRAFTS }, toxic: TOXIC, concern: CONCERN, details: { "https://www.cha.gov.tw/cp-91-9002-aaaa1-1.html": DETAIL_OLD }, foodRisk: FOOD, lawSearch: LAW, ...over });
const prevRun = (s: Partial<ChaState> = {}) => ({
  success: true,
  note: chaNoteWithState("매일", { rules: [], drafts: [], news: [], food: {}, foodCount: 0, ...s }),
  started_at: "2026-12-09T21:30:00Z",
});

describe("읽기·고르기", () => {
  it("oaout 목록·법규 검색 결과·소식·상세·57종 표", () => {
    const r = parseOaoutList(RULES)!;
    expect(r.map((x) => [x.id, x.date])).toEqual([["900001", "2026-12-09"], ["900002", "2026-12-01"], ["900003", "2026-11-20"], ["900004", "2026-11-10"]]);
    expect(parseOaoutList(DRAFTS)![0]).toMatchObject({ id: "900010", commentFrom: "2026-12-08", commentTo: "2026-12-21" });
    expect(parseLawResult(LAW)!.map((x) => [x.id, x.date, x.url])).toEqual([
      ["FL900020", "2026-04-27", "https://oaout.moenv.gov.tw/law/LawContent.aspx?id=FL900020"],
      ["GL900021", "2026-01-27", "https://oaout.moenv.gov.tw/law/LawContent.aspx?id=GL900021"],
    ]);
    expect(parseChaNews(CONCERN)![0]).toMatchObject({ url: "https://www.cha.gov.tw/cp-492-9003-bbbb1-1.html", listDate: "2026-09-29" });
    expect(parseChaDetail(DETAIL)).toEqual({ publishedOn: "2026-09-29", attachments: ["附件.pdf"] });
    expect(parseFoodRiskList(FOOD)!.map((x) => [x.title, x.cas])).toEqual([
      ["氫氧化鈉 / （燒鹼）", ["1310-73-2"]],
      ["亞硝酸鉀", ["7758-09-0"]],
      ["碳酸氫鈉 / （小蘇打）", ["144-55-8"]],
      ["甲醛", ["50-00-0"]],
    ]);
    expect([rocToIso("1150427"), isoToRoc7("2026-01-01")]).toEqual(["2026-04-27", "1150101"]);
  });

  it("지정 공고 말: 운영관리사항·지정은 걸리고, 지원 작업 규정·수은 제품은 안 걸림", () => {
    expect(isDesignation("環境部公告：修正「列管毒性化學物質及其運作管理事項」，自即日生效")).toBe(true);
    expect(isDesignation("環境部新增列管3種關注化學物質")).toBe(true);
    expect(isDesignation("環保署公告蘇丹色素等16種物質為毒化物")).toBe(true);
    expect(isDesignation("環境部公告：修正「環境部支援毒性及關注化學物質與懸浮微粒物質災害處理作業規定」")).toBe(false);
    expect(isDesignation("環境部公告：修正「限制含汞產品輸入」依據")).toBe(false);
    expect(designationKind("環境部新增列管3種關注化學物質")).toBe("대만 관심화학물질 지정");
    expect(designationKind("修正「列管毒性化學物質及其運作管理事項」")).toBe("대만 독성화학물질 지정");
  });

  it("품목 맞추기: CAS 우선, 이름 앞 亞·次·過·高 는 다른 물질", () => {
    expect(chaMatch("亞硝酸鉀", ITEMS).itemNos).toEqual([]); // 18 질산칼륨 아님
    expect(chaMatch("硝酸鉀", ITEMS).itemNos).toEqual([18]);
    expect(chaMatch("過碳酸鈉", ITEMS).itemNos).toEqual([12]); // 12 과탄산소다 이름 자체(긴 이름 먼저)
    expect(chaMatch("亞硝酸鉀", ITEMS, ["7758-09-0"]).itemNos).toEqual([]); // CAS 가 있으면 CAS 로만
    expect(foodRiskOurs(parseFoodRiskList(FOOD)!, ITEMS).map((o) => o.no)).toEqual([5, 21]);
  });
});

describe("실행", () => {
  it("첫 실행: 57종 우리 품목 줄만 기억(줄 없음), 공고·초안·소식은 상태만", async () => {
    const { db, inserted, measureInserts } = fakeDb();
    const a = sample();
    const notes: string[] = [];
    const r = await runTwChaCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect(r.errors).toEqual([]);
    expect(inserted).toEqual([]);
    expect(measureInserts.map((m) => [m.measure_type, m.measure_origin, m.regulation_id, m.hs6])).toEqual([
      ["식품안전 우려 물질", "氫氧化鈉 / （燒鹼）", "1310-73-2", "281511"],
      ["식품안전 우려 물질", "碳酸氫鈉 / （小蘇打）", "144-55-8", "283630"],
    ]);
    expect(a.calls).toBe(5); // 실질 법규·초안·소식 2·57종
    expect(notes[0]).toContain("첫 실행");
  });

  it("다음 날: 지정 공고는 '화학물질 전반', 우리 품목 공고는 그 품목, 지원 규정·수은은 안 남김, 소식 목록 줄은 지정 소식(같은 지정이면 참고)", async () => {
    const fp = Object.fromEntries(foodRiskOurs(parseFoodRiskList(FOOD)!, ITEMS).map((o) => [String(o.no), o.fp])); // 57종은 그대로
    const { db, inserted } = fakeDb({ runs: [prevRun({ food: fp })] });
    await runTwChaCheck({ db, adapter: sample(), items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    const rows = inserted.map((d) => [d.doc_key, d.doc_type, d.item_nos, (d.matched_terms as string[]).join("|")]);
    expect(rows).toEqual([
      ["tw-cha:rule:900001", "대만 독성화학물질 지정", [], "화학물질 전반"],
      ["tw-cha:rule:900004", "대만 화학물질 공고", [5], "氫氧化鈉"],
      ["tw-cha:draft:900010", "대만 화학물질 규칙 초안", [], "화학물질 전반"],
      ["tw-cha:news:https://enews.moenv.gov.tw/moenv-news/zh-tw/News/9001", "대만 독성화학물질 지정", [], "화학물질 전반|같은 건(환경부 공고)"],
      ["tw-cha:news:https://www.cha.gov.tw/cp-91-9002-aaaa1-1.html", "대만 독성화학물질 지정", [], "화학물질 전반"], // 독성 목록 줄 = 지정 소식
      ["tw-cha:news:https://www.cha.gov.tw/cp-492-9003-bbbb1-1.html", "대만 관심화학물질 지정", [], "화학물질 전반"],
    ]);
    expect(String(inserted[0].summary)).toContain("대상 물질은 원문 첨부에서 확인");
    expect(String(inserted[3].summary)).toContain("같은 건(환경부 공고): 環境部公告：修正「列管毒性化學物質及其運作管理事項」，自即日生效 (https://gazette.nat.gov.tw/egFront/detail.do?metaid=900001&log=detailLog)");
    expect(String(inserted[3].summary)).toContain("찾은 날"); // 다른 사이트 소식은 열지 않음 → 찾은 날
    expect(inserted[4].published_on).toBe("2023-02-20"); // lp-91: cha 상세의 발표일(목록 날짜 아님)
    expect(inserted[5].published_on).toBe("2026-09-29"); // lp-492: 목록 날짜(상세를 열지 않음)
  });

  it("57종 목록: 우리 품목 줄 추가·삭제·내용 바뀜만 줄, 그대로면 없음", async () => {
    const ours = foodRiskOurs(parseFoodRiskList(FOOD)!, ITEMS);
    const fp = Object.fromEntries(ours.map((o) => [String(o.no), o.fp]));
    // 그대로
    const same = fakeDb({ runs: [prevRun({ food: fp, rules: ["900001", "900002", "900003", "900004"], drafts: ["900010", "900011"], news: [] })] });
    await runTwChaCheck({ db: same.db, adapter: sample({ toxic: news([]), concern: news([]) }), items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    expect(same.inserted.filter((d) => String(d.doc_key).startsWith("tw-cha:food:"))).toEqual([]);
    // 21 은 빠지고, 5 는 용도가 바뀌고, 10 염화마그네슘이 새로 들어옴
    const food2 = [foodTable("氫氧化鈉 / （燒鹼）", "1310-73-2", "工業用"), foodTable("氯化鎂", "7786-30-3")].join("");
    const ch = fakeDb({ runs: [prevRun({ food: fp, rules: ["900001", "900002", "900003", "900004"], drafts: ["900010", "900011"] })], measures: [{ id: 3, hs6: "283630", regulation_id: "144-55-8", is_active: true }] });
    await runTwChaCheck({ db: ch.db, adapter: sample({ foodRisk: food2, toxic: news([]), concern: news([]) }), items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    const food = ch.inserted.filter((d) => String(d.doc_key).startsWith("tw-cha:food:"));
    expect(food.map((d) => [d.item_nos, (d.matched_terms as string[])[0], d.doc_type])).toEqual([
      [[5], "내용 변경", "대만 식품안전 우려 물질 목록 변경"],
      [[10], "추가", "대만 식품안전 우려 물질 목록 변경"],
      [[21], "삭제", "대만 식품안전 우려 물질 목록 변경"],
    ]);
    expect(ch.updates.find((u) => u.id === 3)?.cols).toMatchObject({ is_active: false });
  });

  it("--baseline: 법규 검색(1월부터) + 목록, 소식은 발표일을 아는 since 이후만, 기준 등록", async () => {
    const { db, inserted, measureInserts } = fakeDb();
    const a = sample();
    await runTwChaCheck({ db, adapter: a, items: ITEMS, dryRun: false, baseline: { since: "2026-01-01" }, now: NOW, log: () => {} });
    expect(inserted.map((d) => d.doc_key)).toEqual([
      "tw-cha:rule:900001",
      "tw-cha:rule:900004",
      "tw-cha:rule:law-FL900020",
      "tw-cha:draft:900010",
      "tw-cha:news:https://www.cha.gov.tw/cp-492-9003-bbbb1-1.html",
    ]);
    expect(inserted.every((d) => (d.matched_terms as string[]).includes("기준 등록"))).toBe(true);
    expect(measureInserts.length).toBe(2); // 57종은 기억만
    expect(a.calls).toBe(1 + 3 + 1 + 2 + 1 + 1); // 실질 법규 + 법규 검색 3 + 초안 + 소식 2 + 독성 소식 cha 상세 1(관심은 목록 날짜, 다른 사이트는 열지 않음) + 57종
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: TW_CHA_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 대만 화학물질관리서", key: "" }]);
  });
});
