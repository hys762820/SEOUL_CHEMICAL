// 대만 經濟部國際貿易署 공고 화면 글자(93단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const TW_TRADE_SOURCE: string = "tw-trade";
export const TW_TRADE_SITE_KO = "대만 국제무역서 공고";
/** 출처 줄(政府資料開放授權條款 第1版: 상업 이용 가능, "使用時，應註明出處") */
export const TW_TRADE_SOURCE_LINE =
  "出處: 經濟部國際貿易署 經貿資訊網(trade.gov.tw), 政府資料開放授權條款-第1版. 공고 날짜·제목·CCC 코드·규정 코드를 옮기고 한국어 번역을 붙였습니다(가공).";
/** sameCase(94단계): 같은 반덤핑 사건을 대만 세관(tw-customs)이 먼저 알렸으면 이 줄은 카드·메일·"새 문서"에 넣지 않는다(메일은 한 번만) */
export const TW_TRADE_LABEL = { baseline: "기준 등록", sameCase: "같은 사건(대만 세관)" } as const;
