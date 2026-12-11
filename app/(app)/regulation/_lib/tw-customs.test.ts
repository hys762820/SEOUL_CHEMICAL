// 대만 關務署 시험(94단계). 사이트에 요청하지 않는다: 화면은 작은 가짜 글(가짜 회사 이름·가짜 공고 번호), DB 는 가짜 객체.
import { describe, expect, it, vi } from "vitest";
import { COMPANY_EVENT, adTableOf, hsInText, isPersonalDisposition, parseAdIndex, parseCases, parseCurrent, parseList, rocToIso } from "../_adapters/overseas/tw-customs/parse";
import { createTwCustomsReal } from "../_adapters/overseas/tw-customs/real";
import { createTwCustomsSample } from "../_adapters/overseas/tw-customs/sample";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { TWC_RUN_SOURCE, caseStatus, periodOf, runTwCustomsCheck, twcNoteWithState, type TwcState } from "./tw-customs";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z");

// 가짜 회사·처분 제목: 어디에도 남으면 안 되는 글자
const COMPANY = "測試貿易有限公司";
const SECRET = [COMPANY, "測試報關股份有限公司", "某甲", "公示送達", "處分書", "註銷"];

const INDEX = `<table><tr><th>序號</th><th>標題</th><th>發布日期</th></tr>
<tr><td>1</td><td><a href="/singlehtml/717?cntId=cur" title="現行課徵項目">現行課徵項目</a></td><td><span>2026-12-09</span></td></tr>
<tr><td>2</td><td><a href="/singlehtml/717?cntId=inv">調查中案件－反傾銷稅案</a></td><td>2026-12-09</td></tr>
<tr><td>3</td><td><a href="/singlehtml/717?cntId=rad">近年調查案件-反傾銷稅案</a></td><td>2026-12-09</td></tr>
<tr><td>4</td><td><a href="/singlehtml/717?cntId=how">如何申請</a></td><td>2025-05-05</td></tr>
<tr><td>5</td><td><a href="/singlehtml/717?cntId=cvd">近年調查案件-平衡稅案</a></td><td>2024-09-16</td></tr></table>`;
const CUR = `<table><tr><th>涉案產品</th><th>涉案國家</th><th>反傾銷稅率</th><th>課徵期間</th><th>相關公告</th></tr>
<tr><td>特定測試鋼品</td><td>中國大陸</td><td>16.10%～20.15%</td><td>114.07.3~119.07.2</td><td><ul><li><a href="/download/x">台財關字第0000000001號</a></li></ul></td></tr>
<tr><td>過碳酸鈉</td><td>中國大陸 / 韓國</td><td>12.00%</td><td>113.01.02~118.01.01</td><td><a href="/download/y">台財關字第0000000002號</a></td></tr></table>`;
// 조사 중: 물품은 표 앞 <p>(summary 속성은 일부러 틀리게), 날짜 칸 rowspan
const INV = `<article><p align="center">碳酸鈉</p><table summary="卜特蘭水泥及其熟料"><tr><th>涉案國家</th><th>公告日期</th><th>摘要</th><th>備註</th></tr>
<tr><td rowspan="3"><p>越南</p></td></tr>
<tr><td rowspan="2">115.11.20</td><td>自即日起進行調查</td><td>台財關字第0000000010號公告 申請書</td></tr></table>
<p>&nbsp;</p><p><span>特定測試鋼品</span></p><table summary="卜特蘭水泥及其熟料"><tr><th>涉案國家</th></tr><tr><td>韓國</td><td>115.10.01</td><td>${COMPANY}課徵稅率核定為4.72%</td><td>台財關字第0000000011號</td></tr></table></article>`;
// 근년 상계관세: 물품은 <caption>
const CVD = `<article><table summary="卜特蘭水泥及其熟料"><caption> 氫氧化鈉 </caption><tr><th>涉案國家</th></tr>
<tr><td rowspan="2">中國大陸</td><td>113.09.16</td><td>自113年10月9日起落日</td><td>台財關字第0000000020號</td></tr>
<tr><td>108.10.09</td><td>自108.10.9至113.10.8課徵平衡稅</td><td>台財關字第0000000021號</td></tr></table></article>`;
const listHtml = (rows: [string, string, string][], total = rows.length) =>
  `<table><tr><th>序號</th><th>來源</th><th>標題</th><th>發布日期</th></tr>${rows
    .map(([id, unit, title], i) => `<tr><td>${i + 1}</td><td>${unit}</td><td><a href="/singlehtml/698?cntId=${id}">${title}</a></td><td>2026-12-0${(i % 9) + 1}</td></tr>`)
    .join("")}</table><p>(總共 ${Math.ceil(total / 10)} 頁，${total} 筆資料)</p>`;
