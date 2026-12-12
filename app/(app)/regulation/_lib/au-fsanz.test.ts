// 호주·뉴질랜드 식품기준청(FSANZ) 시험(102단계). 사이트에 요청하지 않는다: RSS 는 실제 모양을 본뜬 작은 가짜 글, DB 는 가짜 객체. 직원·업체 이름은 가명.
import { describe, expect, it } from "vitest";
import { parseFsanzFeed } from "../_adapters/overseas/au-fsanz/parse";
import { createFsanzSample } from "../_adapters/overseas/au-fsanz/sample";
import type { FsanzAdapter, FsanzCond, FsanzFeedKey } from "../_adapters/overseas/au-fsanz/types";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { FSANZ_RUN_SOURCE, fsanzMatchItem, fsanzNoteWithState, fsanzStateFromNote, runFsanzCheck, type FsanzState } from "./au-fsanz";
import { fsanzIsReference, fsanzSummaryText } from "./au-fsanz-view";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z"); // 서울 2026-12-11 06:30

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** RSS 글 하나: 설명에 직원 계정 span·작성 시각·Published·본문(실제 모양) */
const item = (title: string, published: string, bodyHtml: string, link = `https://www.foodstandards.gov.au/x/${encodeURIComponent(title.slice(0, 12))}`) => `<item>
  <title>${esc(title)}</title><link>${link}</link>
  <description>${esc(`<span class="field field--name-uid field--type-entity-reference field--label-hidden"><span lang about="https://www.foodstandards.gov.au/members/1" typeof="schema:Person" property="schema:name" datatype>staff.a1</span></span>
  <span class="field field--name-created field--type-created field--label-hidden"><time datetime="2026-11-24T15:18:52+11:00" class="datetime">Tue, 24/11/2026 - 15:18</time> </span>
  <div class="field field-publish-date field-type-datetime"><div id="publish-date" class="field-label"> Published <time datetime="2026-12-04T11:00:00Z" class="datetime">${published}</time></div></div>
  <div class="field field-components">${bodyHtml}</div>`)}</description>
  <dc:creator>staff.a1</dc:creator></item>`;
const rss = (...items: string[]) => `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>t</title>${items.join("")}</channel></rss>`;
const li = (num: string, title: string) => `<li><a href="https://www.foodstandards.gov.au/food-standards-code/applications/${num.toLowerCase()}-x">${num} - ${title}</a></li>`;

const APPS = rss(
  item("A1350 - Lysophospholipase from Trichoderma reesei for use as a processing aid", "28 April 2026", "<p>… to produce glucose syrups and other starch hydrolysates. Submitted by A-2 Pty Ltd.</p>"),
  item("Application A1016 - Ammonium Chloride as a Food Additive", "21 June 2013", "<p>To permit ammonium chloride as a food additive.</p>"),
  item("A1400 - Mineral salts as food additives", "1 March 2026", "<p>This application seeks approval for potassium nitrate as a food additive.</p>"),
  item("A1401 - Enzyme from bacteria as a processing aid", "2 March 2026", "<p>Uses potassium nitrate during fermentation.</p>"),
);
const circular = (no: string, published: string, html: string) => item(`Notification Circular ${no}`, published, html, `https://www.foodstandards.gov.au/food-standards-code/circulars/notification-circular-${no}`);
const CIRC_OLD = rss(circular("400-26", "1 January 2026", `<h5>New applications and proposals</h5><ul>${li("A1400", "Mineral salts as food additives")}</ul>`));
const CIRC_NEW = rss(
  circular("425-26", "11 December 2026", `<h6>Approval - Food Ministers' Meeting notification</h6><p>FSANZ has approved …</p><ul>${li("A1016", "Ammonium Chloride as a Food Additive")}</ul>
    <h4>Call for submissions</h4><p>… via the FSANZ Consultation Hub by <strong>11:59pm (Canberra time) Monday 12 April 2027.</strong></p><ul>${li("A1400", "Mineral salts as food additives")}${li("A1401", "Enzyme from bacteria as a processing aid")}</ul>`),
  ...[CIRC_OLD.match(/<item>[\s\S]*<\/item>/)![0]],
);
const GAZ = rss(item("Amendment No. 260", "20 December 2026", `<p>These amendments result from the following applications:</p><ul>${li("A1016", "Ammonium Chloride as a Food Additive")}</ul>`, "https://www.foodstandards.gov.au/food-standards-code/gazette/amendment-no-260"));
const EMPTY_GAZ = rss(item("Amendment No. 250", "9 June 2026", "<p>These amendments result from the following applications:</p><ul></ul>", "https://www.foodstandards.gov.au/food-standards-code/gazette/amendment-no-250"));
const PROPS = rss(item("P1067 - Health Star Rating System", "21 April 2026", "<p>Labelling.</p>"));

