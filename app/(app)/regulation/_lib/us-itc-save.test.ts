// 미국 무역위원회 비교·저장 시험(106단계): 그대로인 조사는 한 번에(마지막 확인 시각만), 바뀐 조사만 한 줄씩 → 저장 결과는 106단계 전과 같아야 한다.
// 사이트에 요청하지 않는다: 조사·표는 가짜(조사 번호·제목은 시험용).
import { describe, expect, it } from "vitest";
import type { ItcCase } from "../_adapters/overseas";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { compareItc, itcRowSame, type ItcCollect, type MatchedCase } from "./us-itc";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const SEEN = "2026-12-11T00:00:00.000Z";

const kase = (id: number, o: Partial<ItcCase> = {}): MatchedCase => ({
  investigationId: id,
  caseId: id * 10,
  invNo: `731-TA-${id}`,
  title: `Test chemical ${id} from China`,
  countries: ["China"],
  phase: "Final",
  status: "Active",
  startOn: "2026-01-02",
  voteOn: null,
  determinationOn: "2026-06-01",
  ordersSummary: "",
  productGroup: "CH",
  itemNos: [1],
  matchedTerms: ["calcium chloride"],
  ...o,
});
/** 표 줄 = 조사 값을 그대로 넣은 것(지난번 저장 결과) */
const rowOf = (c: MatchedCase, dbId: number) => ({
  id: dbId,
  source: "us-itc",
  investigation_id: c.investigationId,
  case_id: c.caseId,
  inv_no: c.invNo,
  title: c.title,
  countries: c.countries,
  phase: c.phase,
  status: c.status,
  start_on: c.startOn,
  vote_on: c.voteOn,
  determination_on: c.determinationOn,
  orders_summary: c.ordersSummary,
  item_nos: c.itemNos,
  matched_terms: c.matchedTerms,
  first_seen_at: "2026-12-01T00:00:00Z",
  last_seen_at: "2026-12-10T00:00:00Z",
  is_active: true,
});

/** 표를 메모리에 두고 select·insert·update(eq/in)·upsert 를 흉내 낸다. 호출 수도 센다 */
function fakeDb(init: Record<string, unknown>[]) {
  const table = init.map((r) => ({ ...r }));
  const docs: Record<string, unknown>[] = [];
  let writes = 0;
  const db = {
    from(t: string) {
      let upd: Record<string, unknown> | null = null;
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => {
          if (upd) {
            writes += 1;
            for (const r of table) if (r[c] === v) Object.assign(r, upd);
            return Promise.resolve({ error: null });
          }
          return Promise.resolve({ data: t === "regulation_overseas_cases" ? table.map((r) => ({ ...r })) : [], error: null });
        },
        in: (c: string, vs: unknown[]) => {
          writes += 1;
          for (const r of table) if (vs.includes(r[c])) Object.assign(r, upd);
          return Promise.resolve({ error: null });
        },
        update: (cols: Record<string, unknown>) => ((upd = cols), q),
        insert: (rows: Record<string, unknown>[]) => {
          writes += 1;
          for (const r of rows) table.push({ id: 9000 + table.length, ...r });
          return Promise.resolve({ error: null });
        },
        upsert: (rows: Record<string, unknown>[]) => {
          writes += 1;
          docs.push(...rows);
          return Promise.resolve({ error: null });
        },
      };
      return q;
    },
  };
  return { db: db as never, table, docs, writes: () => writes };
}
const collectOf = (cases: MatchedCase[]): ItcCollect => ({ lastModified: "x", itemKey: "k", skipped: false, fileDate: "", total: cases.length, injury: cases.length, cases });
/** 106단계 전 동작(모든 조사의 모든 칸을 한 줄씩 고침)으로 기대하는 표 */
const expectedTable = (init: ReturnType<typeof rowOf>[], cases: MatchedCase[]) =>
  init.map((r) => {
    const c = cases.find((x) => x.investigationId === r.investigation_id);
    if (!c) return { ...r, is_active: false };
    return { ...rowOf(c, r.id), first_seen_at: r.first_seen_at, last_seen_at: SEEN };
  });

describe("미국 무역위원회 저장(106단계)", () => {
  const base = Array.from({ length: 50 }, (_, i) => kase(1000 + i));
  const init = base.map((c, i) => rowOf(c, i + 1));

  it("모두 그대로면 한 줄씩 보내지 않고 한 번에(200줄씩) 마지막 확인 시각만 고친다. 표 결과는 전과 같다", async () => {
    const f = fakeDb(init);
    const r = await compareItc(f.db, collectOf(base), ITEMS, { dryRun: false, seenAt: SEEN, today: "2026-12-11" });
    expect(r.plan).toMatchObject({ added: 0, changed: 0, same: 50, off: 0 });
    expect(f.writes()).toBe(1);
    expect(f.docs).toEqual([]);
    expect(f.table).toEqual(expectedTable(init, base));
  });

  it("상태·일정이 바뀐 조사는 변경 줄(알림)과 한 줄 고침, 제목만 바뀐 조사도 한 줄 고침(알림 없음), 새 조사·사라진 조사도 전과 같다", async () => {
    const cases = base.map((c) => ({ ...c }));
    cases[0].status = "Completed"; // 상태 변경
    cases[1].voteOn = "2027-01-05"; // 일정 변경
    cases[2].title = `${cases[2].title} (revised)`; // 알림 없는 칸만 바뀜
    cases[3].countries = ["China", "India"];
    cases.splice(4, 1); // 파일에서 사라짐 → 끔
    cases.push(kase(2000)); // 새 조사
    const f = fakeDb(init);
    const r = await compareItc(f.db, collectOf(cases), ITEMS, { dryRun: false, seenAt: SEEN, today: "2026-12-11" });
    expect(r.plan).toMatchObject({ added: 1, changed: 2, off: 1 });
    expect(f.docs.map((d) => d.doc_type)).toEqual(["미국 무역위원회 상태 변경", "미국 무역위원회 일정 변경", "미국 무역위원회 새 조사"]);
    const byInv = (t: Record<string, unknown>[]) => [...t].sort((a, b) => Number(a.investigation_id) - Number(b.investigation_id)).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== "id")));
    const expectedRows = [...expectedTable(init, cases), { ...rowOf(kase(2000), 0), first_seen_at: SEEN, last_seen_at: SEEN }];
    expect(byInv(f.table)).toEqual(byInv(expectedRows));
    // 한 줄씩: 상태·일정·제목·나라 4줄 + 끔 1줄, 새 조사 넣기 1번, 그대로 45줄 한 번, 변경 줄 1번
    expect(f.writes()).toBe(4 + 1 + 1 + 1 + 1);
  });

  it("itcRowSame: 날짜 모양(2026-01-02 / 2026-01-02T00:00)과 빈 배열·null 은 같게, 배열 순서는 다르게 본다", () => {
    const c = kase(1);
    const cols = { case_id: c.caseId, inv_no: c.invNo, title: c.title, countries: c.countries, phase: c.phase, status: c.status, start_on: c.startOn, vote_on: c.voteOn, determination_on: c.determinationOn, orders_summary: c.ordersSummary, item_nos: c.itemNos, matched_terms: c.matchedTerms };
    const row = { ...rowOf(c, 1), start_on: "2026-01-02T00:00:00", countries: ["China"] };
    expect(itcRowSame(row as never, cols)).toBe(true);
    expect(itcRowSame({ ...row, matched_terms: null } as never, { ...cols, matched_terms: [] })).toBe(true);
    expect(itcRowSame({ ...row, item_nos: [2, 1] } as never, { ...cols, item_nos: [1, 2] })).toBe(false);
  });
});
