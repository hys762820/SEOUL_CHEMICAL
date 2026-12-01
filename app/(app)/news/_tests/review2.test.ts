// 이 파일은 2026-12-01 두 번째 점검에서 고친 문제가 다시 생기지 않는지 확인하는 자동 테스트 역할을 한다.
//   - "리스크 요소", "리튬인산철" 같은 말이 회사 품목 기사(긴급·회사 관련)로 잡히지 않는다
//   - 비슷한 기사 묶음 번호(similarGroupIds)가 기존 같은 기사 합치기(dedupeSimilar)와 같은 결과를 낸다
//   - 비용이 든 실패 질문은 하루 횟수에 센다
// 실행: npm test

import { describe, expect, it } from "vitest";
import { isRelated } from "../_lib/briefing";
import { countsTowardLimit } from "../_lib/chat";
import type { NewsArticle } from "../_lib/collect";
import { importanceReason, judgeImportance } from "../_lib/importance";
import { DEFAULT_RULES } from "../_lib/rules";
import { dedupeSimilar, similarGroupIds } from "../_lib/text";

const words = DEFAULT_RULES.productWords;
const art = (title: string): NewsArticle => ({ source: "kotra", title, url: `https://example.com/${encodeURIComponent(title)}`, press: "", publishedAt: "2026-11-30T00:00:00Z", importance: "일반" });

describe("품목과 헷갈리는 말", () => {
  it('"리스크 요소"는 요소 기사가 아니다 (긴급이 아니라 주의, 회사 관련 아님)', () => {
    const title = "美 관세 인상… 수출기업 리스크 요소 점검";
    expect(judgeImportance(title, words)).toBe("주의");
    expect(isRelated(art(title), words)).toBe(false);
  });

  it('"리튬인산철"은 인산 기사가 아니다', () => {
    const title = "리튬인산철 배터리 반덤핑 조사";
    expect(judgeImportance(title, words)).toBe("주의");
    expect(isRelated(art(title), words)).toBe(false);
  });

  it("진짜 품목 기사는 그대로 긴급", () => {
    expect(judgeImportance("중국, 요소수 수출 통제", words)).toBe("긴급");
    expect(judgeImportance("인도, 인산 수입 반덤핑 관세", words)).toBe("긴급");
    expect(isRelated(art("요르단, 인산염 가공 투자"), words)).toBe(true);
  });
});

describe("비슷한 기사 묶음", () => {
  it("묶음마다 처음 나온 기사만 남기면 dedupeSimilar 와 같다", () => {
    const items = [
      { title: "어기구 의원, 화학물질관리법 개정안 대표발의" },
      { title: "부산항 컨테이너 운임 3주 연속 하락" },
      { title: "어기구 의원, '화학물질관리법 일부개정법률안' 대표 발의" },
      { title: "부산항 컨테이너 운임 3주 연속 하락" },
      { title: "중국 요소 수출 통제 연장" },
    ];
    const ids = similarGroupIds(items);
    const seen = new Set<number>();
    const firsts = items.filter((_, i) => (seen.has(ids[i]) ? false : (seen.add(ids[i]), true)));
    expect(firsts).toEqual(dedupeSimilar(items));
    expect(ids[2]).toBe(ids[0]);
    expect(ids[3]).toBe(ids[1]);
  });
});

describe("영어 기사 합치기", () => {
  it("서로 다른 영어 기사는 요약이 길어도 합치지 않는다 (예전에는 두 글자 조각이 겹쳐 9건이 사라짐)", () => {
    const items = [
      { title: "CF Industries to acquire ammonia facility in Louisiana", summary: "CF Industries Holdings, a global leader in ammonia and nitrogen fertilizer production, announced it will acquire the facility for its operations." },
      { title: "Nutrien targets boost in potash fertilizer output by 2029", summary: "Fertilizer producer Nutrien is looking to increase sales volumes by two million metric tons by 2029, marking its strategy for the coming years." },
      { title: "Zambia boosts local fertilizer production through Chinese investment", summary: "Global conflicts and trade disruptions have driven up fertilizer prices and delayed shipments, exposing Zambia to supply risks in the region." },
    ];
    expect(dedupeSimilar(items)).toHaveLength(3);
  });

  it("같은 영어 기사(제목이 거의 같음)는 하나로 합친다", () => {
    const items = [
      { title: "AMUFERT Signs $1.45 Billion Financing for Angola Fertilizer Plant" },
      { title: "AMUFERT signs $1.45 billion financing for Angola fertilizer plant - Econotimes" },
    ];
    expect(dedupeSimilar(items)).toHaveLength(1);
  });
});

describe("하루 질문 횟수", () => {
  it("답을 받았거나, 실패했어도 인터넷 검색까지 했으면 센다", () => {
    expect(countsTowardLimit(true, 0)).toBe(true);
    expect(countsTowardLimit(false, 3)).toBe(true);
    expect(countsTowardLimit(false, 0)).toBe(false);
    expect(countsTowardLimit(false, undefined)).toBe(false);
  });
});

describe("선정 이유", () => {
  it("영어 단어는 한국어로 보여 준다", () => {
    expect(importanceReason("Thailand Mining-Chemical Export Ban Due Monday")).toBe("금지");
    expect(importanceReason("TFI Statement on Trump's Fertilizer Tariff Exemption")).toBe("관세");
    expect(importanceReason("중국산 PVC 반덤핑 예비판정")).toBe("반덤핑");
    expect(importanceReason("요소 공장 신설")).toBeUndefined();
  });
});