function fakeDb(state: { runs?: { success: boolean; note: string; started_at: string }[]; keys?: string[] } = {}) {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    from(table: string) {
      let like: string | null = null;
      const result = (n?: number) => {
        if (table === "collection_runs") {
          const runs = (state.runs ?? []).filter((r) => !like || r.note.includes(like)).sort((a, b) => (a.started_at < b.started_at ? 1 : -1));
          return { data: n ? runs.slice(0, n) : runs, error: null };
        }
        return { data: (state.keys ?? []).map((doc_key) => ({ doc_key })), error: null };
      };
      const q = {
        select: () => q,
        eq: () => q,
        like: (c: string, p: string) => (c === "note" && (like = p.replace(/%/g, "")), q),
        order: () => q,
        limit: (n: number) => Promise.resolve(result(n)),
        insert: (rows: Record<string, unknown>[]) => (inserted.push(...rows), Promise.resolve({ error: null })),
      };
      return q;
    },
  };
  return { db: db as never, inserted };
}
const run = async (adapter: FsanzAdapter, prev: FsanzState | null, extra: { baseline?: boolean; since?: string; keys?: string[] } = {}) => {
  const { db, inserted } = fakeDb({ runs: prev ? [{ success: true, note: fsanzNoteWithState("매일", prev), started_at: "2026-12-09T21:30:00Z" }] : [], keys: extra.keys });
  const notes: { success: boolean; note: string }[] = [];
  const r = await runFsanzCheck({ db, adapter, items: ITEMS, dryRun: false, baseline: extra.baseline, since: extra.since, now: NOW, log: () => {}, record: async (x) => void notes.push(x) });
  return { r, inserted, notes, state: fsanzStateFromNote(notes[0]?.note) };
};
const first = () => run(createFsanzSample({ applications: APPS, proposals: PROPS, circulars: CIRC_OLD, gazette: EMPTY_GAZ }), null);

describe("맞춤 규칙(제목 기본, 식품첨가물 제목만 본문, glucose oxidase·glucose syrup 제외)", () => {
  const apps = parseFsanzFeed("applications", APPS)!;
  const by = (num: string) => apps.find((a) => a.num === num)!;
  it("A1350(포도당 시럽 잡음)은 안 걸린다", () => {
    expect(fsanzMatchItem(by("A1350"), ITEMS)).toEqual([]);
    // 식품첨가물 제목이어서 본문까지 봐도 glucose syrup 은 빼고 맞춘다
    expect(fsanzMatchItem({ title: "A1999 - Sweetener as a food additive", body: "made from glucose syrups" }, ITEMS)).toEqual([]);
    expect(fsanzMatchItem({ title: "A1998 - Glucose oxidase as a processing aid", body: "" }, ITEMS)).toEqual([]);
  });
  it('"Ammonium Chloride as a Food Additive" 같은 제목은 걸린다(예전 제목 "Application A1016 - …" 도 번호를 읽음)', () => {
    expect(by("A1016").num).toBe("A1016");
    expect(fsanzMatchItem(by("A1016"), ITEMS)).toEqual([{ no: 6, terms: ["ammonium chloride"] }]);
  });
  it("물질 이름이 본문에만 있으면: 식품첨가물 제목이면 걸리고, 아니면 안 걸린다", () => {
    expect(fsanzMatchItem(by("A1400"), ITEMS).map((h) => h.no)).toEqual([18]);
    expect(fsanzMatchItem(by("A1401"), ITEMS)).toEqual([]);
  });
});

describe("RSS 읽기", () => {
  it("직원 계정·작성 시각은 본문에서 빠지고, 게시일·번호·짧은 열쇠를 읽는다", () => {
    const a = parseFsanzFeed("applications", APPS)!;
    expect(a.map((x) => x.id)).toEqual(["A1350", "A1016", "A1400", "A1401"]);
    expect(a[0].published).toBe("2026-04-28");
    expect(a.every((x) => !x.body.includes("staff.a1") && !x.body.includes("15:18"))).toBe(true);
  });
  it("회람: 제목 칸(<h4>·<h5>·<h6>)별 단계와 의견 마감일(요일이 붙어도)", () => {
    const c = parseFsanzFeed("circulars", CIRC_NEW)!;
    expect(c[0].id).toBe("NC425-26");
    expect(c[0].refs.map((r) => [r.num, r.stage, r.deadline])).toEqual([
      ["A1016", "approval", null],
      ["A1400", "consult", "2027-04-12"],
      ["A1401", "consult", "2027-04-12"],
    ]);
    expect(parseFsanzFeed("gazette", GAZ)![0].refs.map((r) => [r.num, r.stage])).toEqual([["A1016", "gazette"]]);
  });
});

