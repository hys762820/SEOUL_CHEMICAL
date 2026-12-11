// 베트남 정부 포털 법령 초안 06:30 연결 시험(105단계). 사이트에 요청하지 않는다: 어댑터·DB 는 가짜 객체.
import { describe, expect, it } from "vitest";
import type { DraftAdapter, DraftListItem, DraftListPage } from "../_adapters/overseas/vn-chinhphu/types";
import { failureKeys } from "./failure-streak";
import { REGULATION_ITEMS } from "./items";
import type { ListItem } from "./item-list";
import { DRAFT_RUN_SOURCE, DRAFT_TIME_LIMIT_MS, runDraftCheck } from "./vn-drafts";

const ITEMS: ListItem[] = REGULATION_ITEMS.map((it) => ({ ...it, custom: false }));
const NOW = new Date("2026-12-10T21:30:00.000Z");

const row = (id: string, title: string, status: "open" | "closed" = "open"): DraftListItem => ({
  id,
  url: `https://chinhphu.vn/du-thao-vbqppl/x-${id}`,
  title,
  commentFrom: "2026-12-01",
  commentTo: "2026-12-20",
  commentFromRaw: "01/12/2026",
  commentToRaw: "20/12/2026",
  status,
  attachments: [],
});
const page = (open: DraftListItem[]): DraftListPage => ({ open, closed: [], currentPage: 1, hasNextPage: false, formFields: {} });
function fakeAdapter(first: () => Promise<DraftListPage>): DraftAdapter {
  let calls = 0;
  return {
    mode: "sample",
    get calls() {
      return calls;
    },
    async firstPage() {
      calls += 1;
      return first();
    },
    async nextClosedPage() {
      throw new Error("쪽 넘김 없음");
    },
    async detail(id) {
      calls += 1;
      return { id, title: "t", postedOn: "2026-12-01", intro: "Bộ Y tế đang dự thảo …", agency: "Bộ Y tế", expired: false };
    },
  };
}
function fakeDb(existing: { doc_key: string }[] = []) {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    from() {
      const q = {
        select: () => q,
        eq: () => q,
        limit: () =>
          Promise.resolve({
            data: existing.map((e, i) => ({ id: i + 1, doc_key: e.doc_key, title: "옛 초안", issuer: "Bộ Y tế", published_on: "2026-11-01", item_nos: [], matched_terms: ["화학 규제 관련"], first_seen_at: "2026-11-01T00:00:00Z", is_active: true, comment_from: "2026-11-01", comment_to: "2026-11-10", comment_status: "closed", attachments: [] })),
            error: null,
          }),
        insert: (rows: Record<string, unknown>[]) => (inserted.push(...rows), Promise.resolve({ error: null })),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
      return q;
    },
  };
  return { db: db as never, inserted };
}

describe("06:30 연결(runDraftCheck)", () => {
  it("매일: 저장된 줄이 있으면 새 관련 초안을 알림 후보로 저장하고, 실행 기록 1줄(regulation-overseas-vn-chinhphu-draft)", async () => {
    const { db, inserted } = fakeDb([{ doc_key: "7000" }]);
    const notes: { success: boolean; note: string }[] = [];
    const r = await runDraftCheck({
      db,
      adapter: fakeAdapter(async () => page([row("8001", "Dự thảo Thông tư quy định về phụ gia thực phẩm"), row("8002", "Dự thảo Thông tư về giáo dục")])),
      items: ITEMS,
      dryRun: false,
      timeLimitMs: DRAFT_TIME_LIMIT_MS,
      now: NOW,
      log: () => {},
      record: async (x) => void notes.push(x),
    });
    expect(r.baseline).toBe(false);
    expect(r.errors).toEqual([]);
    expect(inserted.map((x) => x.doc_key)).toEqual(["8001"]); // 관련 없는 8002 는 저장하지 않음
    expect(r.plan!.alerts.map((a) => [a.docKey, a.why])).toEqual([["8001", "새 초안"]]);
    expect(r.calls).toBe(2); // 목록 1 + 새 관련 초안 상세 1
    expect(notes).toHaveLength(1);
    expect(notes[0].success).toBe(true);
  });

  it("저장된 줄이 하나도 없으면 첫 실행 기준 등록(알림 없음)", async () => {
    const { db } = fakeDb([]);
    const r = await runDraftCheck({ db, adapter: fakeAdapter(async () => page([row("8001", "Dự thảo Thông tư quy định về phụ gia thực phẩm")])), items: ITEMS, dryRun: true, now: NOW, log: () => {} });
    expect(r.baseline).toBe(true);
    expect(r.plan!.alerts).toEqual([]);
  });

  it("시간 상한을 넘으면 그날 저장하지 않고 실패로 기록(다른 출처와 상관없이 함수는 끝남)", async () => {
    const { db, inserted } = fakeDb([{ doc_key: "7000" }]);
    const notes: { success: boolean; error?: string }[] = [];
    const r = await runDraftCheck({
      db,
      adapter: fakeAdapter(() => new Promise((res) => setTimeout(() => res(page([row("8001", "Dự thảo Thông tư quy định về phụ gia thực phẩm")])), 300))),
      items: ITEMS,
      dryRun: false,
      timeLimitMs: 50,
      now: NOW,
      log: () => {},
      record: async (x) => void notes.push(x),
    });
    expect(r.skipped).toContain("초 상한을 넘어 오늘은 건너뜀");
    expect(r.plan).toBeNull();
    expect(inserted).toEqual([]);
    expect(notes[0].success).toBe(false);
  });

  it("사이트가 막혀도 던지지 않고 실패로 기록", async () => {
    const { db } = fakeDb([{ doc_key: "7000" }]);
    const notes: { success: boolean }[] = [];
    const r = await runDraftCheck({ db, adapter: fakeAdapter(async () => Promise.reject(new Error("HTTP 403: chinhphu.vn 이 요청을 막음"))), items: ITEMS, dryRun: false, timeLimitMs: DRAFT_TIME_LIMIT_MS, now: NOW, log: () => {}, record: async (x) => void notes.push(x) });
    expect(r.errors[0]).toContain("HTTP 403");
    expect(notes[0].success).toBe(false);
  });

  it("3일 연속 실패 알림 이름", () => {
    expect(failureKeys({ source: DRAFT_RUN_SOURCE, startedAt: NOW.toISOString(), success: false, error: "x" })).toEqual([{ label: "해외 규제 · 베트남 정부 포털 법령 초안", key: "" }]);
  });
});
