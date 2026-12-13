// 최초 게시일 채우기(2026-12-12, 1.5단계). 메모리 표와 모의 응답만 쓴다(DB·외부 요청 없음).
import { describe, expect, it } from "vitest";
import { PoliteClient, SITE_BY_SOURCE, SiteStopError } from "../_adapters/overseas/common";
import { FIRST_PUBLISHED_MAX, fillFirstPublished, pickMissing } from "./first-published";
import { isNewOverseasDoc, overseasDocClass } from "./overseas-new-doc";

type Row = { id: number; source: string; doc_key: string; is_active: boolean; enacted_on: string | null; first_seen_at: string; title: string };
const rowsOf = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: i + 1, source: "uk-govuk", doc_key: `/d${i + 1}`, is_active: true, enacted_on: null, first_seen_at: "2026-01-01", title: `t${i + 1}` }));

/** 쓰는 조건(eq·is)을 그대로 흉내 내는 작은 표 */
function fakeDb(rows: Row[], onUpdate: (patch: Partial<Row>) => void = () => {}) {
  const build = (patch: Partial<Row> | null) => {
    const conds: ((r: Row) => boolean)[] = [];
    const q = {
      select: () => q,
      eq: (k: keyof Row, v: unknown) => (conds.push((r) => r[k] === v), q),
      is: (k: keyof Row, v: unknown) => (conds.push((r) => r[k] === v), q),
      order: () => q,
      limit: () => q,
      then: (res: (v: { data: Row[]; error: null }) => void) => {
        const hit = rows.filter((r) => conds.every((c) => c(r)));
        if (patch) {
          onUpdate(patch);
          for (const r of hit) Object.assign(r, patch);
        }
        res({ data: hit.map((r) => ({ ...r })), error: null });
      },
    };
    return q;
  };
  return { from: () => ({ select: () => build(null), update: (p: Partial<Row>) => build(p) }) } as never;
}
const run = (rows: Row[], ask: (k: string) => Promise<string | null>, o: { today?: string; dryRun?: boolean; onUpdate?: (p: Partial<Row>) => void } = {}) =>
  fillFirstPublished({ db: fakeDb(rows, o.onUpdate), table: "t", adapter: { fetchFirstPublished: async (_c, d) => ask(d.docKey) }, today: o.today ?? "2026-12-12", dryRun: o.dryRun ?? false, client: {} as PoliteClient });

