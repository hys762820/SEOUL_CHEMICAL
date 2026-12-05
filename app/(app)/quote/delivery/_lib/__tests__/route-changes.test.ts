import { describe, expect, it } from "vitest";
import { routeChanges } from "../driver-view";

// 가명 아파트만 쓴다.
const s = (apt: string, ...quoteNos: string[]) => ({ apt, quoteNos });

describe("다시 보낼 때 바뀐 내용", () => {
  it("빠짐 · 추가 · 순서", () => {
    expect(routeChanges([s("A-1", "Q-1"), s("A-2", "Q-2"), s("A-3", "Q-3")], [s("A-3", "Q-3"), s("A-2", "Q-2"), s("A-4", "Q-4")])).toBe("A-1 빠짐 · A-4 추가 · 순서 바뀜");
  });
  it("같은 곳·같은 순서면 시간·내용 바뀜", () => {
    expect(routeChanges([s("A-1", "Q-1")], [s("A-1", "Q-1")])).toBe("시간·내용 바뀜");
  });
});
