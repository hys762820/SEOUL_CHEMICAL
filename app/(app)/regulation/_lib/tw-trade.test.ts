// 대만 국제무역서 공고 시험(93단계). 사이트에 요청하지 않는다: RSS·목록·상세는 작은 가짜 글(가짜 pid·가명), DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import { cccCodes, changeTable, hs6OfCcc, moreItems, parseDetail, parseListJson, parseRss, rocDate, ruleCodes, tablePdfs } from "../_adapters/overseas/tw-trade/parse";
import { createTwTradeSample } from "../_adapters/overseas/tw-trade/sample";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { itemOverseasTerms } from "./overseas-names";
import { TW_DAILY_MAX_CALLS, TW_TRADE_RUN_SOURCE, planTwTrade, runTwTradeCheck, twDetailTargets, twItemTerms, twKind, twLatestState, twMatch, twMojLinks, twNoteWithState } from "./tw-trade";
import { ZH_HANT, toHant } from "./zh-hant";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z");

// 가짜 공시송달 줄(가명·가짜 주소). 어디에도 나오면 안 되는 글자들
const SERVE_TITLE = "公示送達某甲有限公司（地址：測試市測試路1號）違反貿易法案件";
const SERVE_PID = "900099";
const item = (pid: string, title: string, desc: string, date = "Tue, 01 Dec 2026 01:00:00 GMT") =>
  `<item><title>${title}</title><link>http://www.trade.gov.tw/Pages/Detail.aspx?nodeid=39&amp;pid=${pid}</link><description>${desc}</description><pubDate>${date}</pubDate></item>`;
