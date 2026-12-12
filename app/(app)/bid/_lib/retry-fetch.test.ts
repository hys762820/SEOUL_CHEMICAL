import { describe, expect, it, vi } from "vitest";
import { createRetryingFetch, shouldRetryWrite } from "./retry-fetch";

const ok = () => new Response("[]", { status: 200 });
const cut = () => new TypeError("fetch failed");

describe("연결이 끊긴 요청 다시 보내기", () => {
  it("고치기는 끊겨도 다시 보내 성공한다", async () => {
    const base = vi.fn().mockRejectedValueOnce(cut()).mockResolvedValueOnce(ok());
    const res = await createRetryingFetch(base, 0)("https://db.example/rest/v1/t", { method: "PATCH" });
    expect(res.status).toBe(200);
    expect(base).toHaveBeenCalledTimes(2);
  });
  it("세 번 모두 끊기면 오류를 그대로 낸다", async () => {
    const base = vi.fn().mockRejectedValue(cut());
    await expect(createRetryingFetch(base, 0)("https://db.example/rest/v1/t", { method: "DELETE" })).rejects.toThrow("fetch failed");
    expect(base).toHaveBeenCalledTimes(3);
  });
  it("읽기는 postgrest-js 가 다시 보내므로 여기서는 한 번만 보낸다", async () => {
    const base = vi.fn().mockRejectedValue(cut());
    await expect(createRetryingFetch(base, 0)("https://db.example/rest/v1/t")).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });
  it("그냥 넣기는 두 번 들어갈 수 있어 다시 보내지 않는다", async () => {
    const base = vi.fn().mockRejectedValue(cut());
    await expect(createRetryingFetch(base, 0)("https://db.example/rest/v1/t", { method: "POST" })).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });
  it("Supabase 가 답한 오류는 다시 보내지 않는다", async () => {
    const base = vi.fn().mockResolvedValue(new Response("{}", { status: 500 }));
    const res = await createRetryingFetch(base, 0)("https://db.example/rest/v1/t", { method: "PATCH" });
    expect(res.status).toBe(500);
    expect(base).toHaveBeenCalledTimes(1);
  });
});

describe("여기서 다시 보내는 요청", () => {
  it("upsert 는 POST 여도 된다", () => {
    expect(shouldRetryWrite({ method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" } })).toBe(true);
  });
  it("insert 와 rpc 는 안 된다", () => {
    expect(shouldRetryWrite({ method: "POST", headers: { Prefer: "return=minimal" } })).toBe(false);
    expect(shouldRetryWrite({ method: "POST" })).toBe(false);
  });
  it("고치기와 지우기는 되고, 읽기는 postgrest-js 에 맡긴다", () => {
    expect(shouldRetryWrite(undefined)).toBe(false);
    expect(shouldRetryWrite({ method: "GET" })).toBe(false);
    expect(shouldRetryWrite({ method: "PATCH" })).toBe(true);
    expect(shouldRetryWrite({ method: "DELETE" })).toBe(true);
  });
});
