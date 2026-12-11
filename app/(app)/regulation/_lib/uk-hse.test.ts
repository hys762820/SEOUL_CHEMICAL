// 영국 HSE 화학물질 목록 갱신 시험(99단계). 사이트에 요청하지 않는다: 화면은 실제 모양을 본뜬 작은 가짜 HTML, DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import { hseBlockedReason } from "../_adapters/overseas/uk-hse/real";
import { parseHsePage } from "../_adapters/overseas/uk-hse/parse";
import { createHseSample } from "../_adapters/overseas/uk-hse/sample";
import { HseStopError } from "../_adapters/overseas/uk-hse/real";
import { BROAD_LABEL } from "./chem-broad";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { UK_HSE_RUN_SOURCE, hseNoteWithState, hseStateFromNote, runHseCheck, type HseState } from "./uk-hse";
import { UK_HSE_DATE_ONLY, ukHseIsReference } from "./uk-hse-view";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z"); // 서울 2026-12-11 06:30

/** 실제 화면 모양: 머리말·옆 칸·쿠키 안내는 본문 밖, 꼬리말 lastUpdated 에 날짜 */
const page = (o: { footer?: string; body?: string; dates?: string; extraOutside?: string } = {}) => `<!DOCTYPE html><html><body>
<div id="cookie-banner">We use cookies ${o.extraOutside ?? ""}</div>
<header>HSE menu</header>
<main id="contentContainer" class="twoThirdsOneThird">
 <div id="pageContainer">
  <div class="hse-grid-column-two-thirds hse-page-contents" id="page-contents">
   <h1>The GB mandatory classification and labelling list (GB MCL List)</h1>
   <p class="hse-lede-text">The GB MCL List gives information on the classification and hazard labelling of a substance.</p>
   ${o.dates ?? "<dl> <dt>Published:</dt> <dd>17 February 2025</dd> <dt>Last updated:</dt> <dd>22 September 2025</dd> </dl>"}
   <h2>Documents</h2>
   <div class="hse-document"><h3><a href="../assets/docs/mcl-list.xlsx">The GB MCL List</a></h3><dl><dt>Type and file size</dt><dd>.xlsx, 902KB</dd></dl></div>
   <h2>Details</h2>
   <p>If you&rsquo;re classifying a substance, you must use the mandatory classification.</p>
   ${o.body ?? ""}
  </div>
  <aside id="sidebarAside">Related links ${o.extraOutside ?? ""}</aside>
 </div>
</main>
<footer>All content is available under the Open Government Licence v3.0</footer>
<section id="lastUpdated" aria-label="Last updated"> <!-- InstanceBeginEditable name="updated" -->Updated: <!-- #BeginDate format:IS1 -->${o.footer ?? "2025-09-22"}<!-- #EndDate --><!-- InstanceEndEditable --> </section>
</body></html>`;

const ALL = (o: Parameters<typeof page>[0] = {}, mcl: Parameters<typeof page>[0] = o) => ({ mcl: page(mcl), candidate: page(o), authorisation: page(o), restrictions: page(o) });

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
/** 지난 상태 = 같은 화면을 한 번 읽어 둔 것 */
async function stateOf(pages: ReturnType<typeof ALL>): Promise<HseState> {
  const notes: string[] = [];
  await runHseCheck({ db: fakeDb().db, adapter: createHseSample(pages), items: ITEMS, dryRun: false, now: new Date("2026-12-09T21:30:00Z"), log: () => {}, record: async (x) => void notes.push(x.note) });
  return hseStateFromNote(notes[0])!;
}
const run = async (pages: ReturnType<typeof ALL> | Record<string, string | Error>, prev: HseState | null, extra: { baseline?: boolean; keys?: string[] } = {}) => {
  const { db, inserted } = fakeDb({ runs: prev ? [{ success: true, note: hseNoteWithState("매일", prev), started_at: "2026-12-09T21:30:00Z" }] : [], keys: extra.keys });
  const notes: { success: boolean; note: string }[] = [];
  const adapter = createHseSample(pages);
  const r = await runHseCheck({ db, adapter, items: ITEMS, dryRun: false, baseline: extra.baseline, now: NOW, log: () => {}, record: async (x) => void notes.push(x) });
  return { r, inserted, notes, adapter };
};

