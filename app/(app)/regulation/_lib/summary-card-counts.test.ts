// 요약 카드 숫자 시험(109단계): 규제 화면 카드와 홈 값이 같은 함수·같은 카드 4개를 쓰는지.
import { describe, expect, it } from "vitest";
import { SCREEN_CARD_LINKS } from "../_components/view";
import { changedTotal, screenCardCount } from "./summary-card-counts";

const summary = { domestic: { count: 5, items: [] }, hazmat: { count: 2, upcoming: 1, items: [] }, hs: { count: 1, items: [] } };

describe("요약 카드 4개", () => {
  it("카드 이름·순서는 규제 화면과 같은 4개(국내 변경 · 위험물·유해화학물질 지정 · HS 코드 변경 · 새 해외 문서)", () => {
    expect(SCREEN_CARD_LINKS.map((c) => [c.key, c.title])).toEqual([
      ["domestic", "국내 변경"],
      ["hazmat", "위험물·유해화학물질 지정"],
      ["hs", "HS 코드 변경"],
      ["overseas", "새 해외 문서"],
    ]);
  });

  it("카드마다 숫자, 합계는 겹치지 않게(지정·HS 는 국내 변경 안의 일부)", () => {
    expect(SCREEN_CARD_LINKS.map((c) => screenCardCount(c.key, summary, 3))).toEqual([5, 2, 1, 3]);
    expect(changedTotal(summary, 3)).toBe(8); // 5 + 3, 카드를 모두 더한 11 이 아님
  });
});
