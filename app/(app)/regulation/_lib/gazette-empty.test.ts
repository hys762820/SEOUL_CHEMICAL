// 전자관보 API 응답(2026-12-13): 발행이 없는 날의 "10 NO_CONTENTS"는 0건, 나머지 오류와 쪽 누락은 그대로 실패
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGazetteReal, parseGazette } from "../_adapters/gazette/real";
import { causeOf } from "./failure-cause";
import { fetchGazetteDaily } from "./gazette";

const EMPTY = { response: { resultCode: "10", resultMsg: "NO_CONTENTS" } }; // 2026-12-12~13(토·일) 실제 응답
const row = (n: number) => ({ cntntSeqNo: `S${n}`, cntntSj: `공고 ${n}`, hopePblictDt: "2026.12.11" });
const page = (total: number, from: number, count: number) => ({ response: { resultCode: "0", totalCount: String(total), items: { item: Array.from({ length: count }, (_, i) => row(from + i)) } } });

/** 차례로 줄 응답(문자열이면 그대로). 요청 사이 쉬는 시간은 시험 시계로 넘긴다 */
function daily(...bodies: (object | string)[]) {
  vi.useFakeTimers();
  const answers = bodies.map((b) => new Response(typeof b === "string" ? b : JSON.stringify(b)));
  vi.stubGlobal("fetch", vi.fn(async () => answers.shift() ?? new Response("{}")));
  const p = fetchGazetteDaily(createGazetteReal("test-key"), "2026-12-13").then(
    (items) => ({ items, error: null as string | null }),
    (e: Error) => ({ items: null, error: e.message }),
  );
  return vi.runAllTimersAsync().then(() => p);
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("관보 자료 없음", () => {
  it("10 NO_CONTENTS 는 정상 0건", async () => {
    expect(parseGazette(EMPTY)).toEqual({ items: [], total: 0 });
    expect(await daily(EMPTY)).toEqual({ items: [], error: null });
  });

  it.each([[undefined], ["0"], [0]])("totalCount 가 없거나 0 이면 정상 0건: %j", (totalCount) => {
    expect(parseGazette({ response: { ...EMPTY.response, totalCount } })).toEqual({ items: [], total: 0 });
  });

  it.each([["invalid"], [""], [" "], ["0건"], ["-1"], [-1], ["5"], [5], [0.5], [NaN], [null], [true], [false], [[]], [{}]])(
    "totalCount 가 이상하거나 0 이 아니면 응답 오류: %j",
    (totalCount) => {
      expect(() => parseGazette({ response: { ...EMPTY.response, totalCount } })).toThrow("관보 API 오류 10: NO_CONTENTS");
    },
  );

  it("이상한 totalCount 는 매일 확인에서도 실패로 남는다", async () => {
    expect(await daily({ response: { ...EMPTY.response, totalCount: "invalid" } })).toEqual({ items: null, error: "관보 API 오류 10: NO_CONTENTS" });
  });

  it("번호만 10 이거나, 건수·줄이 같이 온 앞뒤 안 맞는 응답은 실패", () => {
    for (const response of [
      { resultCode: "10", resultMsg: "INVALID_REQUEST_PARAMETER_ERROR" },
      { resultCode: "10" },
      { resultCode: "10", resultMsg: "NO_CONTENTS", totalCount: "5" },
      { resultCode: "99", resultMsg: "NO_CONTENTS" },
    ]) expect(() => parseGazette({ response })).toThrow(/관보 API 오류/);
    expect(() => parseGazette({})).toThrow("응답 모양이 다름");
  });
});

describe("관보 오류는 그대로 실패", () => {
  it("인증 오류(게이트웨이 XML)는 실패이고 원인은 인증", async () => {
    const r = await daily("<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>");
    expect(r.items).toBeNull();
    expect(causeOf(r.error)).toBe("auth");
    expect(r.error).not.toContain("test-key");
  });

  it("쪽이 덜 오거나, 뒤쪽이 '자료 없음'으로 와도 누락으로 본다", async () => {
    expect((await daily(page(3, 1, 2))).error).toMatch("관보 페이지 누락");
    expect((await daily(page(1500, 1, 1000), EMPTY)).error).toMatch("관보 페이지 누락");
  });

  it("두 쪽을 다 받으면 정상", async () => {
    expect((await daily(page(1001, 1, 1000), page(1001, 1001, 1))).items).toHaveLength(1001);
  });
});