describe("화면 읽기", () => {
  it("꼬리말 날짜·본문 날짜·파일 이름을 읽고, 본문 글은 #page-contents 만(머리말·옆 칸·쿠키 안내 빼고) 공백을 하나로", () => {
    const p = parseHsePage(page({ footer: "2026-05-14" }))!;
    expect(p.footerDate).toBe("2026-05-14");
    expect(p.bodyDates).toEqual([
      { label: "Published", value: "17 February 2025" },
      { label: "Last updated", value: "22 September 2025" },
    ]);
    expect(p.docs).toEqual(["The GB MCL List"]);
    expect(p.text).toContain("Type and file size .xlsx, 902KB");
    expect(p.text).toContain("If you’re classifying");
    expect(p.text).not.toMatch(/cookies|HSE menu|Related links|Open Government/);
    expect(p.text).not.toMatch(/\s{2}|\n/);
  });

  it("본문 칸이 없으면 null(화면 모양이 바뀜)", () => {
    expect(parseHsePage("<html><body><p>no content</p></body></html>")).toBeNull();
  });

  it("엑셀·/data·/search·HSE 밖은 부르지 않는다(HEAD 도 이 함수로 막힘)", () => {
    expect(hseBlockedReason("https://www.hse.gov.uk/chemical-classification/assets/docs/mcl-list.xlsx")).toContain("파일");
    expect(hseBlockedReason("https://www.hse.gov.uk/reach/assets/docs/candidate-list.xls")).toContain("파일");
    expect(hseBlockedReason("https://www.hse.gov.uk/data/x.htm")).toContain("robots");
    expect(hseBlockedReason("https://www.hse.gov.uk/search/index.htm")).toContain("robots");
    expect(hseBlockedReason("https://www.gov.uk/x.htm")).toContain("HSE 밖");
    expect(hseBlockedReason("https://www.hse.gov.uk/reach/candidate-list.htm")).toBeNull();
  });
});

describe("바뀜 판단", () => {
  it("첫 실행: 4개 목록의 날짜·지문만 기억(줄 없음), 요청 4번", async () => {
    const { r, inserted, notes, adapter } = await run(ALL(), null);
    expect([inserted.length, adapter.calls]).toEqual([0, 4]);
    expect(r.plan!.lists.map((l) => l.status)).toEqual(["처음 기억(줄 없음)", "처음 기억(줄 없음)", "처음 기억(줄 없음)", "처음 기억(줄 없음)"]);
    expect(Object.keys(hseStateFromNote(notes[0].note)!)).toEqual(["mcl", "candidate", "authorisation", "restrictions"]);
  });

  it("그대로면 줄 없음. 공백·줄바꿈·본문 밖(쿠키 안내 등)만 바뀐 것도 그대로", async () => {
    const prev = await stateOf(ALL());
    const same = ALL({ extraOutside: "new cookie text 2026" });
    same.mcl = same.mcl.replace("<p>If you", "<p>\n\n   If   you");
    const { inserted, r } = await run(same, prev);
    expect(inserted).toEqual([]);
    expect(r.plan!.lists.every((l) => l.status === "그대로")).toBe(true);
  });

  it("꼬리말 날짜만 바뀌고 지문이 그대로면 줄을 만들고 상세에 '화면 수정일만 바뀜, 바뀐 내용은 원문에서 확인'", async () => {
    const prev = await stateOf(ALL());
    const { inserted } = await run(ALL({}, { footer: "2026-12-10" }), prev);
    expect(inserted.map((d) => [d.title, d.doc_type, d.published_on, d.item_nos])).toEqual([["영국 화학물질 목록 갱신: GB MCL List", "영국 화학물질 목록 갱신", "2026-12-10", []]]);
    const s = String(inserted[0].summary);
    expect(s).toContain(UK_HSE_DATE_ONLY);
    expect(s).toContain("화면 수정일: 2026-12-10 (지난번 2025-09-22)");
    expect(s).toContain("본문 날짜: Published 17 February 2025 · Last updated 22 September 2025");
    expect(inserted[0].matched_terms).toEqual(["GB MCL List", "화학물질 전반"]);
    expect(inserted[0].title_ko).toBe("영국 화학물질 목록 갱신: GB MCL List"); // 번역하지 않음
  });

  it("본문 글이 바뀌면 새로 생긴 글·빠진 글, 크기 글자만 바뀌어도 줄", async () => {
    const prev = await stateOf(ALL());
    const { inserted } = await run(ALL({}, { body: "<p>From 21 May 2026, the technical notes have been moved into the GB MCL list.</p>" }), prev);
    expect(inserted.length).toBe(1);
    expect(String(inserted[0].summary)).toContain("새로 생긴 글: From 21 May 2026, the technical notes have been moved into the GB MCL list.");
    expect(String(inserted[0].summary)).not.toContain(UK_HSE_DATE_ONLY);
    const size = ALL();
    size.candidate = size.candidate.replace("902KB", "911KB");
    const r2 = await run(size, prev);
    expect(r2.inserted.map((d) => d.title)).toEqual(["영국 화학물질 목록 갱신: UK REACH Candidate List"]);
  });

  it("본문에 우리 품목 영어 이름이 새로 나오면 그 품목(관련 품목), 58단계 '화학 전반' 글자는 쓰지 않음", async () => {
    const prev = await stateOf(ALL());
    const { inserted } = await run(ALL({}, { body: "<p>Sodium hydroxide entry has been updated.</p>" }), prev);
    expect(inserted[0].item_nos).toEqual([5]);
    expect(inserted[0].matched_terms).not.toContain(BROAD_LABEL);
    expect(inserted[0].matched_terms).not.toContain("화학물질 전반");
    expect(String(inserted[0].summary)).toContain("본문에 나온 우리 품목: ");
  });

  it("같은 줄은 열쇠로 한 번만", async () => {
    const prev = await stateOf(ALL());
    const first = await run(ALL({}, { footer: "2026-12-10" }), prev);
    const again = await run(ALL({}, { footer: "2026-12-10" }), prev, { keys: [String(first.inserted[0].doc_key)] });
    expect(again.inserted).toEqual([]);
  });
});

