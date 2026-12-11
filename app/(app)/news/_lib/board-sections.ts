// 이 파일은 뉴스 화면의 탭·버튼 나누기 규칙 역할을 한다 (2026-12-10 사용자 결정: "궁금한 것 기준"으로 탭 재구성).
// 예전에는 탭이 국내/해외(나라), KOTRA·중국 원문(출처), 품목이 섞여 있어 요소 소식 하나도 네 탭에 흩어졌다.
// 이제 탭은 "무엇에 관한 소식인지"로 나누고, 국내·해외·중국 기사를 주제별로 함께 보여 준다.
//   - 관세·규제: 정부 발표 / 반덤핑·관세 / 수출 통제 / 화학물질 규제
//   - 시장·수급: 원료 시장 / 공급 차질 / 품목 소식
//   - 물류: 운임·항로·항만·통관
//   - 나라별 소식(KOTRA)과 내 스크랩은 따로 탭
// 수집 규칙과 저장된 분류 이름은 그대로 두고, 화면에 놓을 자리만 여기서 정한다. DB 를 부르지 않아 테스트에서도 쓴다.

import type { NewsArticle } from "./collect";
import { FOREIGN_GOV_TOPIC, GOV_CATEGORY, MARKET_TOPIC_LABEL, ZH_TOPIC } from "./keywords";

export type SectionKey = "rules" | "market" | "logistics";
/** 기사가 어디 소식인지 (화면 위 "지역" 거르기와 기사 꼬리표) */
export type Region = "국내" | "해외" | "중국 원문";

export type Placed = { section: SectionKey; button: string | null; region: Region };

export const BTN_GOV = "정부 발표";
export const BTN_TARIFF = "반덤핑·관세";
export const BTN_EXPORT = "수출 통제";
export const BTN_CHEM_RULE = "화학물질 규제";
export const BTN_MARKET = MARKET_TOPIC_LABEL; // "원료 시장"
export const BTN_SUPPLY = "공급 차질";
export const BTN_PRODUCT = "품목 소식";

/** 탭 이름, 탭 안 한 줄 설명, 분류 버튼(순서대로)과 버튼에 마우스를 올리면 보일 설명 */
export const SECTIONS: Record<SectionKey, { label: string; about: string; buttons: { name: string; help: string }[] }> = {
  rules: {
    label: "관세·규제",
    about: "무역 규칙이 바뀐 소식: 정부 발표, 반덤핑·관세, 수출 통제, 화학물질 제도",
    buttons: [
      { name: BTN_GOV, help: "국내 부처(산업통상부·재정경제부·관세청)와 미국 관보·USTR·EU 집행위원회의 무역 관련 발표" },
      { name: BTN_TARIFF, help: "화학·원료 반덤핑·관세·수입 규제, 거래국(중국·인도·베트남·미국)의 관세·무역 협상" },
      { name: BTN_EXPORT, help: "화학·비료·원료의 수출 금지·제한, 거래국의 수출 통제" },
      { name: BTN_CHEM_RULE, help: "화평법·화관법 같은 국내 화학물질 제도" },
    ],
  },
  market: {
    label: "시장·수급",
    about: "원료 가격·수급과 공급 문제, 회사 품목 소식",
    buttons: [
      { name: BTN_MARKET, help: "비료·요소, 기초 화학 원료, 가성소다·소다회, 제설제의 가격·수급·생산" },
      { name: BTN_SUPPLY, help: "공장 가동 중단·불가항력·화재, 품귀·수급 문제" },
      { name: BTN_PRODUCT, help: "회사 품목 이름이 나오는 기사 (위 '품목'을 고르면 그 품목만)" },
    ],
  },
  logistics: {
    label: "물류",
    about: "해상 운임, 주요 항로(수에즈·파나마 등), 항만 파업, 통관",
    buttons: [],
  },
};

/** 제목에 이 말이 있으면 수출 통제 소식 (국내 "공급 차질"과 중국 원문 기사를 나눌 때) */
const EXPORT_CONTROL_WORDS = ["수출 통제", "수출통제", "수출 규제", "수출 금지", "수출 제한", "수출 중단", "出口管制", "出口限制", "出口禁令", "出口许可", "出口配额", "出口法检"];
/** 제목에 이 말이 있으면 반덤핑·관세 소식 (중국 원문 기사) */
const TARIFF_WORDS = ["반덤핑", "덤핑", "관세", "反倾销", "关税"];

