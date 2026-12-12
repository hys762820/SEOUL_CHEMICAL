// 111단계: 해외 사이트 하나의 수집 시간 상한(PoliteClient). 실제 사이트는 부르지 않는다(fetch 를 가짜로).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PoliteClient, SITE_TIME_LIMIT_MS, SITES, SiteStopError, SiteTimeoutError, siteTimeLimitMs, timeLimitText, type SiteInfo } from "./common";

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

// 2026-12-12: 12/12 06:30 해외 확인에서 EU 수입 조치(eu-a2m)가 "출처 상한 60초"로 멈췄다. 111단계에서 140초로 정했지만
// 사이트 목록(SITES)의 eu-a2m 줄에 timeLimitMs 가 빠져 기본값 60초가 걸렸다. 정한 상한이 실제 사이트 이름에 들어가 있는지 지킨다.
describe("111단계 사이트별 상한이 실제 사이트에 들어가 있다", () => {
  const PLANNED: Record<string, number> = {
    "vn-vanban": 220_000,
    "uk-leg": 190_000,
    "eu-a2m": 140_000,
    "at-ris": 90_000,
    "jp-egov": 90_000,
    "ca-justice": 90_000,
  };
  for (const [source, ms] of Object.entries(PLANNED)) {
    it(`${source}: ${ms / 1000}초`, () => {
      const site = SITES.find((s) => s.source === source);
      expect(site, `사이트 목록에 ${source} 가 없다(이름이 바뀌었나?)`).toBeDefined();
      expect(siteTimeLimitMs(site!)).toBe(ms);
    });
  }
  it("상한을 따로 정한 사이트는 위 표에 있는 것뿐이다(새로 정하면 이 표에도 적는다)", () => {
    const set = SITES.filter((s) => s.timeLimitMs !== undefined).map((s) => s.source).sort();
    expect(set).toEqual(Object.keys(PLANNED).sort());
  });
});

describe("별도 작업 상한 표(JOB_TIME_LIMIT_MS)의 이름이 실제 부르는 이름과 같다", () => {
  // overseas-check.ts 는 DB·주소 별칭(@/)을 불러 시험에서 바로 불러오지 않고, 글자로 읽어 확인한다
  const src = readFileSync(fileURLToPath(new URL("../../_lib/overseas-check.ts", import.meta.url)), "utf8");
  const table = src.match(/export const JOB_TIME_LIMIT_MS[^=]*=\s*\{([^}]*)\}/)?.[1] ?? "";
  const keys = [...table.matchAll(/"([^"]+)"\s*:/g)].map((m) => m[1]);
  const called = new Set([...src.matchAll(/jobTimeLimitMs\("([^"]+)"\)/g)].map((m) => m[1]));
  it("표를 읽었다", () => {
    expect(keys.length).toBeGreaterThan(0);
  });
  it("표의 이름마다 jobTimeLimitMs(\"이름\") 부르는 곳이 있다", () => {
    for (const k of keys) expect(called.has(k), `${k}: 부르는 곳 없음(이름이 다르면 기본 60초가 걸린다)`).toBe(true);
  });
});