describe("최초 게시일 채우기", () => {
  it("17건이면 이틀 만에 모두 채운다", async () => {
    const rows = rowsOf(17);
    expect(await run(rows, async () => "2014-07-01")).toMatchObject({ missing: 17, asked: FIRST_PUBLISHED_MAX, filled: 10 });
    expect(await run(rows, async () => "2014-07-01", { today: "2026-12-13" })).toMatchObject({ missing: 7, filled: 7 });
    expect(await run(rows, async () => "2014-07-01", { today: "2026-12-14" })).toMatchObject({ missing: 0, asked: 0 });
  });

  it("계속 실패하는 문서가 상한보다 많아도 다른 문서가 밀리지 않는다", async () => {
    const rows = rowsOf(25);
    const bad = new Set(Array.from({ length: 12 }, (_, i) => `/d${i + 1}`)); // 앞 12건은 늘 404
    for (let d = 12; d < 12 + 10; d++) await run(rows, async (k) => { if (bad.has(k)) throw new Error("HTTP 404"); return "2020-01-01"; }, { today: `2026-12-${d}` });
    expect(rows.filter((r) => !bad.has(r.doc_key)).every((r) => r.enacted_on === "2020-01-01")).toBe(true);
    expect(rows.filter((r) => bad.has(r.doc_key)).every((r) => r.enacted_on === null)).toBe(true);
  });

  it("날마다 시작 자리가 옮겨져 모든 줄에 차례가 온다", () => {
    const rows = rowsOf(33);
    const seen = new Set<number>();
    for (let d = 1; d <= 33; d++) for (const r of pickMissing(rows, `2027-01-${String(Math.min(d, 31)).padStart(2, "0")}`)) seen.add(r.id);
    expect(seen.size).toBe(33);
  });

  it("문서 하나가 실패해도 다음 문서로, 사이트가 막으면 그날은 멈춘다", async () => {
    const one = await run(rowsOf(3), async (k) => { if (k === "/d1") throw new Error("HTTP 404"); return "2020-01-01"; });
    expect(one).toMatchObject({ filled: 2, failed: ["/d1: HTTP 404"], stopped: null });
    const stop = await run(rowsOf(3), async () => { throw new SiteStopError("HTTP 403"); });
    expect(stop).toMatchObject({ asked: 1, filled: 0, stopped: "HTTP 403" });
  });

  it("날짜가 없거나 이상하거나 앞날이면 넣지 않는다", async () => {
    const rows = rowsOf(3);
    const days: Record<string, string | null> = { "/d1": null, "/d2": "2026-13-45", "/d3": "2099-01-01" };
    expect(await run(rows, async (k) => days[k])).toMatchObject({ filled: 0, noDate: 3 });
    expect(rows.every((r) => r.enacted_on === null)).toBe(true);
  });

  it("있는 값은 덮지 않고(동시 실행 포함), enacted_on 말고는 쓰지 않는다", async () => {
    const rows = rowsOf(2);
    rows[0].enacted_on = "2001-01-01";
    const patches: Partial<Row>[] = [];
    // 묻는 사이에 다른 실행이 먼저 채운 상황
    await run(rows, async () => { rows[1].enacted_on = "2002-02-02"; return "2014-07-01"; }, { onUpdate: (p) => patches.push(p) });
    expect(rows.map((r) => r.enacted_on)).toEqual(["2001-01-01", "2002-02-02"]);
    expect(patches).toEqual([{ enacted_on: "2014-07-01" }]);
  });

  it("dry-run 은 쓰지 않는다", async () => {
    const rows = rowsOf(2);
    expect((await run(rows, async () => "2014-07-01", { dryRun: true })).filled).toBe(2);
    expect(rows.every((r) => r.enacted_on === null)).toBe(true);
  });

  it("채워도 '새 문서' 판단(카드·메일)은 그대로다: 판단에 enacted_on 을 쓰지 않는다", () => {
    const ctx = { hiddenBis: new Set<number>(), vanbanNos: new Set<string>() };
    const doc = { id: 1, source: "uk-govuk", doc_type: "guidance", item_nos: [5], matched_terms: ["sodium hydroxide"] };
    expect(isNewOverseasDoc({ ...doc, enacted_on: "2014-07-01" } as never, ctx)).toBe(isNewOverseasDoc(doc, ctx));
    expect(overseasDocClass({ id: 2, source: "kr-kotra-cn", item_nos: [], matched_terms: [] }, ctx)).toBe("reference");
  });
});

describe("비교·저장 단계의 시간", () => {
  it("수집 상한(60초)이 지난 뒤에도 새 시간을 받으면 물을 수 있고, 막힌 사이트는 되살리지 않는다", async () => {
    const site = { ...SITE_BY_SOURCE["uk-govuk"], gapMs: 0 };
    const c = new PoliteClient(site, { timeLimitMs: 1 });
    await new Promise((r) => setTimeout(r, 10));
    c.startPhase(5000);
    const ok = globalThis.fetch;
    globalThis.fetch = (async () => new Response("{}")) as typeof fetch;
    try {
      expect((await c.fetch("https://example.invalid/")).ok).toBe(true);
      const late = new PoliteClient(site, { timeLimitMs: 1 });
      await new Promise((r) => setTimeout(r, 10));
      await expect(late.fetch("https://example.invalid/")).rejects.toThrow("시간 초과");
      late.startPhase(5000);
      await expect(late.fetch("https://example.invalid/")).rejects.toThrow("시간 초과");
    } finally {
      globalThis.fetch = ok;
    }
  });
});