describe("실행", () => {
  it("첫 실행: 지금 본 글·ETag·걸린 번호만 기억(줄 없음)", async () => {
    const { inserted, state } = await first();
    expect(inserted).toEqual([]);
    expect(Object.keys(state!.hits).sort()).toEqual(["A1016", "A1400"]);
    expect(state!.seen.circulars).toEqual(["NC400-26"]);
    expect(state!.cond.applications).toEqual({ etag: '"applications-1"', lastModified: null });
  });

  it("새 회람: 걸린 번호의 승인·의견 수렴(마감일) 줄, 안 걸린 번호(A1401)는 없음. 관보 게재도 줄. 같은 번호+단계는 한 번만", async () => {
    const prev = (await first()).state!;
    const adapter = createFsanzSample({ circulars: CIRC_NEW, gazette: GAZ }, ["applications", "proposals"]);
    const { inserted } = await run(adapter, prev);
    expect(inserted.map((d) => [d.doc_key, d.doc_type, d.published_on, d.item_nos])).toEqual([
      ["fsanz:A1016@approval", "호주·뉴질랜드 식품기준 승인", "2026-12-11", [6]],
      ["fsanz:A1400@consult", "호주·뉴질랜드 식품기준 의견 수렴", "2026-12-11", [18]],
      ["fsanz:A1016@gazette", "호주·뉴질랜드 식품기준 관보 게재", "2026-12-20", [6]],
    ]);
    const s = String(inserted[1].summary);
    expect(s).toContain("번호: A1400 (신청)");
    expect(s).toContain("날짜: 2026-12-11 (Notification Circular 425-26)");
    expect(s).toContain("\n의견 마감: 2027-04-12\n");
    expect(s).not.toMatch(/staff\.a1|A-2 Pty/); // 직원·업체 이름은 저장하지 않음
    expect(inserted[0].title).toBe("Application A1016 - Ammonium Chloride as a Food Additive");
    const again = await run(createFsanzSample({ circulars: CIRC_NEW, gazette: GAZ }, ["applications", "proposals"]), prev, { keys: inserted.map((d) => String(d.doc_key)) });
    expect(again.inserted).toEqual([]);
  });

  it("조건부 요청: 지난 ETag·Last-Modified 를 붙이고, 304 면 그 RSS 는 지난 상태 그대로", async () => {
    const prev: FsanzState = { cond: { applications: { etag: '"e1"', lastModified: "Thu, 10 Dec 2026 08:23:53 GMT" } }, seen: { applications: ["A1016"] }, hits: { A1016: { items: [6], terms: ["ammonium chloride"], title: "A1016", url: "u" } } };
    const sent: (FsanzCond | null)[] = [];
    const adapter: FsanzAdapter = {
      mode: "sample",
      calls: 0,
      async feed(key: FsanzFeedKey, cond: FsanzCond | null) {
        sent.push(cond);
        return { notModified: true, cond: cond ?? { etag: null, lastModified: null } };
      },
    };
    const { inserted, state, r } = await run(adapter, prev);
    expect(sent[0]).toEqual({ etag: '"e1"', lastModified: "Thu, 10 Dec 2026 08:23:53 GMT" });
    expect(inserted).toEqual([]);
    expect(state!.seen).toEqual(prev.seen);
    expect(state!.hits).toEqual(prev.hits);
    expect(r.plan!.feeds.map((f) => f.status)).toEqual(["안 바뀜(304)", "안 바뀜(304)", "안 바뀜(304)", "안 바뀜(304)"]);
  });

  it("--baseline --since: since 이후 게시 글만 '기준 등록' 줄(참고 줄 → 카드·메일에 안 들어감)", async () => {
    const { inserted } = await run(createFsanzSample({ applications: APPS, proposals: PROPS, circulars: CIRC_NEW, gazette: EMPTY_GAZ }), null, { baseline: true, since: "2026-01-01" });
    expect(inserted.map((d) => d.doc_key)).toEqual(["fsanz:A1400@open", "fsanz:A1016@approval", "fsanz:A1400@consult"]);
    expect(inserted.every((d) => (d.matched_terms as string[]).includes("기준 등록"))).toBe(true);
    expect(fsanzIsReference(inserted[0].matched_terms as string[])).toBe(true);
    expect(fsanzIsReference(["ammonium chloride"])).toBe(false);
  });

  it("의견 마감이 지나면 상세에 '(마감 지남)'", () => {
    expect(fsanzSummaryText("단계: 의견 수렴\n의견 마감: 2026-12-01\n걸린 품목: x", "2026-12-11")).toContain("의견 마감: 2026-12-01 (마감 지남)");
    expect(fsanzSummaryText("의견 마감: 2027-04-12", "2026-12-11")).toBe("의견 마감: 2027-04-12");
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: FSANZ_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 호주·뉴질랜드 식품기준청(FSANZ)", key: "" }]);
  });
});
