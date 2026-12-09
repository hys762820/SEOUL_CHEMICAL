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
  it("국내·해외를 합쳐 제재 → 품목 공급 차질 → 나머지(긴급 → 주의 → 일반)", () => {
    const domestic = [art("d1", "주의", 4, "가성소다 수출 제한 A"), art("d2", "일반", 5, "요소 재고 B")];
    const overseas = [art("o1", "긴급", 1, "황산 공장 폭발 C"), art("o2", "주의", 3, "염화칼슘 관세 D")];
    const top = pickHomeTop(domestic, overseas, ["가성소다", "요소", "황산", "염화칼슘"]);
    // d1 은 수출 제한(제재), o1 은 품목 공급 차질(폭발), 나머지는 주의 → 일반
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["d1", "o1", "o2", "d2"]);
  });

  it("최대 5건", () => {
    const titles = ["가성소다 울산 공장 정전", "가성소다 수요 급증 전망", "가성소다 가격 인상 예고", "가성소다 물류 파업 영향", "가성소다 신규 설비 착공", "가성소다 재고 바닥", "가성소다 품질 기준 개정"];
    const many = titles.map((t, i) => art(`m${i}`, "주의", 4, t));
    expect(HOME_TOP_LIMIT).toBe(5);
    expect(pickHomeTop(many, [], ["가성소다"])).toHaveLength(5);
  });

  it("위험 신호 먼저: 화학 제재(덤핑은 14일까지) → 품목 공급 차질 → 일반 제재 → 화학 원료 전반 → 회사 품목", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const domestic = [
      art("prod", "긴급", 6, "가성소다 가격 강세"),
      art("supply", "주의", 6, "가성소다 공장 화재로 생산 중단"),
      art("chem", "주의", 6, "석유화학 업계 감산 확대"),
      art("tariff", "주의", 5, "미국, 수입품 관세 인상 발표"),
      { ...art("dump", "일반", 1, "중국산 PET 수지 반덤핑 관세 부과"), publishedAt: "2026-11-25T00:00:00Z" },
      // 14일보다 오래된 덤핑 기사는 빠진다 (22일 전)
      { ...art("olddump", "긴급", 1, "인도산 석유화학 수지 반덤핑 조사 개시"), publishedAt: "2026-11-15T00:00:00Z" },
    ];
    const top = pickHomeTop(domestic, [], ["가성소다"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["dump", "supply", "tariff", "chem", "prod"]);
  });

  it("무역 이슈는 품목 제한 없이 받되, 회사와 먼 산업·관세청 체납 소식과 오래된 기사는 뺀다", () => {
    const now = new Date("2026-12-07T00:00:00Z").getTime();
    const gov = (id: string, title: string) => ({ ...art(id, "주의", 5, title), source: "gov" as const });
    const domestic = [
      art("rare", "주의", 5, "중국, 희토류 수출 통제 강화"),
      gov("quota", "내년도 할당관세 추진"),
      art("chip", "주의", 5, "미국, 반도체 수출 통제 확대"),
      // 2026-12-09: 타이어 산업 관세 기사도 뺀다
      art("tire", "주의", 5, "EU, 중국산 타이어에 추가 관세…K타이어 3사도 '불똥'"),
      gov("arrears", "관세 고액·상습 체납자 명단공개"),
      gov("kcs", "관세청, 세관 직원 교육"),
      { ...art("old", "긴급", 1, "가성소다 수입 금지"), publishedAt: "2026-11-20T00:00:00Z" },
    ];
    const top = pickHomeTop(domestic, [], ["가성소다"], { now });
    // 할당관세(관세를 낮추는 제도)는 제재가 아니라서 홈 위험 신호에 들지 않는다
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["rare"]);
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

describe("홈: 반덤핑·수출입 제재 같은 위험 신호 먼저 (2026-12-07 담당자 요청)", () => {
  const now = new Date("2026-12-07T00:00:00Z").getTime();
  it("화학 제재 → 한국 관련 제재 → 해외 일반 제재. 관세 인하 같은 좋은 소식은 위험 신호 뒤, 제재 말이 없는 일반 무역 기사는 빠진다", () => {
    const domestic = [
      // 예시 산업: 타이어는 2026-12-09 부터 빼는 산업이라 유리병으로 바꿈
      art("kr", "주의", 3, "한국산 유리병에 반덤핑 관세 부과"),
      art("good", "주의", 3, "정부, 수입 원자재 관세 부담 낮춘다"),
    ];
    const overseas = [
      art("ca", "주의", 6, "Canada imposes sanctions on Russian banks"),
      art("talk", "주의", 6, "Canada backs down in Trump tariff talks"),
      art("chem", "주의", 2, "Thailand chemical export ban"),
    ];
    const top = pickHomeTop(domestic, overseas, ["요소"], { now });
    // good(원자재 관세 인하)은 제재가 아니라 '화학 원료 전반' 묶음으로 맨 뒤
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["chem", "kr", "ca", "good"]);
  });

  it("말이 떨어져 있어도 수출입 금지면 제재로 본다 (ban on ... exports)", () => {
    const overseas = [art("fert", "주의", 5, "Ministry proposes six-month ban on mineral fertilizer exports")];
    const top = pickHomeTop([], overseas, ["요소"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["fert"]);
  });

  it("같은 품목 공급 차질은 1건만 (제목에 걸린 품목 말이 하나라도 겹치면 같은 품목)", () => {
    const overseas = [
      art("s1", "긴급", 6, "Town gets a third of road salt after mine shutdown"),
      { ...art("s2", "주의", 5, "Town faces road salt shortage"), titleKo: "제설용 소금 부족 직면" },
    ];
    const top = pickHomeTop([], overseas, ["제설용 소금", "road salt"], { now });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["s1"]);
  });
});

