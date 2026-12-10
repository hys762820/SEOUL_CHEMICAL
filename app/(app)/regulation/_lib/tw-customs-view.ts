// 대만 財政部關務署 화면 글자(94단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const TW_CUSTOMS_SOURCE: string = "tw-customs";
export const TW_CUSTOMS_SITE_KO = "대만 關務署(세관)";
/** 출처 줄(「財政部關務署」政府網站資料開放宣告: 상업 이용 가능, "使用時，應註明出處") */
export const TW_CUSTOMS_SOURCE_LINE =
  "出處: 財政部關務署(web.customs.gov.tw). 물품 이름·대상국·공고 날짜·공고 번호·세율·기간을 옮기고 한국어 번역을 붙였습니다(가공). 첨부 공고(PDF)는 받지 않습니다.";
/** sameCase: 같은 반덤핑 사건을 국제무역서(tw-trade)가 먼저 알렸으면 이 줄은 카드·메일·"새 문서"에 넣지 않는다(메일은 한 번만) */
export const TW_CUSTOMS_LABEL = { baseline: "기준 등록", sameCase: "같은 사건(국제무역서)" } as const;
export const TW_CUSTOMS_AD_PAGE = "https://web.customs.gov.tw/multiplehtml/717";

/** 대상국 한국어 */
export const TWC_COUNTRY_KO: Readonly<Record<string, string>> = {
  中國大陸: "중국",
  韓國: "한국",
  日本: "일본",
  越南: "베트남",
  印度: "인도",
  印尼: "인도네시아",
  馬來西亞: "말레이시아",
  泰國: "태국",
  巴西: "브라질",
  烏克蘭: "우크라이나",
  墨西哥: "멕시코",
  波蘭: "폴란드",
  俄羅斯: "러시아",
};
export const twcCountriesKo = (origin: string) =>
  origin
    .split(/[·,]/)
    .filter(Boolean)
    .map((c) => TWC_COUNTRY_KO[c] ?? c)
    .join("·");
/** 反傾銷稅 → 반덤핑, 平衡稅 → 상계관세 */
export const twcDutyKo = (duty: string) => (/平衡/.test(duty) ? "상계관세" : "반덤핑");