const NOTICES = listHtml([
  ["n1", "關務署", "公告修正「海關進口稅則」第2836.20號碳酸鈉之稅率"],
  ["n2", "臺北關", `公告註銷${COMPANY}於本關登記之報關業務證照`],
  ["n3", "臺北關", "公示送達某甲處分書"],
  ["n4", "關務署", "檢送關稅配額輸入事宜勘誤表"],
]);
const DRAFTS = `<table><tr><th>序號</th><th>標題</th><th>發布日期</th></tr>
<tr><td>1</td><td><a href="/singlehtml/2827?cntId=d1">「進口貨物檢驗管制辦法」修正案外界意見綜整回應表</a></td><td>2026-10-27</td></tr>
<tr><td>2</td><td><a href="/singlehtml/2827?cntId=d2">「免稅商店設置管理辦法」部分條文修正案綜整回應表</a></td><td>2026-09-24</td></tr>
<tr><td>3</td><td><a href="/singlehtml/2827?cntId=d3">「測試股份有限公司申請案」處分回應表</a></td><td>2026-09-01</td></tr></table>`;

/** 가짜 DB: 실행 기록(STATE like·최신 순), 문서 열쇠, measures, 쓰기는 모은다 */
function fakeDb(state: { runs?: { success: boolean; note: string; started_at: string }[]; measures?: Record<string, unknown>[]; docs?: { doc_key: string }[]; trade?: { title: string; url: string }[] } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const measureInserts: Record<string, unknown>[] = [];
  const updates: { id: number; cols: Record<string, unknown> }[] = [];
  const db = {
    from(table: string) {
      let src = "";
      let like: string | null = null;
      const result = (n?: number) => {
        if (table === "collection_runs") {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
          return { data: n ? runs.slice(0, n) : runs, error: null };
        }
        if (table === "regulation_overseas_measures") return { data: state.measures ?? [], error: null };
        return { data: src === "tw-trade" ? (state.trade ?? []) : src === "tw-moj" ? [] : (state.docs ?? []), error: null };
      };
      const q = {
        select: () => q,
        eq: (c: string, v: string) => (c === "source" && (src = v), q),
        gte: () => q,
        like: (_c: string, p: string) => ((like = p.replace(/%/g, "")), q),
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
const sample = (over: Partial<Parameters<typeof createTwCustomsSample>[0]> = {}) =>
  createTwCustomsSample({ adIndex: INDEX, tables: { cur: CUR, inv: INV, rad: "", cvd: CVD }, notices: { 1: NOTICES }, drafts: DRAFTS, ...over });
const prevState = (s: Partial<TwcState> = {}) => ({
  success: true,
  note: twcNoteWithState("매일", { notices: [], drafts: [], adDates: { current: "2026-12-09", "investigating-ad": "2026-12-09", "recent-ad": "2026-12-09", "recent-cvd": "2024-09-16" }, ...s }),
  started_at: "2026-12-09T21:30:00Z",
});

describe("읽기", () => {
  it("반덤핑 목차·현행 부과·사건(표 앞 제목·caption, summary 속성은 안 씀)", () => {
    const idx = parseAdIndex(INDEX)!;
    expect(idx.map((r) => [adTableOf(r.title), r.date])).toEqual([["current", "2026-12-09"], ["investigating-ad", "2026-12-09"], ["recent-ad", "2026-12-09"], [null, "2025-05-05"], ["recent-cvd", "2024-09-16"]]);
    expect(idx[0].url).toBe("https://web.customs.gov.tw/singlehtml/717?cntId=cur");
    expect(parseCurrent(CUR)[1]).toEqual({ goods: "過碳酸鈉", countries: ["中國大陸", "韓國"], rate: "12.00%", startOn: "2024-01-02", endOn: "2029-01-01", period: "113.01.02~118.01.01", notice: "台財關字第0000000002號" });
    const inv = parseCases(INV);
    expect(inv.map((c) => [c.goods, c.countries, c.events[0].date, c.events[0].notice])).toEqual([
      ["碳酸鈉", ["越南"], "2026-11-20", "台財關字第0000000010號"],
      ["特定測試鋼品", ["韓國"], "2026-10-01", "台財關字第0000000011號"],
    ]);
    expect(inv[1].events[0].summary).toBe(COMPANY_EVENT); // 회사 이름이 든 단계 글은 가림
    expect(JSON.stringify(inv)).not.toContain(COMPANY);
    const cvd = parseCases(CVD);
    expect([cvd[0].goods, cvd[0].events.map((e) => e.date)]).toEqual(["氫氧化鈉", ["2024-09-16", "2019-10-09"]]);
    expect(rocToIso("115.12.7")).toBe("2026-12-07");
    expect(periodOf("自115.12.09起至120.12.08日止，繼續課徵反傾銷稅")).toEqual({ startOn: "2026-12-09", endOn: "2031-12-08" });
    expect(caseStatus(cvd[0].events).status).toBe("종료");
    expect(caseStatus([{ date: "2026-12-09", summary: "自115.12.09起至120.12.08日止，繼續課徵反傾銷稅，稅率為31.36%", notice: "" }])).toEqual({ status: "부과 중", startOn: "2026-12-09", endOn: "2031-12-08", rate: "31.36%" });
    expect(caseStatus([{ date: "2026-11-24", summary: "延長傾銷最後認定期限至116.1.11", notice: "" }]).status).toBe("조사 중");
  });

  it("개인·회사 처분: 목록에서 바로 버림(제목·개수 없음), HS 글자 꺼내기", () => {
    const l = parseList(NOTICES);
    expect(l.rows.map((r) => r.id)).toEqual(["n1", "n4"]);
    expect(l.total).toBe(4); // 사이트가 적은 전체 수(처분 수를 따로 세지 않음)
    for (const s of SECRET) expect(JSON.stringify(l)).not.toContain(s);
    expect(isPersonalDisposition("「海關緝私案件減免處罰標準」修正案")).toBe(false);
    expect(isPersonalDisposition(`${COMPANY}申請`)).toBe(true);
    expect(isPersonalDisposition("廢止報關業務證照登記")).toBe(true);
    expect(hsInText("第2836.20號及2815.11.00.00-6")).toEqual(["2836.20", "2815.11"]);
  });
});

describe("실행", () => {
  it("첫 실행: 반덤핑은 우리 품목 사건만 기억(줄 없음), 공고·회신은 상태만", async () => {
    const { db, inserted, measureInserts } = fakeDb();
    const a = sample();
    const r = await runTwCustomsCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    expect(r.errors).toEqual([]);
    expect(inserted).toEqual([]);
    // 過碳酸鈉(12, 현행 부과), 碳酸鈉(8, 조사 중). 氫氧化鈉 상계관세는 끝난 옛 사건이라 기억하지 않음, 特定測試鋼品은 우리 품목 아님
    expect(measureInserts.map((m) => [m.measure_type, m.measure_origin, m.hs6, m.origin, m.rate])).toEqual([
      ["부과 중:反傾銷稅", "過碳酸鈉", "283699", "中國大陸·韓國", "12.00%"],
      ["조사 중:反傾銷稅", "碳酸鈉", "283620", "越南", ""],
    ]);
    expect(a.calls).toBe(7); // 목차 1 + 표 4 + 공고 1 + 회신 1
  });

  it("다음 날: 표 날짜가 같으면 목차 1번만, 처음 보는 공고 중 우리 품목(번체 이름·HS)만 저장, 수입 규제 회신은 저장", async () => {
    const { db, inserted } = fakeDb({ runs: [prevState({ drafts: ["d2"] })] });
    const a = sample();
    const logs: string[] = [];
    const notes: string[] = [];
    await runTwCustomsCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: (l) => logs.push(l), record: async (x) => void notes.push(x.note + (x.error ?? "")) });
    expect(a.calls).toBe(3); // 목차 1 + 공고 1 + 회신 1
    expect(inserted.map((d) => [d.doc_key, d.doc_type, d.item_nos])).toEqual([
      ["twc-notice:n1", "대만 세관 공고", [8]],
      ["twc-draft:d1", "대만 세관 규칙 초안", []],
    ]);
    expect(String(inserted[0].summary)).toContain("HS: 2836.20");
    // 개인·회사 처분 제목은 저장 줄·로그·실행 기록 어디에도 없음
    const everything = JSON.stringify({ inserted, logs, notes });
    for (const s of SECRET) expect(everything).not.toContain(s);
  });

  it("반덤핑 상태 바뀜(조사 중 → 부과 중)만 변경 줄, HS 는 원문에서, 국제무역서 같은 사건이면 참고(메일 한 번)", async () => {
    const measures = [{ id: 7, source: "tw-customs", hs6: "283620", origin: "越南", measure_type: "조사 중:反傾銷稅", measure_name: "反傾銷稅", measure_origin: "碳酸鈉", goods_desc: "碳酸鈉", regulation_id: "台財關字第0000000010號", celex: "", rate: "", start_on: null, end_on: null, is_active: true, last_seen_at: "" }];
    const inv2 = INV.replace("碳酸鈉</p>", "某品</p>"); // 조사 중 표에서 빠지고
    const rad = `<article><p>碳酸鈉</p><table><tr><th>涉案國家</th></tr><tr><td>越南</td><td>115.12.09</td><td>自115.12.09至120.12.08課徵反傾銷稅，稅率為8.5%</td><td>台財關字第0000000012號</td></tr></table></article>`;
    const trade = [{ title: "公告「測試公司申請對自越南產製進口碳酸鈉課徵反傾銷稅案」產業損害調查", url: "https://www.trade.gov.tw/Pages/Detail.aspx?nodeid=39&pid=1" }];
    const { db, inserted, updates } = fakeDb({ runs: [prevState({ adDates: {} })], measures, trade });
    await runTwCustomsCheck({ db, adapter: sample({ tables: { cur: CUR, inv: inv2, rad, cvd: CVD } }), items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    const ad = inserted.filter((d) => String(d.doc_key).startsWith("twc-ad:"));
    // 過碳酸鈉(현행 부과)은 기억에 없던 사건이라 새 "부과" 줄, 碳酸鈉은 상태 바뀜 줄
    expect(ad.map((d) => [d.doc_type, d.title, d.item_nos])).toEqual([
      ["대만 반덤핑 부과", "過碳酸鈉 反傾銷稅案（中國大陸、韓國）", [12]],
      ["대만 반덤핑 부과", "碳酸鈉 反傾銷稅案（越南）", [8]],
    ]);
    ad.shift();
    expect(ad[0].published_on).toBe("2026-12-09");
    const s = String(ad[0].summary);
    expect(s).toContain("상태: 부과 중 (조사 중 → 부과 중·새 공고·세율 바뀜·기간 연장)");
    expect(s).toContain("HS 번호는 원문 공고에서 확인");
    expect(s).toContain("같은 사건(국제무역서): 公告「測試公司申請對自越南產製進口碳酸鈉課徵反傾銷稅案」產業損害調查 (https://www.trade.gov.tw/Pages/Detail.aspx?nodeid=39&pid=1)");
    expect(ad[0].matched_terms).toContain("같은 사건(국제무역서)");
    expect(updates.find((u) => u.id === 7)?.cols).toMatchObject({ measure_type: "부과 중:反傾銷稅", rate: "8.5%", end_on: "2031-12-08" });
  });

  it("--baseline: 업무 공고는 품목 번체 이름으로 제목 검색(이름마다 1번), 기준 등록(알림 없음)", async () => {
    const { db, inserted } = fakeDb();
    const a = sample({ search: { 碳酸鈉: listHtml([["s1", "關務署", "碳酸鈉進口稅則分類說明"], ["s2", "臺中關", `${COMPANY}碳酸鈉處分`]]) } });
    const r = await runTwCustomsCheck({ db, adapter: a, items: ITEMS, dryRun: false, baseline: { since: "2026-01-01" }, now: NOW, log: () => {} });
    expect(r.errors).toEqual([]);
    const names = new Set(ITEMS.length ? (await import("./tw-trade")).twItemTerms(ITEMS).terms.flatMap((t) => t.names) : []);
    expect(a.calls).toBe(1 + 4 + names.size + 1 + 1); // 목차·표 4 + 이름 검색 + 공고 1쪽(상태) + 회신
    expect(inserted.map((d) => [d.doc_key, d.matched_terms])).toEqual([
      ["twc-notice:s1", ["碳酸鈉", "기준 등록"]],
      ["twc-draft:d1", ["수입 규제", "기준 등록"]],
    ]);
    expect(JSON.stringify(inserted)).not.toContain(COMPANY);
  });

  it("지난 상태는 STATE 가 있는 기록 중 최신 1개(STATE 없는 실패 기록이 이어져도)", async () => {
    const fails = Array.from({ length: 70 }, (_, i) => ({ success: false, note: "요청 1번, 계획 없음", started_at: new Date(Date.UTC(2026, 9, 1 + i)).toISOString() }));
    const { db } = fakeDb({ runs: [{ ...prevState(), started_at: "2026-09-01T00:00:00Z" }, ...fails] });
    const a = sample();
    const logs: string[] = [];
    await runTwCustomsCheck({ db, adapter: a, items: ITEMS, dryRun: true, now: NOW, log: (l) => logs.push(l) });
    expect(logs[0]).toContain("매일");
    expect(a.calls).toBe(3);
  });

  it("실제 어댑터의 임시 파일(--save-dir)에도 거른 값만: 회사 이름·처분 제목 없음, /download/ 는 부르지 않음", async () => {
    const pages: Record<string, string> = {};
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => (urls.push(String(u)), new Response(String(u).includes("698") ? NOTICES : DRAFTS, { status: 200 })));
    try {
      const a = createTwCustomsReal({ onPage: (name, data) => void (pages[name] = data) });
      await a.notices(1);
      await a.drafts();
      await expect(a.current("https://web.customs.gov.tw/download/abc")).rejects.toThrow("robots.txt 금지");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(Object.keys(pages).sort()).toEqual(["drafts.json", "notices-1.json"]);
    for (const s of SECRET) expect(JSON.stringify(pages)).not.toContain(s);
    expect(urls.some((u) => u.includes("/download/"))).toBe(false);
  }, 15_000); // 요청 사이 2.5초

  describe("업무 공고 쪽 넘김(처분 8줄 + 일반 2줄인 쪽)", () => {
    // 지난 성공 실행: 2026-12-09T21:30Z = 타이베이 2026-12-10
    const page = (p: number, normalDate: string, personalDate = normalDate, pages = 9) =>
      `<table><tr><th>序號</th><th>來源</th><th>標題</th><th>發布日期</th></tr>${[
        ...Array.from({ length: 8 }, (_, i) => [`x${p}${i}`, "臺北關", i % 2 ? `公告註銷${COMPANY}第${p}${i}號報關業務證照` : `公示送達某甲處分書第${p}${i}號`, personalDate]),
        [`n${p}a`, "關務署", `公告修正「海關進口稅則」第2836.20號碳酸鈉稅率（${p}）`, normalDate],
        [`n${p}b`, "關務署", `檢送關稅配額勘誤表（${p}）`, normalDate],
      ]
        .map(([id, unit, title, date], i) => `<tr><td>${i + 1}</td><td>${unit}</td><td><a href="/singlehtml/698?cntId=${id}">${title}</a></td><td>${date}</td></tr>`)
        .join("")}</table><p>(總共 ${pages} 頁，${pages * 10} 筆資料)</p>`;
    const run = async (notices: Record<number, string>) => {
      const { db, inserted } = fakeDb({ runs: [prevState()] });
      const a = sample({ notices });
      const logs: string[] = [];
      const notes: string[] = [];
      const r = await runTwCustomsCheck({ db, adapter: a, items: ITEMS, dryRun: false, now: NOW, log: (l) => logs.push(l), record: async (x) => void notes.push(x.note + (x.error ?? "")) });
      return { r, a, inserted, logs, notes };
    };

    it("쪽의 가장 이른 날짜가 지난 실행 날짜와 같거나 늦으면 다음 쪽, 이른 줄이 나오면 멈춤", async () => {
      const { a, inserted, notes } = await run({ 1: page(1, "2026-12-10"), 2: page(2, "2026-12-10"), 3: page(3, "2026-12-09"), 4: page(4, "2026-12-08") });
      expect(a.calls).toBe(1 + 3 + 1); // 목차 + 공고 3쪽 + 회신
      expect(inserted.filter((d) => String(d.doc_key).startsWith("twc-notice:")).map((d) => d.doc_key)).toEqual(["twc-notice:n1a", "twc-notice:n2a", "twc-notice:n3a"]);
      expect(notes[0]).toContain("업무 공고 6줄(3쪽)");
      expect(notes[0]).not.toContain("5쪽까지만");
    });

    it("일반 줄이 새것이어도 처분 줄의 날짜가 이르면 그 쪽에서 멈춤(버리기 전 모든 줄의 날짜)", async () => {
      const { a } = await run({ 1: page(1, "2026-12-11", "2026-12-08"), 2: page(2, "2026-12-11") });
      expect(a.calls).toBe(1 + 1 + 1);
    });

    it("5쪽 상한: 다 새것이어도 5쪽에서 멈추고 실행 기록에 '공고 5쪽까지만 봄'", async () => {
      const all = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, page(i + 1, "2026-12-11")]));
      const { a, notes } = await run(all);
      expect(a.calls).toBe(1 + 5 + 1);
      expect(notes[0]).toContain("공고 5쪽까지만 봄");
    });

    it("마지막 쪽이면 날짜와 상관없이 멈춤, 처분 글자는 저장 줄·로그·실행 기록 어디에도 없음", async () => {
      const { a, inserted, logs, notes } = await run({ 1: page(1, "2026-12-11", "2026-12-11", 2), 2: page(2, "2026-12-11", "2026-12-11", 2) });
      expect(a.calls).toBe(1 + 2 + 1);
      const everything = JSON.stringify({ inserted, logs, notes });
      for (const s of SECRET) expect(everything).not.toContain(s);
      expect(everything).not.toMatch(/x\d\d/); // 처분 줄 번호도 상태에 남지 않음
    });
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: TWC_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 대만 關務署(세관)", key: "" }]);
  });
});
