// 지도 서비스(카카오 로컬 · 구글 Places)에서 전화번호로 업체 · 기관을 찾는 외부 서비스의 모양.
// 2026-12-07 회사 피드백: 아파트뿐 아니라 기업(B2B) 거래처도 번호로 상호와 주소를 찾는다.
// 결과는 화면에 후보로만 보여 주고, 직원이 골라 접수를 저장할 때만 거래처로 등록한다(카카오 약관: 검색 결과를 자동으로 쌓아 두지 않는다).

import type { CandidateSource, PhoneCandidate } from "../phone-lookup/types";

export type PlacePhoneSearch = {
  source: Exclude<CandidateSource, "ai">;
  /** 키가 없어 아무것도 찾지 않는 샘플 구현이면 true */
  isSample?: boolean;
  /** digits: 숫자만 있는 전화번호. 번호가 정확히 같은 곳만 돌려준다 */
  find(digits: string): Promise<PhoneCandidate[]>;
};
