// 이 파일은 뉴스 화면의 탭·버튼 나누기 규칙(board-sections.ts)을 확인하는 자동 테스트다 (2026-12-10 "궁금한 것 기준" 탭).
// 가짜 기사로만 확인한다. DB 는 읽지 않는다.

import { describe, expect, it } from "vitest";
import type { NewsArticle } from "../_lib/collect";
import { BTN_EXPORT, BTN_GOV, BTN_MARKET, BTN_PRODUCT, BTN_SUPPLY, BTN_TARIFF, SECTIONS, placeDomestic, placeKotra, placeOverseas } from "../_lib/board-sections";
import { DOMESTIC_CATEGORIES, FOREIGN_GOV_TOPIC, GOV_CATEGORY, MARKET_TOPIC_LABEL, SHOWN_OVERSEAS_TOPICS, ZH_TOPIC } from "../_lib/keywords";

function art(title: string, extra: Partial<NewsArticle> = {}): NewsArticle {
  return { source: "newsdata", title, url: `https://example.com/${encodeURIComponent(title)}`, press: "가짜", publishedAt: "2026-12-09T00:00:00Z", importance: "일반", ...extra };
}

describe("뉴스 탭 나누기 (궁금한 것 기준)", () => {
  it("국내 분류와 해외 주제는 모두 어딘가에 놓인다 (빠지는 분류가 없다)", () => {
    for (const c of DOMESTIC_CATEGORIES.filter((c) => c.key !== "partner-trade")) {
      expect(placeDomestic(art("제목"), c.label, false), c.label).not.toBeNull();
    }
    expect(placeDomestic(art("제목"), GOV_CATEGORY, false)).not.toBeNull();
    for (const t of [FOREIGN_GOV_TOPIC, ...SHOWN_OVERSEAS_TOPICS]) expect(placeOverseas(art("title", { topic: t })), t).not.toBeNull();
  });

  it("버튼 이름은 탭에 정의된 것만 쓴다", () => {
    const names = new Set(Object.values(SECTIONS).flatMap((s) => s.buttons.map((b) => b.name)));
    for (const b of [BTN_GOV, BTN_TARIFF, BTN_EXPORT, BTN_MARKET, BTN_SUPPLY, BTN_PRODUCT]) expect(names.has(b), b).toBe(true);
  });

  it("국내·해외 관세 기사는 같은 '관세·규제 > 반덤핑·관세'에 지역만 다르게", () => {
    expect(placeDomestic(art("무역위, 중국산 PVC 덤핑방지관세"), "수입 규제·관세", false)).toEqual({ section: "rules", button: BTN_TARIFF, region: "국내" });
    expect(placeOverseas(art("India anti-dumping duty on soda ash", { topic: "반덤핑·관세" }))).toEqual({ section: "rules", button: BTN_TARIFF, region: "해외" });
  });

  it("국내 공급 차질은 수출 통제면 관세·규제로, 품귀·수급이면 시장·수급으로", () => {
    expect(placeDomestic(art("中, 요소 수출 통제 확대"), "공급 차질", false)?.section).toBe("rules");
    expect(placeDomestic(art("요소수 품귀 우려"), "공급 차질", false)).toEqual({ section: "market", button: BTN_SUPPLY, region: "국내" });
  });

  it("중국 원문: 수출 통제·반덤핑은 관세·규제, 품목 기사는 품목 소식, 업계 일반은 원료 시장", () => {
    expect(placeOverseas(art("商务部 尿素出口管制", { topic: ZH_TOPIC }))).toEqual({ section: "rules", button: BTN_EXPORT, region: "중국 원문" });
    expect(placeOverseas(art("反倾销调查", { topic: ZH_TOPIC }))?.button).toBe(BTN_TARIFF);
    expect(placeOverseas(art("尿素价格上涨", { topic: ZH_TOPIC, product: "요소" }))).toEqual({ section: "market", button: BTN_PRODUCT, region: "중국 원문" });
    expect(placeOverseas(art("化肥市场", { topic: ZH_TOPIC }))?.button).toBe(BTN_MARKET);
  });

  it("품목 기사는 국내·해외 모두 '시장·수급 > 품목 소식'", () => {
    expect(placeDomestic(art("요소수 가격"), "요소", true)).toEqual({ section: "market", button: BTN_PRODUCT, region: "국내" });
    expect(placeOverseas(art("Urea price", { product: "요소" }))).toEqual({ section: "market", button: BTN_PRODUCT, region: "해외" });
  });

  it("KOTRA 무역 기사: 무역 조치면 관세·규제·물류에도, 아니면 나라별 소식에만", () => {
    expect(placeKotra(art("인도, 중국산 화학제품 반덤핑 관세"), true)?.button).toBe(BTN_TARIFF);
    expect(placeKotra(art("베트남 통관 절차 변경"), true)?.section).toBe("logistics");
    expect(placeKotra(art("인도 반덤핑 관세"), false)).toBeNull();
    expect(placeKotra(art("베트남 화학 시장 동향"), true)).toBeNull();
  });
});

describe("2026-12-11 직원 입장 점검 반영", () => {
  // 2026-12-11 김민정·뉴스 담당 합의로 바뀜: 예전에는 '정부 발표'와 '반덤핑·관세' 둘 다에 보였다
  it("정부의 반덤핑·상계관세 판정도 '정부 발표'에만 보인다", () => {
    const p = placeOverseas(art("Sodium Nitrite From India: Final Results of Countervailing Duty Review", { topic: FOREIGN_GOV_TOPIC }));
    expect(p).toMatchObject({ button: BTN_GOV });
    expect(p?.also).toBeUndefined();
    expect(placeDomestic(art("태국산 구연산 반덤핑 관세 재심"), GOV_CATEGORY, false)).toEqual({ section: "rules", button: BTN_GOV, region: "국내" });
    expect(placeDomestic(art("12월 1일~10일 수출입 현황"), GOV_CATEGORY, false)?.also).toBeUndefined();
  });
  it("공장 가동 중단·폐쇄·품귀 기사는 '공급 차질'로", () => {
    expect(placeOverseas(art("Iran's Khorasan petrochemical halts urea and ammonia plants", { topic: MARKET_TOPIC_LABEL }))?.button).toBe(BTN_SUPPLY);
    expect(placeOverseas(art("Ohio faces road salt shortage", { product: "제설용 소금" }))?.button).toBe(BTN_SUPPLY);
    expect(placeOverseas(art("Urea price rises", { topic: MARKET_TOPIC_LABEL }))?.button).toBe(BTN_MARKET);
  });
});
