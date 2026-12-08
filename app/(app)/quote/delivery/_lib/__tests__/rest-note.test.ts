import { describe, expect, it } from "vitest";
import { restNote } from "../rest-note";

const RULE = { from: 11 * 60, to: 14 * 60, len: 60 };

describe("점심이 범위 밖으로 밀렸을 때 문구", () => {
  it("약속 때문", () => {
    expect(restNote(860, { kind: "promise", trip: 0, stop: 1 }, RULE, () => ({ apt: "B-1단지", window: { from: null, to: 750 } }))).toBe("점심 14:20 (B-1단지 12:30 약속 먼저)");
  });
  it("계속 운전 중", () => {
    expect(restNote(860, { kind: "driving" }, RULE, () => undefined)).toBe("점심 14:20 (11~14시 계속 운전 중)");
  });
  it("범위 안이면 안 적음", () => {
    expect(restNote(700, null, RULE, () => undefined)).toBeNull();
  });
});