describe("기준 등록·실패·화면 규칙", () => {
  it("--baseline: 꼬리말 날짜가 올해인 목록만 '기준 등록' 줄(올해 날짜가 든 글 포함), 처음 본 날 = 그 날짜 09:00", async () => {
    const pages = ALL({ footer: "2025-09-12" }, { footer: "2026-05-14", body: "<p>From 21 May 2026, the technical notes have been moved into the GB MCL list.</p>" });
    pages.candidate = page({ footer: "2026-03-09" });
    const { inserted, r } = await run(pages, null, { baseline: true });
    expect(inserted.map((d) => [d.title, d.published_on, d.first_seen_at])).toEqual([
      ["영국 화학물질 목록 갱신: GB MCL List", "2026-05-14", "2026-05-14T00:00:00.000Z"],
      ["영국 화학물질 목록 갱신: UK REACH Candidate List", "2026-03-09", "2026-03-09T00:00:00.000Z"],
    ]);
    expect(inserted[0].matched_terms).toEqual(["GB MCL List", "화학물질 전반", "기준 등록"]);
    expect(String(inserted[0].summary)).toContain("올해 날짜가 든 글: From 21 May 2026");
    expect(r.plan!.lists.map((l) => l.status)).toEqual(["기준 등록 줄(화면 수정일 2026-05-14)", "기준 등록 줄(화면 수정일 2026-03-09)", "기억만(화면 수정일 2025-09-12, 올해 아님)", "기억만(화면 수정일 2025-09-12, 올해 아님)"]);
  });

  it("카드·메일: 기준 등록 줄만 참고(빠짐), 목록 갱신 줄은 알림", () => {
    // overseas-screen.ts isReferenceDoc 의 uk-hse 조건이 이 함수를 부른다
    expect(ukHseIsReference(["GB MCL List", "화학물질 전반", "기준 등록"])).toBe(true);
    expect(ukHseIsReference(["GB MCL List", "화학물질 전반"])).toBe(false);
  });

  it("막히면(403) 그날은 멈추고, 못 받은 목록은 지난 상태를 이어 써서 다음 날 다시", async () => {
    const prev = await stateOf(ALL());
    const pages = { ...ALL(), candidate: new HseStopError("HTTP 403: hse.gov.uk 가 요청을 막음, 오늘은 멈춤") };
    const { r, notes, inserted } = await run(pages, prev);
    expect(inserted).toEqual([]);
    expect(notes[0].success).toBe(false);
    expect(r.plan!.lists.map((l) => l.status.split(":")[0])).toEqual(["그대로", "받지 못함", "받지 못함", "받지 못함"]);
    expect(hseStateFromNote(notes[0].note)).toEqual(prev);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: UK_HSE_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "HTTP 503" })).toEqual([{ label: "해외 규제 · 영국 HSE 화학물질 목록(hse.gov.uk)", key: "" }]);
  });
});

describe("111단계: 06:30 시간 상한", () => {
  it("상한을 넘으면 저장하지 않고 실패로 남기며 상태를 넘기지 않는다(다음 날 다시)", async () => {
    const prev = await stateOf(ALL());
    const changed = ALL({}, { footer: "2026-12-10" }); // 상한이 없으면 줄 1개가 생기는 화면(위 시험)
    const { db, inserted } = fakeDb({ runs: [{ success: true, note: hseNoteWithState("매일", prev), started_at: "2026-12-09T21:30:00Z" }] });
    const notes: { success: boolean; error?: string; note: string }[] = [];
    const r = await runHseCheck({ db, adapter: createHseSample(changed), items: ITEMS, dryRun: false, now: NOW, timeLimitMs: -1, log: () => {}, record: async (x) => void notes.push(x) });
    expect(inserted).toEqual([]);
    expect(r.errors).toContain("시간 초과(출처 상한 0초), 다음 날 다시");
    expect(notes[0].success).toBe(false);
    expect(hseStateFromNote(notes[0].note)).toBeNull();
  });
  it("상한 안이면 예전과 같다", async () => {
    const { notes } = await run(ALL(), null);
    expect(notes[0].success).toBe(true);
  });
});
