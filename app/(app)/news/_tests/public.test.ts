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
  it("국내·해외를 합쳐 긴급 → 주의 → 일반, 같은 중요도는 최신순 (무역 조치 기사가 먼저)", () => {
    const domestic = [art("d1", "주의", 4, "가성소다 수출 제한 A"), art("d2", "일반", 5, "요소 재고 B")];
    const overseas = [art("o1", "긴급", 1, "황산 공장 폭발 C"), art("o2", "주의", 3, "염화칼슘 관세 D")];
    const top = pickHomeTop(domestic, overseas, ["가성소다", "요소", "황산", "염화칼슘"]);
    // d1·o2 는 무역 조치(수출 제한·관세) 기사라 먼저, 나머지는 긴급 → 일반
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["d1", "o2", "o1", "d2"]);
  });

  it("최대 5건", () => {
    const titles = ["가성소다 울산 공장 정전", "가성소다 수요 급증 전망", "가성소다 가격 인상 예고", "가성소다 물류 파업 영향", "가성소다 신규 설비 착공", "가성소다 재고 바닥", "가성소다 품질 기준 개정"];
    const many = titles.map((t, i) => art(`m${i}`, "주의", 4, t));
    expect(HOME_TOP_LIMIT).toBe(5);
    expect(pickHomeTop(many, [], ["가성소다"])).toHaveLength(5);
  });

  it("품목 기사 먼저, 그다음 덤핑·반덤핑 → 무역 조치 순. 덤핑 기사는 30일·AI 관련 적음도 넣는다", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const domestic = [
      art("urgent", "긴급", 6, "가성소다 공장 화재로 생산 중단"),
      art("tariff", "주의", 5, "요소 관세 인하"),
      { ...art("dump", "일반", 1, "중국, 한국산 화학 소재 반덤핑 관세 연장"), publishedAt: "2026-11-15T00:00:00Z", aiNote: "관련 적음" },
    ];
    const overseas = [art("ad", "일반", 3, "US anti-dumping duty on Chinese chemical imports")];
    const top = pickHomeTop(domestic, overseas, ["가성소다", "요소"], { now });
    // 회사 품목 기사(tariff·urgent)가 먼저, 그다음 덤핑 기사(ad·dump) (2026-12-07 품목 3 + 덤핑·무역 2)
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["tariff", "urgent", "ad", "dump"]);
  });

  it("화학·품목 말이 없는 무역 기사는 정부 발표여도 넣지 않는다. 오래된 기사도 뺀다", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const gov = (id: string, title: string) => ({ ...art(id, "주의", 5, title), source: "gov" as const });
    const domestic = [
      art("tax", "주의", 5, "법인세 더 걷지만 관세 줄어"),
      gov("gov", "내년도 할당관세 추진"),
      gov("gov301", "美 301조 과잉생산 관세 대응 TF 회의"),
      { ...gov("govchem", "Choline Chloride From China: Preliminary Affirmative Countervailing Duty Determination"), titleKo: "중국산 콜린염 상계관세 예비 판정" },
      { ...art("old", "긴급", 1, "가성소다 수입 금지"), publishedAt: "2026-11-20T00:00:00Z" },
      art("steel", "주의", 5, "철강 반덤핑 관세 부과"),
      art("ev", "주의", 5, "中, 한국산 전기차 소재에 반덤핑 관세 연장"),
    ];
    const top = pickHomeTop(domestic, [], ["가성소다"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["govchem"]);
  });

  it("무역 기사는 회사 품목 기사 먼저, 그다음 품목이 아닌 화학 산업 기사", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const domestic = [
      art("chem", "긴급", 6, "석유화학 제품 수출 통제 강화"),
      art("prod", "일반", 4, "요소 수입 관세 인하"),
    ];
    const top = pickHomeTop(domestic, [], ["요소"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["prod", "chem"]);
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

describe("중국 원문 뉴스 출처 (2026-12-07)", () => {
  it("바이두 백가호 글은 언론사 기사가 아니라서 뺀다", async () => {
    const { isNotNews } = await import("../_lib/collect");
    expect(isNotNews("山东荣成 环保融雪剂生产忙", "百度新闻")).toBe(true);
    expect(isNotNews("烧碱 价格 下调", "上海有色网")).toBe(false);
  });
});

describe("홈 주요 소식: 같은 무역 사건 합치기 (2026-12-07)", () => {
  it("같은 무역 조치 말 + 같은 화학 말을 3일 안에 다룬 기사는 하나만", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const overseas = [
      art("a", "주의", 1, "태국, 월요일부터 광산용 화학물질 수출 금지"),
      art("b", "주의", 1, "미얀마 군정 언론이 하천 오염 과장… 태국은 화학물질 수출 금지 추진"),
      art("c", "주의", 1, "인도, 화학물질 관세 인상"),
    ];
    const top = pickHomeTop([], overseas, ["요소"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["a", "c"]);
  });
});

describe("홈 주요 소식: 품목 3건 + 덤핑·무역 2건 (2026-12-07)", () => {
  const now = new Date("2026-12-07T00:00:00Z").getTime();
  const p = (id: string, title: string) => art(id, "주의", 5, title);
  it("품목 기사가 많아도 덤핑·무역 소식 2자리를 남긴다", () => {
    const domestic = [p("p1", "요소 가격 급등"), p("p2", "가성소다 공장 가동 중단"), p("p3", "요소 재고 바닥"), p("p4", "가성소다 수급 비상"),
      p("d1", "중국산 화학제품 반덤핑 관세 부과"), p("t1", "인도, 화학물질 수출 금지")];
    const top = pickHomeTop(domestic, [], ["요소", "가성소다"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["p1", "p2", "p3", "d1", "t1"]);
  });
  it("덤핑·무역 소식이 적으면 품목 기사가 남은 자리를 채운다", () => {
    const domestic = [p("p1", "요소 가격 급등"), p("p2", "가성소다 공장 가동 중단"), p("p3", "요소 재고 바닥"), p("p4", "가성소다 수급 비상"),
      p("d1", "중국산 화학제품 반덤핑 관세 부과")];
    const top = pickHomeTop(domestic, [], ["요소", "가성소다"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["p1", "p2", "p3", "d1", "p4"]);
  });
});

