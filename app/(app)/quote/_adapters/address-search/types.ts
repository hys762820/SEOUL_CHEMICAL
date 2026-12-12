// 주소 검색 외부 서비스의 모양(2026-12-09 팀원 제안: 접수 주소 4칸을 직접 나눠 치지 않고 검색 → 클릭 한 번으로 채움).
// 결과는 직원이 고를 후보로만 보여 주고 저장하지 않는다(고른 것만 접수 칸에 들어간다).

export type AddressHit = {
  /** 건물 · 장소 이름(없으면 빈 칸). 예: "○○아파트" */
  title: string;
  /** 도로명주소 전체. 예: "경기 시흥시 정왕대로 123" */
  roadAddress: string;
  /** 지번주소 전체(참고용) */
  jibunAddress: string;
  /** 접수 칸으로 나눈 값: 도/광역시(짧은 이름) · 시/군/구 · 구(시 아래) · 나머지(도로명 + 번호) */
  sido: string;
  sigungu: string;
  district: string;
  rest: string;
  /** 우편번호(있으면) */
  zip: string;
};

export type AddressSearch = {
  /** 키가 없어 가짜 결과를 주는 샘플 구현이면 true */
  isSample?: boolean;
  search(query: string): Promise<AddressHit[]>;
};
