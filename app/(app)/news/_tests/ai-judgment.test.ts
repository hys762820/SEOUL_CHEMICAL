// 이 파일은 AI 기사 판단 결과를 화면에 적용하는 규칙과 쪽 번호 계산의 자동 테스트 역할을 한다.
// (AI 를 실제로 부르지 않는다. AI 가 준 답을 믿을 수 있는 것만 남기는지, 화면에서 어떻게 빼는지만 본다)
// 실행: npm test

import { describe, expect, it } from "vitest";
import { validPairs } from "../_adapters/article-ai/pairs";
import { sampleArticleAi } from "../_adapters/article-ai/sample";
import { pageWindow } from "../_lib/paging";
import { applyAiJudgment, parseAiNote } from "../_lib/text";

const fresh = [
  { id: 10, title: "새 기사 A" },
  { id: 11, title: "새 기사 B" },
  { id: 12, title: "새 기사 C" },
];
const known = [{ id: 3, title: "기존 기사" }];

describe("같은 기사 쌍 검사 (validPairs)", () => {
  it("새 기사가 먼저 저장된 기사를 가리키면 남긴다", () => {
    expect(validPairs([{ id: 10, same_as: 3 }, { id: 12, same_as: 11 }], fresh, known)).toEqual([
      { id: 10, sameAs: 3 },
      { id: 12, sameAs: 11 },
    ]);
  });

  it("서로 가리키거나 자기 자신·나중 기사를 가리키면 버린다 (둘 다 사라지지 않게)", () => {
    expect(validPairs([{ id: 10, same_as: 11 }, { id: 11, same_as: 11 }], fresh, known)).toEqual([]);
  });

  it("목록에 없는 번호, 기존 기사를 새 기사로 쓴 것은 버린다", () => {
    expect(validPairs([{ id: 3, same_as: 1 }, { id: 11, same_as: 999 }], fresh, known)).toEqual([]);
  });

  it("한 기사에 답이 둘이면 처음 것만", () => {
    expect(validPairs([{ id: 12, same_as: 3 }, { id: 12, same_as: 10 }], fresh, known)).toEqual([{ id: 12, sameAs: 3 }]);
  });
});

describe("화면에 AI 판단 적용 (applyAiJudgment)", () => {
  const items = [
    { url: "a", title: "대표 기사" },
    { url: "b", title: "같은 사건 다른 언론사", aiSameAs: "a" },
    { url: "c", title: "대표가 목록에 없는 기사", aiSameAs: "gone" },
    { url: "d", title: "관련 적은 기사", aiNote: "주가 기사" },
  ];

  it("같은 사건 기사는 대표가 목록에 있을 때만 뺀다", () => {
    expect(applyAiJudgment(items, false).map((a) => a.url)).toEqual(["a", "c", "d"]);
  });

  it("표시만 하는 동안(mark)은 관련 적은 기사도 남기고, hide 면 뺀다", () => {
    expect(applyAiJudgment(items, false).some((a) => a.url === "d")).toBe(true);
    expect(applyAiJudgment(items, true).map((a) => a.url)).toEqual(["a", "c"]);
  });

  it("대표 기사가 관련 적음으로 빠지면 같은 사건 기사는 남는다 (사건이 통째로 사라지지 않게)", () => {
    const list = [
      { url: "a", aiNote: "관련 적음" },
      { url: "b", aiSameAs: "a" },
    ];
    expect(applyAiJudgment(list, true).map((a) => a.url)).toEqual(["b"]);
  });
});

describe("키가 없을 때 (샘플)", () => {
  it("판단을 지어내지 않는다", async () => {
    const r = await sampleArticleAi.judge([{ title: "x", kind: "해외 뉴스", translate: true }], ["요소"]);
    expect(r.results).toEqual([null]);
    expect((await sampleArticleAi.findSameStory([{ id: 1, title: "x" }], [])).pairs).toEqual([]);
  });
});

describe("쪽 번호 줄이기 (pageWindow)", () => {
  it("쪽이 적으면 모두 보인다", () => {
    expect(pageWindow(0, 4)).toEqual([0, 1, 2, 3]);
  });
  it("쪽이 많으면 처음·끝·지금 쪽 앞뒤만, 사이는 …", () => {
    expect(pageWindow(5, 11)).toEqual([0, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(0, 11)).toEqual([0, 1, "gap", 10]);
  });
});

describe("AI 사용량 읽기 (parseAiNote)", () => {
  it("수집 기록 문구에서 판단 건수와 비용을 읽는다", () => {
    expect(parseAiNote("가져온 8건, 새로 저장 0건, AI 판단 20건(관련 적음 4건), AI 비용 약 71원")).toEqual({ judged: 20, irrelevant: 4, costKrw: 71 });
    expect(parseAiNote("새 기사 136건 확인, 같은 기사 15건 찾음, AI 비용 약 108원")).toEqual({ judged: 0, irrelevant: 0, costKrw: 108 });
    expect(parseAiNote(null)).toEqual({ judged: 0, irrelevant: 0, costKrw: 0 });
  });
});
