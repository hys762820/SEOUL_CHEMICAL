// 111단계: 해외 사이트 하나의 수집 시간 상한(PoliteClient). 실제 사이트는 부르지 않는다(fetch 를 가짜로).
import { afterEach, describe, expect, it, vi } from "vitest";
import { PoliteClient, SITE_TIME_LIMIT_MS, SiteStopError, SiteTimeoutError, siteTimeLimitMs, timeLimitText, type SiteInfo } from "./common";

const SITE: SiteInfo = { source: "au-frl", country: "AU", countryKo: "호주", siteKo: "시험 사이트", lang: "en", kind: "list", gapMs: 0, concurrency: 1, maxRequests: 10, home: "https://example.invalid/" };

afterEach(() => vi.unstubAllGlobals());

/** 신호가 끊을 때까지 끝나지 않는 요청(시간 초과 흉내) */
const hang = (_u: string, init?: RequestInit) =>
  new Promise<Response>((_, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("The operation was aborted due to timeout"))));

describe("사이트 수집 시간 상한", () => {
  it("기본 60초, 사이트 설정이 있으면 그 값", () => {
    expect(SITE_TIME_LIMIT_MS).toBe(60_000);
    expect(siteTimeLimitMs(SITE)).toBe(60_000);
    expect(siteTimeLimitMs({ timeLimitMs: 220_000 })).toBe(220_000);
    expect(timeLimitText(220_000)).toBe("시간 초과(출처 상한 220초), 다음 날 다시");
  });

  it("상한 안이면 그대로 받는다", async () => {
    vi.stubGlobal("fetch", async () => new Response("ok", { status: 200 }));
    const c = new PoliteClient(SITE, { timeLimitMs: 5_000 });
    expect(await (await c.fetch("https://example.invalid/a")).text()).toBe("ok");
    expect([c.calls, c.retries, c.timedOut]).toEqual([1, 0, null]);
  });

  it("400 은 다시 시도하지 않는다(상한과 상관없이)", async () => {
    const f = vi.fn(async () => new Response("bad", { status: 400 }));
    vi.stubGlobal("fetch", f);
    const c = new PoliteClient(SITE, { timeLimitMs: 5_000 });
    await expect(c.fetch("https://example.invalid/a")).rejects.toThrow("HTTP 400");
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.timedOut).toBeNull();
  });

  it("남은 시간에 끊긴 요청은 다시 시도하지 않고 멈춘다(au-frl 227초 같은 일)", async () => {
    const f = vi.fn(hang);
    vi.stubGlobal("fetch", f);
    const c = new PoliteClient({ ...SITE, timeoutMs: 60_000 }, { timeLimitMs: 60 });
    const t0 = Date.now();
    await expect(c.fetch("https://example.invalid/a")).rejects.toBeInstanceOf(SiteTimeoutError);
    expect(Date.now() - t0).toBeLessThan(2_000); // 60초를 기다리지 않는다
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.retries).toBe(0);
    expect(c.timedOut).toBe("시간 초과(출처 상한 0초), 다음 날 다시");
    // 멈춘 뒤에는 요청을 보내지 않는다(멈춤의 한 가지)
    await expect(c.fetch("https://example.invalid/b")).rejects.toBeInstanceOf(SiteStopError);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("쉬고 다시 시도할 시간이 없으면 다시 시도하지 않는다", async () => {
    const f = vi.fn(async () => new Response("err", { status: 500 }));
    vi.stubGlobal("fetch", f);
    const c = new PoliteClient({ ...SITE, gapMs: 1_000 }, { timeLimitMs: 1_500 }); // 첫 실패 뒤 2초 쉬어야 하는데 남은 시간은 1.5초
    await expect(c.fetch("https://example.invalid/a")).rejects.toBeInstanceOf(SiteTimeoutError);
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.timedOut).toContain("시간 초과");
  });

  it("상한이 없으면(올해 이력·손 명령) 예전처럼 500 은 다시 시도", async () => {
    let n = 0;
    vi.stubGlobal("fetch", async () => (++n < 2 ? new Response("err", { status: 500 }) : new Response("ok", { status: 200 })));
    const c = new PoliteClient({ ...SITE, gapMs: 1 });
    expect(await (await c.fetch("https://example.invalid/a")).text()).toBe("ok");
    expect([c.calls, c.retries, c.timedOut]).toEqual([2, 1, null]);
  });
});
