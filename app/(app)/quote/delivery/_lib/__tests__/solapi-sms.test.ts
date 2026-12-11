import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { solapiSms } from "../../_adapters/sms/solapi";

// 실제로 보내지 않는다: fetch 를 가짜로 바꿔 요청 모양과 응답 처리만 본다. 키·번호는 가짜.
const KEY = "TESTKEY000000000000000";
const SECRET = "testsecret0000000000000000000000";
const FROM = "01000000000";

afterEach(() => vi.unstubAllGlobals());

function fakeFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("솔라피 문자", () => {
  it("서명 머리글과 받는·보내는 번호를 담아 보낸다", async () => {
    const fn = fakeFetch(200, { failedMessageList: [] });
    const r = await solapiSms(KEY, SECRET, FROM).send("01011112222", "테스트 문자", "제목");
    expect(r.ok).toBe(true);
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/messages/v4/send-many/detail");
    const auth = String((init.headers as Record<string, string>).Authorization);
    const m = auth.match(/^HMAC-SHA256 apiKey=(\S+), date=(\S+), salt=(\S+), signature=(\S+)$/);
    expect(m?.[1]).toBe(KEY);
    // 서명 = HMAC-SHA256(secret, date + salt)
    expect(m?.[4]).toBe(createHmac("sha256", SECRET).update(m![2] + m![3]).digest("hex"));
    expect(JSON.parse(String(init.body))).toEqual({ messages: [{ to: "01011112222", from: FROM, text: "테스트 문자", subject: "제목" }] });
  });

  it("접수 실패 목록이 있으면 실패로 돌려준다", async () => {
    fakeFetch(200, { failedMessageList: [{ statusCode: "1062", statusMessage: "발신번호 미등록" }] });
    const r = await solapiSms(KEY, SECRET, FROM).send("01011112222", "글");
    expect(r).toEqual({ ok: false, detail: "솔라피 접수 실패: 발신번호 미등록" });
  });

  it("허용되지 않은 IP 같은 오류는 상태와 글을 같이 돌려준다", async () => {
    fakeFetch(403, { errorCode: "Forbidden", errorMessage: "허용되지 않은 IP" });
    const r = await solapiSms(KEY, SECRET, FROM).send("01011112222", "글");
    expect(r).toEqual({ ok: false, detail: "솔라피 403: 허용되지 않은 IP" });
  });
});
