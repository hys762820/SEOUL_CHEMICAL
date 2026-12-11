import { afterEach, describe, expect, it, vi } from "vitest";
import { relaySms } from "../../_adapters/sms/relay";
import { getSmsProvider } from "../../_adapters/sms";

// 문자 중계 (배포 → 중계 컴퓨터 → 솔라피). 번호·암호는 가짜.

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("문자 중계", () => {
  it("중계 주소의 /send 로 암호와 함께 보낸다", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, detail: "솔라피 접수" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await relaySms("https://relay.example.com/", "fake-secret").send("01000000000", "안녕하세요", "제목");
    expect(r).toEqual({ ok: true, detail: "솔라피 접수" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://relay.example.com/send");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer fake-secret");
    expect(JSON.parse(String(init.body))).toEqual({ to: "01000000000", text: "안녕하세요", subject: "제목" });
  });

  it("중계가 꺼져 있으면 못 보냄", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("connect ECONNREFUSED"))));
    const r = await relaySms("https://relay.example.com", "x").send("01000000000", "t");
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("중계");
  });

  it("중계가 엉뚱한 답(터널 502 등)을 주면 못 보냄", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>bad gateway</html>", { status: 502 })));
    const r = await relaySms("https://relay.example.com", "x").send("01000000000", "t");
    expect(r).toEqual({ ok: false, detail: "문자 중계 502" });
  });

  it("중계 주소와 암호가 있으면 솔라피보다 중계를 먼저 쓴다", () => {
    vi.stubEnv("SMS_RELAY_URL", "https://relay.example.com");
    vi.stubEnv("SMS_RELAY_SECRET", "fake-secret");
    vi.stubEnv("SOLAPI_API_KEY", "k");
    vi.stubEnv("SOLAPI_API_SECRET", "s");
    vi.stubEnv("SOLAPI_SENDER", "01011112222");
    expect(getSmsProvider()?.name).toBe("relay");
    vi.stubEnv("SMS_RELAY_URL", "");
    expect(getSmsProvider()?.name).toBe("solapi");
  });
});
