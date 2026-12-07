// 이 파일은 정부 보도자료(산업통상부·재정경제부·관세청 RSS) 읽기와 거르기를 확인하는 자동 테스트 역할을 한다.
// 실제 부처 RSS 모양(2026-12-02 확인)을 본뜬 글자로 시험하고, 인터넷에는 접속하지 않는다.
// 실행: npm test

import { describe, expect, it } from "vitest";
import { sampleGovPress } from "../_adapters/gov-press";
import { govDateToIso, parseGovRss } from "../_adapters/gov-press/types";
import { fetchGovPress, isDroppedForeignGov, isGovTradeTitle } from "../_lib/collect";
import { GOV_CATEGORY } from "../_lib/keywords";

describe("부처 RSS 읽기", () => {
  it("CDATA 제목 안의 ] 기호, 날짜만 있는 산업통상부 날짜, 시각까지 있는 재정경제부 날짜를 읽는다", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>보도</title>
      <item>
        <title><![CDATA[2026년 11월 수출입 현황 [잠정치]]]></title>
        <link><![CDATA[https://gov.example.com/a?x=1&amp;y=2]]></link>
        <pubDate><![CDATA[2026-12-02]]></pubDate>
      </item>
      <item>
        <title><![CDATA[산업 경쟁력 강화를 위해  내년도 할당관세 추진]]></title>
        <link>http://gov.example.com/b</link>
        <pubDate>2026-12-02 08:33:44.0</pubDate>
      </item>
      <item><title></title><link>https://gov.example.com/c</link></item>
    </channel></rss>`;
    const items = parseGovRss(xml, "샘플부");
    expect(items).toHaveLength(2); // 제목 없는 줄은 뺀다
    expect(items[0].title).toBe("2026년 11월 수출입 현황 [잠정치]");
    expect(items[0].link).toBe("https://gov.example.com/a?x=1&y=2");
    expect(items[0].publishedAt).toBe("2026-12-02T00:00:00.000Z"); // 날짜만 오면 서울 오전 9시
    expect(items[1].title).toBe("산업 경쟁력 강화를 위해 내년도 할당관세 추진"); // 빈칸 두 개는 하나로
    expect(items[1].publishedAt).toBe("2026-12-01T23:33:44.000Z");
    expect(items[1].ministry).toBe("샘플부");
  });

  it("보통 RSS 날짜와 읽을 수 없는 날짜", () => {
    expect(govDateToIso("Tue, 01 Dec 2026 10:00:00 +0900")).toBe("2026-12-01T01:00:00.000Z");
    expect(govDateToIso("$dateFormater")).toBe("");
  });
});

describe("무역 관련 보도자료만 남기기 (2026-12-02 실제 제목)", () => {
  const keep = [
    "산업 경쟁력 강화 및 민생 안정을 위해 내년도 할당관세 추진",
    "2026년 11월 수출입 현황 [잠정치]",
    "2026년 11월 수출입 동향",
    "관세청, 요소 수입 통관 지원 강화", // 관세청 보도자료라도 품목·무역 말이 있으면 남긴다
    "산업부, 美 301조 과잉생산 관세 대응 민관합동 TF 회의 개최",
    "한-인도 포괄적경제동반자협정(CEPA) 제14차 개선협상 개최",
  ];
  const drop = [
    "한-몽골 ‘수출입 안전관리 우수업체 상호인정약정(AEO MRA)’ 발효", // 2026-12-07 사용자 결정: 통관 인증 협정은 업무와 멀다
    "'26.11월 소비자물가 동향",
    "관세평가분류원, 2026 관세평가 공모전 시상식 및 제43차 관세평가포럼 개최",
    "관세청 10월의 마약단속왕에 장문철 주무관 선정",
    "관세청, 수출 초보기업 위한 ‘온라인 수출 아카데미’ 개설",
    "겨울철 온열피복, 안전 수칙 확인하고 따뜻하게 입으세요!",
    "개인투자용 국채 12월 발행 미실시",
    "수출 1조 달러 시대, 중소·중견기업과 함께 열었다",
    "선도기술 보유 외투기업과 국내 산학연 손잡고 첨단산업 공급망 키운다",
    // 부처 이름 "관세청"·"관세행정"의 "관세"는 무역 말로 치지 않는다
    "관세청, 디지털 소통 분야 6관왕 달성… 국민 눈높이 콘텐츠로 소통 역량 입증",
    "K-관세행정시스템, 중남미 수출 교두보 확보... 과테말라 전자통관시스템(유니패스) 개통",
    "아·태 및 아프리카 세관공무원, 한국 관세행정 배운다",
    "관세청, 무역기반 재정·금융 편취 범죄(TBFC)근절 협업을 위해 6개 기관과 양해각서(MOU) 체결",
  ];
  it.each(keep)("남김: %s", (t) => expect(isGovTradeTitle(t)).toBe(true));
  it.each(drop)("뺌: %s", (t) => expect(isGovTradeTitle(t)).toBe(false));
  it("회사 품목 이름이 제목에 있으면 무역 말이 없어도 남긴다", () => {
    expect(isGovTradeTitle("차량용 요소수 재고 점검 결과")).toBe(true);
  });
});

describe("정부 보도자료 모으기 (샘플)", () => {
  it("무역 관련만, 정부 발표 분류와 부처 이름을 붙여 최신순으로 돌려준다", async () => {
    const found = await fetchGovPress(sampleGovPress);
    expect(found.length).toBeGreaterThanOrEqual(3);
    expect(found.every((a) => a.source === "gov" && a.category === GOV_CATEGORY)).toBe(true);
    expect(found.map((a) => a.press)).toEqual(expect.arrayContaining(["산업통상부", "재정경제부", "관세청"]));
    expect(found.some((a) => a.title.includes("시상식") || a.title.includes("국고채") || a.title.includes("안전 수칙"))).toBe(false);
    const dates = found.map((a) => a.publishedAt);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("한 부처가 실패해도 다른 부처는 받고 실패를 알린다", async () => {
    const warnings: string[] = [];
    const broken = {
      ...sampleGovPress,
      async listLatest(feed: (typeof sampleGovPress.feeds)[number]) {
        if (feed.ministry === "관세청") throw new Error("관세청 보도자료 받지 못함: 응답 500");
        return sampleGovPress.listLatest(feed);
      },
    };
    const found = await fetchGovPress(broken, (m) => warnings.push(m));
    expect(found.length).toBeGreaterThan(0);
    expect(found.some((a) => a.press === "관세청")).toBe(false);
    expect(warnings).toEqual(["관세청 보도자료 받지 못함: 응답 500"]);
  });
});

describe("해외 정부 발표 (미국 관보·USTR·EU, 샘플)", () => {
  it("화학·무역 관련 글만 남기고 연설·철강 공고·나라 소개 페이지는 뺀다", async () => {
    const { sampleForeignGov } = await import("../_adapters/foreign-gov");
    const { fetchForeignGovPress } = await import("../_lib/collect");
    const found = await fetchForeignGovPress(sampleForeignGov);
    const titles = found.map((a) => a.title);
    expect(titles).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Urea Ammonium Nitrate"),
        expect.stringContaining("Section 301"),
        expect.stringContaining("anti-dumping"),
      ]),
    );
    expect(titles.some((t) => t.includes("Steel") || t.includes("Speech") || t.endsWith("Sample Country"))).toBe(false);
    expect(found.every((a) => a.source === "gov" && a.topic === "해외 정부 발표" && (a.country === "미국" || a.country === "EU"))).toBe(true);
  });

  it("미국 관보 응답을 읽는다", async () => {
    const { parseFederalRegister } = await import("../_adapters/foreign-gov/types");
    const items = parseFederalRegister(
      { results: [{ title: "Certain Choline Salts From the People's Republic of China", html_url: "https://gov.example.com/d/1", publication_date: "2026-11-30" }, { title: "", html_url: "x" }] },
      { publisher: "미국 관보(상무부)", country: "미국" },
    );
    expect(items).toHaveLength(1);
    expect(items[0].publishedAt).toBe("2026-11-30T17:00:00.000Z");
  });
});

describe("해외 정부 발표에서 기관별로 빼는 제목 (2026-12-03 USTR 실제 제목)", () => {
  it("USTR 의 브라질 301조·환영 글·회의 결과는 빼고, 과잉생산 301조는 남긴다", () => {
    const usTR = "미국 무역대표부(USTR)";
    expect(isDroppedForeignGov("USTR Invites Public Comment on Proposed Modifications of the Section 301 Action Regarding Brazil’s Unreasonable Acts", usTR)).toBe(true);
    expect(isDroppedForeignGov("American Farmers, Manufacturers, and Producers Praise the Trump Administration’s Proposed Tariff Action", usTR)).toBe(true);
    expect(isDroppedForeignGov("Readout of First Meeting of the Agricultural Working Group Under the Framework of the U.S.-China Board of Trade", usTR)).toBe(true);
    expect(isDroppedForeignGov("USTR Makes Determinations and Proposes Actions in 14 Section 301 Investigations Relating to Structural Excess Capacity", usTR)).toBe(false);
    // EU 는 환영 글이라도 탄소국경세 같은 발표는 남긴다
    expect(isDroppedForeignGov("Commission welcomes political agreement on the strengthening of the Carbon Border Adjustment Mechanism", "EU 집행위원회")).toBe(false);
  });
});

describe("관세청 보도자료 주소 고치기 (2026-12-07)", () => {
  it("목록 화면에서 확인 값을 읽어 열리는 주소로 바꾼다", async () => {
    const { parseCustomsTokens, fixCustomsLink } = await import("../_adapters/gov-press/types");
    const html = `<a href="javascript:" data-mi="2891" data-bbs="1362" data-id="10185707" data-url="6350b16461c5dd0a7ed73277d3265080" class="nttInfoBtn">`;
    const tokens = parseCustomsTokens(html);
    expect(fixCustomsLink("http://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?mi=2891&nttSn=10185707", tokens)).toBe(
      "https://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?mi=2891&bbsId=1362&nttSn=10185707&nttSnUrl=6350b16461c5dd0a7ed73277d3265080",
    );
  });
  it("확인 값을 못 찾으면 보도자료 목록 화면으로, 다른 부처 주소는 그대로", async () => {
    const { fixCustomsLink } = await import("../_adapters/gov-press/types");
    expect(fixCustomsLink("http://www.customs.go.kr/kcs/na/ntt/selectNttInfo.do?mi=2891&nttSn=1", new Map())).toContain("selectNttList.do");
    expect(fixCustomsLink("https://www.motir.go.kr/kor/article/x", new Map())).toBe("https://www.motir.go.kr/kor/article/x");
  });
});

describe("정부 보도자료 주소 https (2026-12-07)", () => {
  it("http 주소는 https 로 바꾼다 (재정경제부 http 주소는 첫 화면으로 가서)", async () => {
    const { parseGovRss } = await import("../_adapters/gov-press/types");
    const xml = `<rss><channel><item><title>내년도 할당관세 추진</title><link><![CDATA[http://mofe.go.kr/nw/nes/detailNesDtaView.do?searchBbsId=A&amp;searchNttId=B]]></link><pubDate>Mon, 01 Dec 2026 09:00:00 +0900</pubDate></item></channel></rss>`;
    expect(parseGovRss(xml, "재정경제부")[0].link).toBe("https://mofe.go.kr/nw/nes/detailNesDtaView.do?searchBbsId=A&searchNttId=B");
  });
});
