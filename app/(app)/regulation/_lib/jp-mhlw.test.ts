// 일본 후생노동성 "직장 화학물질 대책" 新着 시험(91단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 글자.
import { describe, expect, it } from "vitest";
import { parseMhlwDetail, parseShinchaku, type MhlwNews } from "../_adapters/overseas/jp-mhlw/parse";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { MHLW_RUN_SOURCE, classifyMhlw, mhlwDetailTargets, mhlwKey, mhlwKind, mhlwLatestState, mhlwNoteWithState, mhlwStateOf, planMhlw } from "./jp-mhlw";
import { mhlwSummaryText } from "./jp-mhlw-view";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = "2026-12-10T21:30:00.000Z";

const PAGE = `<h3 class="m-hdgLv3__hdg">新着情報</h3></div><ul class="m-listLink">
<li><a href="/stf/newpage_76329.html">ラベル表示・ＳＤＳ等交付の義務対象物質に関する労働安全衛生法関係法令の見直しの検討に係る意見聴取について<span class="m-icnNew">NEW</span></a></li>
<li><a href="/stf/newpage_72235.html">令和８年度SDS電子化補助金</a></li>
<li><a href="https://www.mhlw.go.jp/content/11300000/001663302.pdf">代替化学名等作成マニュアル</a></li>
<li><a href="/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/newpage_00011.html">「通知対象物に係る代替化学名等の通知に関する指針」について（公示）</a></li>
<li><a href="/stf/seisakunitsuite/bunya/0000046255.html">化学物質管理に関する相談窓口のご案内（ラベル・SDS・リスクアセスメントについて）</a></li>
</ul><h3>新たな化学物質規制</h3><ul><li><a href="/x.html">関連情報</a></li></ul>`;
const D1 = `<h1>ラベル表示・ＳＤＳ等交付の義務対象物質…意見聴取について</h1><p>令和７年３月31日までに分類…</p>
<p>意見陳述を希望する者は…文書を令和８年10月19日（月）まで（必着）に６の担当窓口あてメール又は郵送にて提出してください。</p><p>ページの先頭へ</p>`;
const D5 = `<h1>「通知対象物に係る代替化学名等の通知に関する指針」に関する公示</h1><p>令和８年２月20日 公示</p><p>令和８年４月１日から適用</p>`;

describe("화면 읽기", () => {
  it("新着 줄: 제목(전각 숫자 그대로)·주소·PDF·NEW, 다른 칸은 읽지 않음", () => {
    const r = parseShinchaku(PAGE)!;
    expect(r).toHaveLength(5);
    expect(r[0]).toMatchObject({ url: "https://www.mhlw.go.jp/stf/newpage_76329.html", isNew: true, pdf: false });
    expect(r[0].title.endsWith("意見聴取について")).toBe(true);
    expect(r[1].title).toBe("令和８年度SDS電子化補助金");
    expect(r[2].pdf).toBe(true);
    expect(parseShinchaku("<html>x</html>")).toBeNull();
  });
  it("연결 화면: 의견 마감(…まで（必着）)·본문 첫 날짜", () => {
    expect(parseMhlwDetail(D1)).toMatchObject({ deadline: "2026-10-19", commentFrom: null });
    expect(parseMhlwDetail(D5)).toMatchObject({ firstDate: "2026-02-20", deadline: null });
  });
});

describe("분류", () => {
  it("대체화학명이 먼저(通知対象物가 있어도), 라벨·SDS 는 対象物質·見直し 등이 같이 있을 때만, 보조금·상담 안내·세미나는 저장 안 함", () => {
    expect(classifyMhlw("「通知対象物に係る代替化学名等の通知に関する指針」について（公示）", ITEMS)).toMatchObject({ kind: "altName" });
    expect(classifyMhlw("代替化学名等作成マニュアル", ITEMS)).toMatchObject({ kind: "altName" });
    const label = classifyMhlw("ラベル表示・ＳＤＳ等交付の義務対象物質…見直しの検討に係る意見聴取について", ITEMS)!;
    expect(mhlwKind(label)).toBe("라벨·SDS 대상물질 의견 모집");
    expect(classifyMhlw("化学物質管理に関する相談窓口のご案内（ラベル・SDS・リスクアセスメントについて）", ITEMS)).toBeNull();
    expect(classifyMhlw("令和８年度SDS電子化補助金", ITEMS)).toBeNull();
    expect(classifyMhlw("ＳＤＳ情報交換のための標準的フォーマット等の公開について", ITEMS)).toBeNull();
    expect(classifyMhlw("特定化学物質障害予防規則の一部を改正する省令について", ITEMS)).toMatchObject({ kind: "rule" });
    expect(classifyMhlw("水酸化ナトリウムの取扱いに関する通知", ITEMS)).toMatchObject({ kind: "item", itemNos: [5] });
  });
});

