// 알림 받는 사람 읽기·이름과 메모 저장 시험. 가짜 DB 만 쓴다.
import { describe, expect, it } from "vitest";
import { MEMO_MAX, NAME_MAX, listRecipients, saveRecipientInfo, splitColumns } from "./recipients";

const ROW = { id: 1, email: "a-1@example.invalid", label: "담당 A-1", memo: "메모", enabled: true, created_at: "2026-12-05T00:00:00Z" };

function fakeDb(opts: { memo?: boolean; found?: boolean; error?: string } = {}) {
  const updates: unknown[] = [];
  const db = {
    from: () => ({
      select: (cols: string) => {
        const noMemo = opts.memo === false && cols.includes("memo");
        const result = noMemo ? { data: null, error: { code: "42703", message: "column does not exist" } } : { data: [cols.includes("memo") ? ROW : { ...ROW, memo: undefined }], error: null };
        const q = { order: () => q, then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
        return q;
      },
      update: (values: unknown) => {
        updates.push(values);
        return { eq: () => ({ select: async () => (opts.error ? { data: null, error: { message: opts.error } } : { data: opts.found === false ? [] : [{ id: 1 }], error: null }) }) };
      },
    }),
  };
  return { db: db as never, updates };
}

describe("받는 사람 읽기", () => {
  it("메모까지 읽고, 메모 칸이 아직 없는 DB 에서는 null 로 둔다", async () => {
    expect(await listRecipients(fakeDb().db)).toMatchObject([{ id: 1, label: "담당 A-1", memo: "메모", enabled: true }]);
    expect(await listRecipients(fakeDb({ memo: false }).db)).toMatchObject([{ id: 1, memo: null }]);
  });
});

describe("이름·메모 저장", () => {
  it("앞뒤 공백을 지워 함께 저장하고, 비워도 된다", async () => {
    const { db, updates } = fakeDb();
    expect(await saveRecipientInfo(db, 1, " 담당 ", " 첫 줄\n둘째 줄 ")).toEqual({ ok: true });
    expect(await saveRecipientInfo(db, 1, "", "")).toEqual({ ok: true });
    expect(updates).toEqual([{ label: "담당", memo: "첫 줄\n둘째 줄" }, { label: "", memo: "" }]);
  });
  it("메모 칸이 없으면 이름만 저장한다", async () => {
    const { db, updates } = fakeDb();
    await saveRecipientInfo(db, 1, "담당", null);
    expect(updates).toEqual([{ label: "담당" }]);
  });
  it("길이가 넘으면 저장하지 않고, 이미 지워진 사람이면 알린다", async () => {
    const { db, updates } = fakeDb();
    expect(await saveRecipientInfo(db, 1, "가".repeat(NAME_MAX + 1), "")).toMatchObject({ ok: false });
    expect(await saveRecipientInfo(db, 1, "", "가".repeat(MEMO_MAX + 1))).toMatchObject({ ok: false });
    expect(updates).toEqual([]);
    expect(await saveRecipientInfo(fakeDb({ found: false }).db, 1, "담당", "")).toEqual({ ok: false, error: "이미 지워진 사람입니다. 화면을 새로 열어 주세요." });
    await expect(saveRecipientInfo(fakeDb({ error: "denied" }).db, 1, "담당", "")).rejects.toThrow(); // 한국어 문장은 actions.ts 가 만든다
  });
});

it("두 칸은 앞 절반·뒤 절반, 홀수면 왼쪽이 하나 더", () => {
  expect(splitColumns([1, 2, 3])).toEqual([[1, 2], [3]]);
  expect(splitColumns([1, 2, 3, 4])).toEqual([[1, 2], [3, 4]]);
  expect(splitColumns([1])).toEqual([[1]]);
});