const RSS = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>經濟部國際貿易署 ::: RSS</title>
${item("900001", "公告自115年12月1日起CCC2836.20.00.00-1「碳酸鈉」等2項貨品增列輸出規定代號「441」。", "經濟部國際貿易署 公告&lt;br /&gt;發文日期：中華民國115年12月1日&lt;br /&gt;主旨：測試")}
${item(SERVE_PID, SERVE_TITLE, "測試")}
${item("900098", "測試公告", "本件為公示送達，受送達人某乙")}
${item("900002", "公告「測試展覽館」公聽會紀錄。", "測試")}
${item("900003", "修正「限制輸入貨品表」，刪除CCC2833.11.00.00-0「測試品」輸入規定代號「121」。", "測試")}
</channel></rss>`;

const detailHtml = (body: string, files: string[] = []) =>
  `<html><div id="paragraph"><p>${body}</p></div><div class='attachment'><ul>${files.map((f, i) => `<li><a href='/App_Ashx/File.ashx?FileID=F${i}' title='${f}' target='_blank'>x</a></li>`).join("")}</ul></div></html>`;
const D1 = detailHtml(
  "經濟部國際貿易署 公告<br />發文日期：中華民國115年12月1日<br />發文字號：貿管理字第0000000001號<br />主旨：公告自115年12月1日起CCC2836.20.00.00-1「碳酸鈉」等2項貨品增列輸出規定代號「441」。<br />依據：貿易法第十一條。",
  ["貿管理字第0000000001號_公告.pdf", "貿管理字第0000000001號_貨品變更明細表.pdf"],
);
const D3 = detailHtml("經濟部 公告<br />發文日期：中華民國115年11月20日<br />發文字號：經貿字第0000000003號<br />主旨：修正「限制輸入貨品表」，刪除CCC2833.11.00.00-0「測試品」輸入規定代號「121」。");

/** 가짜 DB: 읽기는 정해 둔 값, 쓰기는 모은다 */
function fakeDb(
  state: {
    runs?: { success: boolean; note: string; started_at: string }[];
    docs?: { doc_key: string }[];
    moj?: { title: string; url: string }[];
    customs?: { title: string; url: string; summary: string }[];
  } = {},
) {
  const inserted: unknown[] = [];
  const db = {
    from(table: string) {
      let src = "";
      let like: string | null = null;
      const q = {
        select: () => q,
        eq: (c: string, v: string) => (c === "source" && (src = v), q),
        gte: () => q,
        // 94단계: STATE 가 있는 기록만(note like '% | STATE:%'), 최근 먼저, limit 개수
        like: (_c: string, pat: string) => ((like = pat.replace(/%/g, "")), q),
        order: () => q,
        limit: (n: number) => {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, n);
          return Promise.resolve({
            data: table === "collection_runs" ? runs : src === "tw-moj" ? (state.moj ?? []) : src === "tw-customs" ? (state.customs ?? []) : (state.docs ?? []),
            error: null,
          });
        },
        insert: (rows: unknown[]) => (inserted.push(...rows), Promise.resolve({ error: null })),
      };
      return q;
    },
  };
  return { db: db as never, inserted };
}

describe("번체 글자 표", () => {
  it("품목 중국어 이름의 모든 글자가 표에 있음(없으면 표에 더할 것)", () => {
    const missing = ITEMS.flatMap((it) => itemOverseasTerms(it, "zh")).flatMap((n) => toHant(n).missing);
    expect(missing).toEqual([]);
    expect(twItemTerms(ITEMS).missing).toEqual([]);
  });
  it("바뀌는 글자·같은 글자·표에 없는 글자", () => {
    expect(toHant("氢氧化钠").text).toBe("氫氧化鈉");
    expect(toHant("亚硫酸氢钠").text).toBe("亞硫酸氫鈉");
    expect(toHant("羟丙甲纤维素").text).toBe("羥丙甲纖維素");
    expect(toHant("尿素")).toEqual({ text: "尿素", missing: [] });
    expect(toHant("氯化锌")).toEqual({ text: "氯化锌", missing: ["锌"] });
    expect(Object.keys(ZH_HANT).every((k) => [...k].length === 1)).toBe(true);
  });
});

describe("읽기", () => {
  it("RSS: 公示送達은 제목·본문 어디에 있어도 버리고, 날짜는 타이베이 날짜", () => {
    const r = parseRss(RSS)!;
    expect(r.map((x) => x.pid)).toEqual(["900001", "900002", "900003"]);
    expect(JSON.stringify(r)).not.toContain("公示送達");
    expect(JSON.stringify(r)).not.toContain(SERVE_PID);
    expect(r[0].date).toBe("2026-12-01");
    expect(r[0].url).toBe("https://www.trade.gov.tw/Pages/Detail.aspx?nodeid=39&pid=900001");
    expect(r[0].body).toContain("發文日期：中華民國115年12月1日");
    expect(parseRss("<html>Access denied</html>")).toBeNull();
  });
  it("목록 데이터: 전체 수와 줄(公示送達 뺌)", () => {
    const html = `<table><tr><td>2026-12-01</td><td><a href='/Pages/Detail.aspx?nodeID=39&pid=900001&dl_DateRange=custom'>公告 CCC2836.20.00.00-1</a></td></tr><tr><td>2026-12-01</td><td><a href='/Pages/Detail.aspx?nodeID=39&pid=${SERVE_PID}'>${SERVE_TITLE}</a></td></tr></table>`;
    const r = parseListJson(JSON.stringify({ Count: 214, Type: 1, Html: html }))!;
    expect(r.count).toBe(214);
    expect(r.rows.map((x) => [x.pid, x.date])).toEqual([["900001", "2026-12-01"]]);
    expect(parseListJson("not json")).toBeNull();
  });
  it("상세: 發文日期(민국 → 서기)·發文字號·발신 기관·첨부, CCC·규정 코드·等N項·明細表", () => {
    const d = parseDetail(D1)!;
    expect([d.issuedOn, d.docNo, d.issuer]).toEqual(["2026-12-01", "貿管理字第0000000001號", "經濟部國際貿易署"]);
    expect(d.attachments.map((a) => a.url)).toEqual(["https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F0", "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F1"]);
    expect(changeTable(d.attachments)?.name).toBe("貿管理字第0000000001號_貨品變更明細表.pdf");
    expect(cccCodes(d.body)).toEqual(["2836.20.00.00-1"]);
    expect(hs6OfCcc("2836.20.00.00-1")).toBe("283620");
    expect(ruleCodes("刪除…輸出規定代號「112」及「441」")).toEqual(["112", "441"]);
    expect(moreItems(d.body)).toBe(2);
    expect(rocDate("中華民國115年12月1日")).toBe("2026-12-01");
    // 明細表 PDF 글자 모양(번호 + 품명 + 原列 + 改列)에서 번호만
    expect(cccCodes("貨品號列 貨 名\n2836.20.00.00-1 碳酸鈉 112 441\n2815.11.00.00-6 固體氫氧化鈉 112 441\n號列項數: 2")).toEqual(["2836.20.00.00-1", "2815.11.00.00-6"]);
  });
});

describe("분류·맞추기", () => {
  it("분류: 규정 변경·수출 통제·반덤핑·그 밖", () => {
    expect(twKind("公告自115年12月1日起CCC0301.92.20.10-9等3項貨品增列輸出規定代號「441」")).toBe("rule");
    expect(twKind("修正「限制輸出貨品表」")).toBe("rule");
    expect(twKind("修正「輸出管制清單」戰略性高科技貨品")).toBe("control");
    expect(twKind("對自中國大陸進口之測試品課徵反傾銷稅")).toBe("remedy");
    expect(twKind("★停機通告！本署網站暫停服務")).toBe("other");
  });
  it("HS6 과 맞는 CCC·번체 이름(긴 것부터), 화학 류만으로는 남기지 않음", () => {
    const { terms } = twItemTerms(ITEMS);
    expect(twMatch("CCC2836.20.00.00-1", ["2836.20.00.00-1"], terms)).toEqual({ itemNos: [8], names: [], codes: ["2836.20.00.00-1"] });
    expect(twMatch("磷酸二氫銨", [], terms).itemNos).toEqual([23]); // "磷酸"(4번)이 다시 걸리지 않음
    expect(twMatch("氫氧化鈉", [], terms).itemNos).toEqual([5]);
    expect(twMatch("CCC2833.11.00.00-0", ["2833.11.00.00-0"], terms).itemNos).toEqual([]); // 28류지만 우리 HS 아님 → 안 남김
  });
  it("tw-moj 연결: 제목에 법령 이름 + 修正·訂定·廢止일 때만, 조문 인용은 뺌", () => {
    const laws = [{ title: "貿易法", url: "https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=J0090004" }];
    expect(twMojLinks("修正「貿易法」部分條文", laws)).toEqual(laws);
    expect(twMojLinks("依貿易法第十一條修正「限制輸出貨品表」", laws)).toEqual([]);
    expect(twMojLinks("公告「貿易法」說明會", laws)).toEqual([]);
  });
});

describe("계획·실행", () => {
  it("等N項: 明細表 번호로 맞추면 '확인함', 못 받으면 '첫 품목만 확인'", () => {
    const rows = parseRss(RSS)!;
    const d1 = parseDetail(D1)!;
    const base = { targets: rows, items: ITEMS, mojLaws: [], baseline: false, now: NOW.toISOString(), rows: rows.length };
    const withTable = planTwTrade({ ...base, details: new Map([[rows[0].url, d1]]), tables: new Map([[rows[0].url, ["2836.20.00.00-1", "2815.11.00.00-6"]]]) });
    expect(withTable.docs.map((d) => [d.doc_key, d.doc_type, d.item_nos, d.published_on])).toEqual([["tw-trade:900001", "대만 수출입 규정 변경", [5, 8], "2026-12-01"]]);
    expect(withTable.docs[0].summary).toContain("CCC 코드(우리 품목 HS 와 맞음): 2836.20.00.00-1, 2815.11.00.00-6");
    expect(withTable.docs[0].summary).toContain("수출입 규정 코드: 441");
    expect(withTable.docs[0].summary).toContain("대상 2개 품목: 첨부 PDF 에서 확인함");
    const noTable = planTwTrade({ ...base, details: new Map([[rows[0].url, d1]]), tables: new Map() });
    expect(noTable.docs[0].item_nos).toEqual([8]);
    expect(noTable.docs[0].summary).toContain("대상 2개 품목 중 첫 품목만 확인(나머지는 원문 첨부에서 확인)");
  });

  it("상세를 열 공고: 첫 실행은 없음, 매일은 처음 보는 규정·통제·반덤핑만, 저장한 열쇠는 건너뜀", () => {
    const rows = parseRss(RSS)!;
    expect(twDetailTargets(rows, null, new Set(), false)).toEqual([]);
    expect(twDetailTargets(rows, { seen: ["900003"], pending: [] }, new Set(), false).map((r) => r.pid)).toEqual(["900001"]);
    expect(twDetailTargets(rows, { seen: [], pending: [] }, new Set(["tw-trade:900001"]), true).map((r) => r.pid)).toEqual(["900003"]);
  });

  it("끝-끝: 公示送達의 제목·링크·pid 가 저장 줄·로그·실행 기록 어디에도 없음, 개수도 없음", async () => {
    const logs: string[] = [];
    const notes: string[] = [];
    const { db, inserted } = fakeDb({ runs: [{ success: true, note: twNoteWithState("매일", []), started_at: "2026-12-09T21:30:00Z" }] });
    const adapter = createTwTradeSample({ rss: RSS, details: { "900001": D1, "900003": D3 }, tables: { "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F1": ["2836.20.00.00-1"] } });
    const r = await runTwTradeCheck({ db, adapter, items: ITEMS, dryRun: false, now: NOW, log: (l) => logs.push(l), record: async (x) => void notes.push(x.note + (x.error ?? "")) });
    expect(r.errors).toEqual([]);
    expect(inserted.map((d) => (d as { doc_key: string }).doc_key)).toEqual(["tw-trade:900001"]);
    expect(adapter.calls).toBe(4); // RSS 1 + 상세 2(900001·900003) + 明細表 1
    const everything = JSON.stringify({ inserted, logs, notes });
    for (const s of [SERVE_TITLE, SERVE_PID, "900098", "公示送達", "某甲", "某乙", "送達"]) expect(everything).not.toContain(s);
    expect(notes[0]).toContain("공고 3줄"); // 공시송달을 뺀 수만
    expect(twLatestState([{ success: true, note: notes[0], started_at: NOW.toISOString() }])).toEqual({ seen: ["900001", "900002", "900003"], pending: [] });
  });

  it("번호 이름 첨부 PDF: 明細表 먼저, 公告·函·說明 건너뜀, 최대 3개 / CCC 가 없으면 '첫 품목만 확인'", async () => {
    const att = (names: string[]) => names.map((name, i) => ({ name, url: `https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=N${i}` }));
    expect(tablePdfs(att(["1150000001公告.pdf", "115D0000001-01.pdf", "說明.pdf", "復函.pdf", "附件.odt", "1150000001A-1.pdf", "1150000001A-2.pdf", "1150000001A-3.pdf"])).map((a) => a.name)).toEqual([
      "115D0000001-01.pdf",
      "1150000001A-1.pdf",
      "1150000001A-2.pdf",
    ]);
    expect(tablePdfs(att(["1150000001A-1.pdf", "公告附件-限制輸出貨品表貨品輸出規定變更明細表.pdf"])).map((a) => a.name)).toEqual(["公告附件-限制輸出貨品表貨品輸出規定變更明細表.pdf", "1150000001A-1.pdf"]);
    // 公告가 있어도 明細表·附件이 같이 있으면 연다(明細表 → 附件 → 번호 이름), 函·說明만 있는 것은 건너뜀
    expect(tablePdfs(att(["1150000004公告.pdf", "1150000004A-1.pdf", "1150000004公告及附件.pdf", "1150000004公告_附件.pdf", "復函附件說明.pdf", "1150000004函.pdf", "說明會資料.pdf"])).map((a) => a.name)).toEqual([
      "1150000004公告及附件.pdf",
      "1150000004公告_附件.pdf",
      "復函附件說明.pdf",
    ]);
    expect(tablePdfs(att(["1150000005公告.pdf", "1150000005函.pdf", "說明.pdf"]))).toEqual([]);

    // 번호 이름 PDF 두 개에 나뉜 CCC: 둘 다 열어 합친다(첫 PDF 에는 우리 품목이 없음)
    const body = "經濟部國際貿易署 公告<br />發文日期：中華民國115年3月19日<br />主旨：公告CCC2904.99.00.20-1「測試品」等3項貨品增列輸入規定代號「508」。";
    const files = ["1150000002公告.pdf", "1150000002A-1.pdf", "1150000002A-2.pdf"];
    const title = "公告CCC2904.99.00.20-1「測試品」等3項貨品增列輸入規定代號「508」。";
    const rss = `<rss><channel>${item("900020", title, "測試")}${item("900021", title.replace("2904.99.00.20-1", "2904.99.00.30-9"), "測試")}</channel></rss>`;
    const { db, inserted } = fakeDb({ runs: [{ success: true, note: twNoteWithState("매일", []), started_at: "2026-12-09T21:30:00Z" }] });
    const adapter = createTwTradeSample({
      rss,
      details: { "900020": detailHtml(body, files), "900021": detailHtml(body.replace("2904.99.00.20-1", "2904.99.00.30-9"), files) },
      tables: {
        "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F1": ["2904.99.00.20-1"],
        "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F2": ["2836.20.00.00-1", "2904.99.00.20-1"],
      },
    });
    const logs: string[] = [];
    await runTwTradeCheck({ db, adapter, items: ITEMS, dryRun: true, now: NOW, log: (l) => logs.push(l) });
    expect(inserted).toEqual([]); // dry-run
    // RSS 1 + (상세 1 + PDF 2) × 2. 公告 이름 PDF(F0)는 열지 않음
    expect(adapter.calls).toBe(7);
    expect(logs[0]).toContain("첨부 PDF 4(CCC 찾은 공고 2)");
    // 같은 계획을 직접: 900020 은 F2 에서 碳酸鈉(8) 이 나와 남김, CCC 가 하나도 없으면 "첫 품목만 확인"(우리 품목도 없으면 남기지 않음)
    const rows = parseRss(rss)!;
    const d = parseDetail(detailHtml(body + " 碳酸鈉", files))!;
    const none = planTwTrade({ targets: [rows[0]], details: new Map([[rows[0].url, d]]), tables: new Map([[rows[0].url, null]]), items: ITEMS, mojLaws: [], baseline: false, now: NOW.toISOString(), rows: 1 });
    expect(none.docs[0].summary).toContain("대상 3개 품목 중 첫 품목만 확인");
    const found = planTwTrade({ targets: [rows[0]], details: new Map([[rows[0].url, parseDetail(detailHtml(body, files))!]]), tables: new Map([[rows[0].url, ["2836.20.00.00-1"]]]), items: ITEMS, mojLaws: [], baseline: false, now: NOW.toISOString(), rows: 1 });
    expect(found.docs.map((x) => [x.item_nos, x.summary.includes("첨부 PDF 에서 확인함")])).toEqual([[[8], true]]);
  });

  it("첨부 받기·읽기 실패는 'CCC 없음'이 아니라 다음 날 다시(pending), 다음 날 성공하면 저장", async () => {
    const rss = `<rss><channel>${item("900030", "公告CCC2904.99.00.20-1「測試品」等2項貨品增列輸入規定代號「508」。", "測試")}</channel></rss>`;
    const body = "經濟部國際貿易署 公告<br />發文日期：中華民國115年12月1日<br />主旨：公告CCC2904.99.00.20-1「測試品」等2項貨品增列輸入規定代號「508」。";
    const det = { "900030": detailHtml(body, ["1150000030貨品變更明細表.pdf"]) };
    const pdf = "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F0";
    const notes: string[] = [];
    const day1 = fakeDb({ runs: [{ success: true, note: twNoteWithState("매일", []), started_at: "2026-12-09T21:30:00Z" }] });
    const r1 = await runTwTradeCheck({
      db: day1.db,
      adapter: createTwTradeSample({ rss, details: det, tables: { [pdf]: new Error("The operation was aborted due to timeout") } }),
      items: ITEMS, dryRun: false, now: NOW, log: () => {}, record: async (x) => void notes.push(x.note),
    });
    expect(day1.inserted).toEqual([]); // "첫 품목만 확인" 줄을 만들지 않음
    expect(r1.pending).toEqual(["900030"]);
    expect(r1.errors[0]).toContain("공고 900030 상세·첨부를 읽지 못함(다음에 다시)");
    const st = twLatestState([{ success: false, note: notes[0], started_at: NOW.toISOString() }])!;
    expect(st).toEqual({ seen: ["900030"], pending: [{ pid: "900030", title: expect.stringContaining("等2項"), date: "2026-12-01" }] });
    // 다음 날: RSS 에서 밀려났어도 pending 으로 다시 → 성공하면 저장
    const day2 = fakeDb({ runs: [{ success: false, note: notes[0], started_at: NOW.toISOString() }] });
    const a2 = createTwTradeSample({ rss: "<rss><channel></channel></rss>", details: det, tables: { [pdf]: ["2904.99.00.20-1", "2836.20.00.00-1"] } });
    const r2 = await runTwTradeCheck({ db: day2.db, adapter: a2, items: ITEMS, dryRun: false, now: new Date("2026-12-11T21:30:00Z"), log: () => {} });
    expect([r2.errors, r2.pending, a2.calls]).toEqual([[], [], 3]);
    expect(day2.inserted.map((d) => [(d as { doc_key: string }).doc_key, (d as { item_nos: number[] }).item_nos])).toEqual([["tw-trade:900030", [8]]]);
  });

  it("하루 요청 상한: 넘으면 남은 공고는 상태 pending 으로 다음 날 이어서", async () => {
    // 규정 공고 10건(等 없음: 공고당 상세 1). 상한 5 → RSS 1 + 상세 4, 남은 6건은 다음 날
    const pids = Array.from({ length: 10 }, (_, i) => String(900040 + i));
    const rss = `<rss><channel>${pids.map((p) => item(p, `公告CCC2836.20.00.00-1「碳酸鈉」增列輸出規定代號「441」(${p})。`, "測試")).join("")}</channel></rss>`;
    const details = Object.fromEntries(pids.map((p) => [p, detailHtml(`經濟部國際貿易署 公告<br />發文日期：中華民國115年12月1日<br />主旨：CCC2836.20.00.00-1「碳酸鈉」(${p})`)]));
    const notes: string[] = [];
    const d1 = fakeDb({ runs: [{ success: true, note: twNoteWithState("매일", []), started_at: "2026-12-09T21:30:00Z" }] });
    const a1 = createTwTradeSample({ rss, details });
    const r1 = await runTwTradeCheck({ db: d1.db, adapter: a1, items: ITEMS, dryRun: false, maxCalls: 5, now: NOW, log: () => {}, record: async (x) => void notes.push(x.note) });
    expect([a1.calls, d1.inserted.length, r1.pending.length, r1.errors]).toEqual([5, 4, 6, []]);
    expect(notes[0]).toContain("다음에 이어서 6건(상한 6·실패 0)");
    // 다음 날: pending 6건 먼저(상한 5 → 4건 더), 저장한 4건은 열쇠로 건너뜀
    const st = twLatestState([{ success: true, note: notes[0], started_at: NOW.toISOString() }])!;
    expect(st.pending.map((p) => p.pid)).toEqual(pids.slice(4));
    const d2 = fakeDb({ runs: [{ success: true, note: notes[0], started_at: NOW.toISOString() }], docs: pids.slice(0, 4).map((p) => ({ doc_key: `tw-trade:${p}` })) });
    const a2 = createTwTradeSample({ rss, details });
    const r2 = await runTwTradeCheck({ db: d2.db, adapter: a2, items: ITEMS, dryRun: false, maxCalls: 5, now: new Date("2026-12-11T21:30:00Z"), log: () => {} });
    expect(d2.inserted.map((d) => (d as { doc_key: string }).doc_key)).toEqual(pids.slice(4, 8).map((p) => `tw-trade:${p}`));
    expect(r2.pending).toEqual(pids.slice(8));
    // 기본 상한은 30번, --baseline 은 상한 없음
    expect(TW_DAILY_MAX_CALLS).toBe(30);
  });

  it("첫 실행은 상태만(RSS 1번), --baseline 은 목록 데이터를 쪽마다 읽어 기준 등록", async () => {
    const first = fakeDb();
    const a1 = createTwTradeSample({ rss: RSS, details: { "900001": D1 } });
    const r1 = await runTwTradeCheck({ db: first.db, adapter: a1, items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    expect([a1.calls, first.inserted.length, r1.plan?.docs.length]).toEqual([1, 0, 0]);

    const list = (rows: [string, string, string][], count: number) =>
      JSON.stringify({ Count: count, Type: 1, Html: rows.map(([pid, date, t]) => `<tr><td>${date}</td><td><a href='/Pages/Detail.aspx?nodeID=39&pid=${pid}'>${t}</a></td></tr>`).join("") });
    const b = fakeDb();
    const a2 = createTwTradeSample({
      rss: RSS,
      lists: {
        0: list([["900001", "2026-12-01", "公告自115年12月1日起CCC2836.20.00.00-1「碳酸鈉」等2項貨品增列輸出規定代號「441」。"], [SERVE_PID, "2026-11-30", SERVE_TITLE]], 12),
        1: list([["900010", "2026-03-02", "修正「限制輸入貨品表」，增列CCC2815.11.00.00-6「固體氫氧化鈉」輸入規定代號「121」。"]], 12),
      },
      details: { "900001": D1, "900010": detailHtml("經濟部 公告<br />發文日期：中華民國115年3月2日<br />主旨：增列CCC2815.11.00.00-6") },
    });
    const r2 = await runTwTradeCheck({ db: b.db, adapter: a2, items: ITEMS, dryRun: false, baseline: { since: "2026-01-01" }, now: NOW, log: () => {} });
    expect(r2.plan?.docs.map((d) => [d.doc_key, d.published_on, d.matched_terms.at(-1)])).toEqual([
      ["tw-trade:900001", "2026-12-01", "기준 등록"],
      ["tw-trade:900010", "2026-03-02", "기준 등록"],
    ]);
    expect(JSON.stringify(b.inserted)).not.toContain(SERVE_PID);
  });

  it("지난 상태: STATE 가 있는 기록만 골라 최신 1개(STATE 없는 실패 기록이 70번 이어져도 기준부터 다시 하지 않음)", async () => {
    const old = { success: true, note: twNoteWithState("매일", parseRss(RSS)!.filter((r) => r.pid !== "900001")), started_at: "2026-09-01T21:30:00Z" };
    const fails = Array.from({ length: 70 }, (_, i) => ({ success: false, note: "요청 1번, 계획 없음", started_at: new Date(Date.UTC(2026, 9, 1 + i, 21, 30)).toISOString() }));
    const { db, inserted } = fakeDb({ runs: [old, ...fails] });
    const adapter = createTwTradeSample({ rss: RSS, details: { "900001": D1 }, tables: { "https://www.trade.gov.tw/App_Ashx/File.ashx?FileID=F1": ["2836.20.00.00-1"] } });
    const logs: string[] = [];
    await runTwTradeCheck({ db, adapter, items: ITEMS, dryRun: false, now: NOW, log: (l) => logs.push(l) });
    expect(logs[0]).toContain("매일"); // "첫 실행(상태만)"이 아님
    expect(inserted.map((d) => (d as { doc_key: string }).doc_key)).toEqual(["tw-trade:900001"]);
  });

  it("같은 반덤핑 사건을 세관(tw-customs)이 30일 안에 알렸으면 서로 연결하고 이 줄은 참고(메일 한 번)", async () => {
    const title = "公告「測試公司申請對自中國大陸產製進口過碳酸鈉課徵反傾銷稅案」產業損害調查";
    const rss = `<rss><channel>${item("900060", title, "測試")}</channel></rss>`;
    const customs = [{ title: "過碳酸鈉 反傾銷稅案（中國大陸）", url: "https://web.customs.gov.tw/singlehtml/717?cntId=x", summary: "사건 물품: 過碳酸鈉\n대상국: 중국" }];
    const { db, inserted } = fakeDb({ runs: [{ success: true, note: twNoteWithState("매일", []), started_at: "2026-12-09T21:30:00Z" }], customs });
    const adapter = createTwTradeSample({ rss, details: { "900060": detailHtml(`經濟部國際貿易署 公告<br />發文日期：中華民國115年12月1日<br />主旨：${title}`) } });
    await runTwTradeCheck({ db, adapter, items: ITEMS, dryRun: false, now: NOW, log: () => {} });
    const d = inserted[0] as { doc_type: string; item_nos: number[]; matched_terms: string[]; summary: string };
    expect([d.doc_type, d.item_nos]).toEqual(["대만 반덤핑·세이프가드", [12]]);
    expect(d.matched_terms).toContain("같은 사건(대만 세관)");
    expect(d.summary).toContain("같은 사건(대만 세관): 過碳酸鈉 反傾銷稅案（中國大陸） (https://web.customs.gov.tw/singlehtml/717?cntId=x)");
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: TW_TRADE_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 대만 국제무역서 공고", key: "" }]);
  });
});