describe("홈: AI 순위대로 줄 세우기 (2026-12-07)", () => {
  const now = new Date("2026-12-07T00:00:00Z").getTime();
  const overseas = [
    art("a", "주의", 5, "Thailand chemical export ban"),
    art("b", "긴급", 6, "Iran plant halts urea units"),
    art("c", "주의", 4, "China imposes anti-dumping duty on caustic soda"),
  ];
  it("순위가 있으면 그 순서, 순위에 없는 기사는 뒤에 규칙 순서로", async () => {
    const rule = pickHomeTop([], overseas, ["urea", "caustic soda"], { now }).map((a) => a.url.split("/").pop());
    const top = pickHomeTop([], overseas, ["urea", "caustic soda"], { now, ranking: ["https://example.com/b"] });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["b", ...rule.filter((x) => x !== "b")]);
  });
  it("순위에 있지만 숨긴 기사(목록에 없음)는 건너뛰고 다음 기사가 채운다", () => {
    const top = pickHomeTop([], overseas.slice(1), ["urea", "caustic soda"], {
      now,
      ranking: ["https://example.com/a", "https://example.com/c", "https://example.com/b"],
    });
    expect(top.map((a) => a.url.split("/").pop())).toEqual(["c", "b"]);
  });
  it("순위가 비어 있으면(AI 키 없음·실패) 규칙 순서 그대로", () => {
    const rule = pickHomeTop([], overseas, ["urea", "caustic soda"], { now });
    expect(pickHomeTop([], overseas, ["urea", "caustic soda"], { now, ranking: [] })).toEqual(rule);
  });
  it("AI 등급: 높은 등급 먼저, 같은 등급은 규칙 순서. 없는 번호·두 번·범위 밖 등급은 뺀다", async () => {
    const { rankByGrade } = await import("../_adapters/article-ai/pairs");
    const out = rankByGrade(
      [
        { id: 3, grade: 2, reason: "회의" },
        { id: 1, grade: 4, reason: "제재" },
        { id: 2, grade: 4, reason: "제재2" },
        { id: 9, grade: 5, reason: "없는 번호" },
        { id: 1, grade: 1, reason: "두 번" },
        { id: 4, grade: 7, reason: "범위 밖" },
        { id: 5, grade: 5, reason: "공급 차질" },
      ],
      [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
    );
    expect(out.map((r) => r.id)).toEqual([5, 1, 2, 3]);
    expect(out[0].reason).toBe("[5] 공급 차질");
  });
});

describe("홈 보이는 순서: 긴급 → 주의 → 일반 (2026-12-08)", () => {
  it("고른 5건 안에서 표시 순으로, 같은 표시끼리는 원래 순서", async () => {
    const { orderByImportance } = await import("../_lib/briefing");
    const items = [art("a", "주의", 6), art("b", "긴급", 5), art("c", "일반", 4), art("d", "주의", 3), art("e", "긴급", 2)];
    expect(orderByImportance(items).map((x) => x.url.split("/").pop())).toEqual(["b", "e", "a", "d", "c"]);
  });
});
