// 이 파일은 홈 화면에 내놓는 주요 소식 고르기(pickHomeTop)를 확인하는 자동 테스트다. (2026-12-05)
// 가짜 기사로만 확인한다. DB 는 읽지 않는다.

import { describe, expect, it } from "vitest";
import { HOME_TOP_LIMIT, pickHomeTop } from "../_lib/briefing";
import type { NewsArticle } from "../_lib/collect";

function art(id: string, importance: NewsArticle["importance"], day: number, title = `가성소다 가격 소식 ${id}`): NewsArticle {
  return {
    source: "newsdata",
    title,
    url: `https://example.com/${id}`,
    press: "가짜 언론사",
    publishedAt: `2026-12-0${day}T00:00:00Z`,
    importance,
  };
}

describe("pickHomeTop", () => {
  it("국내·해외를 합쳐 긴급 → 주의 → 일반, 같은 중요도는 최신순으로 3건까지", () => {
    const domestic = [art("d1", "주의", 4, "가성소다 수출 제한 A"), art("d2", "일반", 5, "요소 재고 B")];
    const overseas = [art("o1", "긴급", 1, "황산 공장 폭발 C"), art("o2", "주의", 3, "염화칼슘 관세 D")];
    const top = pickHomeTop(domestic, overseas, ["가성소다", "요소", "황산", "염화칼슘"]);
    expect(top).toHaveLength(HOME_TOP_LIMIT);
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["o1", "d1", "o2"]);
  });

  it("기사가 없으면 빈 목록", () => {
    expect(pickHomeTop([], [], ["가성소다"])).toEqual([]);
  });

  it("keepOrder 면 같은 중요도 안에서 날짜로 다시 줄 세우지 않는다", () => {
    const domestic = [art("old", "주의", 1, "가성소다 소식 E"), art("new", "주의", 5, "요소 소식 F")];
    const top = pickHomeTop(domestic, [], ["가성소다", "요소"], { keepOrder: true });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["old", "new"]);
  });
});

describe("화면 다듬기 (2026-12-05)", () => {
  it("짧은 날짜: 올해는 12.04, 다른 해는 25.12.04", async () => {
    const { shortSeoulDate, shortSeoulDateTime } = await import("../_lib/text");
    const now = new Date("2026-12-05T03:00:00Z");
    expect(shortSeoulDate("2026-12-04T13:16:11Z", now)).toBe("12.04");
    expect(shortSeoulDateTime("2026-12-04T13:16:11Z", now)).toBe("12.04 22:16");
    expect(shortSeoulDate("2025-12-31T16:00:00Z", now)).toBe("01.01"); // 서울 시각으로 2026-01-01
    expect(shortSeoulDate("2025-12-30T00:00:00Z", now)).toBe("25.12.30");
    expect(shortSeoulDate("", now)).toBe("");
  });

  it("AI 관련 적음 기사는 뒤로, 나머지 순서는 그대로", async () => {
    const { moveAiLowLast } = await import("../_lib/text");
    const list = [{ id: 1 }, { id: 2, aiNote: "x" }, { id: 3 }, { id: 4, aiNote: "y" }];
    expect(moveAiLowLast(list).map((a) => a.id)).toEqual([1, 3, 2, 4]);
  });
});

describe("홈 주요 소식: 국내·해외 같은 소식 합치기", () => {
  it("해외 기사의 번역 제목이 국내 기사와 같으면 하나만 둔다", () => {
    const domestic = [art("d", "긴급", 4, "중국, 요소 수출 전면 중단")];
    const overseas = [{ ...art("o", "긴급", 4, "China halts all urea exports"), titleKo: "중국, 요소 수출 전면 중단" }];
    const top = pickHomeTop(domestic, overseas, ["요소", "urea"]);
    expect(top).toHaveLength(1);
  });
});
