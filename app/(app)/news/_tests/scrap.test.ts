// 이 파일은 스크랩한 기사를 국내·해외·중국·KOTRA 로 나누는 규칙의 자동 테스트 역할을 한다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { KO_TOPIC, ZH_TOPIC } from "../_lib/keywords";
import { scrapSection } from "../_lib/scrap";

describe("스크랩 기사 나누기", () => {
  it("출처와 주제로 국내·해외·중국·KOTRA 를 정한다", () => {
    expect(scrapSection({ source: "kotra" })).toBe("KOTRA");
    expect(scrapSection({ source: "newsdata", topic: ZH_TOPIC })).toBe("중국");
    expect(scrapSection({ source: "newsdata", topic: KO_TOPIC })).toBe("국내");
    expect(scrapSection({ source: "finlight" })).toBe("국내");
    expect(scrapSection({ source: "gov" })).toBe("국내"); // 국내 부처 보도자료
    expect(scrapSection({ source: "gov", country: "미국" })).toBe("해외"); // 해외 정부 발표
    expect(scrapSection({ source: "newsdata", topic: "수출 통제" })).toBe("해외");
  });
});
