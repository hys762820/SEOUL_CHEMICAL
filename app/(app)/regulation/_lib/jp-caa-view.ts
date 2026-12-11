// 일본 消費者庁 식품첨가물 화면 글자(97단계). 화면 조각이 불러도 되게 다른 파일을 불러오지 않는다.

// 문자열 형식: 06:30 해외 확인 사이트 목록(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const JP_CAA_SOURCE: string = "jp-caa";
export const JP_CAA_SITE_KO = "일본 소비자청 식품첨가물";
/** 출처 줄(담당자 결정 문구, 이용규약: 출처 + 가공한 것과 그 주체) */
export const JP_CAA_SOURCE_LINE =
  "出典: 消費者庁ウェブサイト(https://www.caa.go.jp/policies/policy/standards_evaluation/food_additives). 제목·번호·날짜·링크를 옮기고 한국어 번역을 붙였습니다(가공: 이 사이트(규제 알림) 운영자).";
/** sameEgov: 같은 무렵 e-Gov 에 같은 법령(食品衛生法施行規則 등) 개정 줄이 있으면 참고(메일 한 번) */
export const JP_CAA_LABEL = { baseline: "기준 등록", sameEgov: "같은 개정(e-Gov)" } as const;
/** STPP 등이 일본 첨가물 이름 ポリリン酸ナトリウム 로 맞았을 때 상세 안내(담당자 결정) */
export const JP_CAA_POLYPHOSPHATE_NOTE = "일본 첨가물 이름은 ポリリン酸ナトリウム(트리폴리인산나트륨 포함 여부는 원문 확인)";