const titleOf = (a: NewsArticle) => `${a.title} ${a.titleKo ?? ""}`;
const has = (text: string, words: string[]) => words.some((w) => text.includes(w));

/**
 * 국내 기사(국내 무역 이슈 분류·품목 기사)가 놓일 자리.
 * group 은 화면에 보내기 전 분류 이름(정부 발표, 수입 규제·관세 등) 또는 품목 이름.
 */
export function placeDomestic(a: NewsArticle, group: string, isProduct: boolean): Placed | null {
  const region: Region = "국내";
  if (isProduct) return { section: "market", button: BTN_PRODUCT, region };
  switch (group) {
    case GOV_CATEGORY:
      return { section: "rules", button: BTN_GOV, region };
    case "수입 규제·관세":
      return { section: "rules", button: BTN_TARIFF, region };
    case "화학물질 규제":
      return { section: "rules", button: BTN_CHEM_RULE, region };
    case "화학 원료 시장":
      return { section: "market", button: BTN_MARKET, region };
    case "공급 차질":
      // 국내 공급 차질에는 수출 통제 기사와 품귀·수급 기사가 함께 있다. 수출 통제는 관세·규제로
      return has(a.title, EXPORT_CONTROL_WORDS) ? { section: "rules", button: BTN_EXPORT, region } : { section: "market", button: BTN_SUPPLY, region };
    case "물류·통관":
      return { section: "logistics", button: null, region };
    default:
      return null;
  }
}

/** 해외 기사(NewsData 영어·중국어, 해외 정부 발표)가 놓일 자리. 주제는 화면용으로 바꾼 뒤의 이름(원료 시장 등) */
export function placeOverseas(a: NewsArticle): Placed | null {
  if (a.topic === ZH_TOPIC) {
    const region: Region = "중국 원문";
    const t = titleOf(a);
    if (has(t, EXPORT_CONTROL_WORDS)) return { section: "rules", button: BTN_EXPORT, region };
    if (has(t, TARIFF_WORDS)) return { section: "rules", button: BTN_TARIFF, region };
    return a.product ? { section: "market", button: BTN_PRODUCT, region } : { section: "market", button: BTN_MARKET, region };
  }
  const region: Region = "해외";
  switch (a.topic) {
    case FOREIGN_GOV_TOPIC:
      return { section: "rules", button: BTN_GOV, region };
    case "수출 통제":
      return { section: "rules", button: BTN_EXPORT, region };
    case "반덤핑·관세":
      return { section: "rules", button: BTN_TARIFF, region };
    case "공급 차질":
      return { section: "market", button: BTN_SUPPLY, region };
    case MARKET_TOPIC_LABEL:
      return { section: "market", button: BTN_MARKET, region };
    case "해상 물류":
      return { section: "logistics", button: null, region };
    case undefined:
      return a.product ? { section: "market", button: BTN_PRODUCT, region } : null;
    default:
      return null;
  }
}

/**
 * KOTRA 무역 기사(해외 무역 조치)가 관세·규제·물류 탭에도 놓일 자리. 무역 조치가 아니면 null (나라별 소식 탭에만 보인다).
 * isTradeRelevant: 회사 관련이거나 회사와 먼 산업만 다루지 않는 무역 조치 기사인지 (게시판이 판단해 넘긴다)
 */
export function placeKotra(a: NewsArticle, isTradeRelevant: boolean): Placed | null {
  if (!isTradeRelevant) return null;
  const region: Region = "해외";
  if (has(a.title, EXPORT_CONTROL_WORDS)) return { section: "rules", button: BTN_EXPORT, region };
  if (has(a.title, ["관세", "반덤핑", "덤핑", "세이프가드", "수입규제", "수입 규제"])) return { section: "rules", button: BTN_TARIFF, region };
  if (has(a.title, ["통관", "물류비", "운송비", "화물"])) return { section: "logistics", button: null, region };
  return null;
}