describe("계획", () => {
  const rows = parseShinchaku(PAGE)!;
  const details = new Map([
    ["https://www.mhlw.go.jp/stf/newpage_76329.html", parseMhlwDetail(D1)],
    ["https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/newpage_00011.html", parseMhlwDetail(D5)],
  ]);
  const run = (prev: ReturnType<typeof mhlwStateOf>[] | null, list: MhlwNews[] = rows, known = new Set<string>()) =>
    planMhlw({ rows: list, prev, details, items: ITEMS, egovRecent: [], known, now: NOW });

  it("첫 실행: 날짜를 읽은 남길 줄만 기준 등록(PDF 매뉴얼은 상태만), 화학물질 전반, 알림 없음 표시", () => {
    expect(mhlwDetailTargets(rows, null, ITEMS, new Set()).map((r) => r.url.split("/").pop())).toEqual(["newpage_76329.html", "newpage_00011.html"]);
    const p = run(null);
    expect(p.docs.map((d) => [d.doc_type, d.published_on])).toEqual([
      ["라벨·SDS 대상물질 의견 모집", "2026-10-19"],
      ["대체화학명 지침", "2026-02-20"],
    ]);
    expect(p.docs[0].matched_terms).toEqual(expect.arrayContaining(["화학물질 전반", "기준 등록"]));
    expect(p.docs[0].summary).toContain("의견 마감: 2026-10-19");
    expect(p.docs[0].first_seen_at).toBe("2026-10-19T00:00:00.000Z");
    expect(p.skipped.some((s) => s.startsWith("代替化学名等作成マニュアル"))).toBe(true);
  });

  it("매일: 처음 보는 줄만(찾은 날), 이미 저장한 열쇠는 다시 넣지 않음", () => {
    const prev = rows.map(mhlwStateOf);
    expect(run(prev).docs).toEqual([]);
    const fresh: MhlwNews = { title: "特定化学物質障害予防規則等の一部を改正する省令の施行について", url: "https://www.mhlw.go.jp/stf/newpage_80000.html", pdf: false, isNew: true };
    const p = run(prev, [fresh, ...rows]);
    expect(p.docs.map((d) => [d.doc_type, d.published_on, d.first_seen_at])).toEqual([["작업장 화학물질 규칙 개정", "2026-12-11", NOW]]);
    expect(run(prev, [fresh, ...rows], new Set([mhlwKey(fresh.url)])).docs).toEqual([]);
  });

  it("운영 --baseline: 06:30 이 먼저 상태만 남긴 뒤에도 2줄이 기준 등록(알림 없음)으로 들어가고, 다시 돌리면 0줄", async () => {
    const { runMhlwCheck } = await import("./jp-mhlw");
    const { createMhlwSample } = await import("../_adapters/overseas/jp-mhlw/sample");
    const inserted: { doc_key: string; matched_terms: string[] }[] = [];
    const stateNote = mhlwNoteWithState("매일", rows); // 06:30 이 남긴 상태(줄 없음)
    // 필요한 만큼만 흉내 낸 DB(collection_runs 읽기, 문서 열쇠 읽기·넣기, e-Gov 줄 없음)
    const q = (data: unknown[]) => {
      const chain: Record<string, unknown> = {};
      for (const k of ["select", "eq", "order", "limit", "gte", "or"]) chain[k] = () => chain;
      chain.then = (ok: (v: { data: unknown[]; error: null }) => void) => ok({ data, error: null });
      return chain;
    };
    const db = {
      from: (t: string) =>
        t === "collection_runs"
          ? q([{ success: true, note: stateNote, started_at: "2026-12-10T21:30:00Z" }])
          : { ...q(inserted.map((d) => ({ doc_key: d.doc_key, title: "", url: "" }))), insert: async (rs: typeof inserted) => (inserted.push(...rs), { error: null }) },
    } as never;
    const adapter = () => createMhlwSample({ page: PAGE, details: { "https://www.mhlw.go.jp/stf/newpage_76329.html": D1, "https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/newpage_00011.html": D5 } });
    // 상태만 있는 날 보통 실행은 0줄
    expect((await runMhlwCheck({ db, adapter: adapter(), items: ITEMS, dryRun: false, log: () => {} })).plan!.docs).toEqual([]);
    const r = await runMhlwCheck({ db, adapter: adapter(), items: ITEMS, dryRun: false, forceBaseline: true, log: () => {} });
    expect(r.plan!.docs.map((d) => d.doc_type)).toEqual(["라벨·SDS 대상물질 의견 모집", "대체화학명 지침"]);
    expect(inserted.every((d) => d.matched_terms.includes("기준 등록"))).toBe(true); // 기준 등록 = 카드·메일·"새 문서"에 넣지 않음
    const again = await runMhlwCheck({ db, adapter: adapter(), items: ITEMS, dryRun: false, forceBaseline: true, log: () => {} });
    expect(again.plan!.docs).toEqual([]);
    expect(inserted).toHaveLength(2);
  });

  it("지난 상태 = STATE 가 있는 가장 최근 성공 기록", () => {
    const note = mhlwNoteWithState("매일", rows);
    expect(mhlwLatestState([
      { success: true, note, started_at: "2026-12-09T21:30:00Z" },
      { success: false, note: "계획 없음", started_at: "2026-12-10T21:30:00Z" },
    ])).toEqual(rows.map(mhlwStateOf));
  });

  it("상세: 마감이 지났으면 '(마감 지남)'(보일 때 계산)", () => {
    expect(mhlwSummaryText("분류: x\n의견 마감: 2026-10-19", "2026-12-11")).toBe("분류: x\n의견 마감: 2026-10-19 (마감 지남)");
    expect(mhlwSummaryText("의견 마감: 2026-12-31", "2026-12-11")).toBe("의견 마감: 2026-12-31");
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: MHLW_RUN_SOURCE, startedAt: NOW, success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 일본 후생노동성 직장 화학물질 대책(mhlw.go.jp)", key: "" }]);
  });
});
