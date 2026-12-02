// 이 파일은 제목 번역의 "샘플 구현" 역할을 한다.
// ANTHROPIC_API_KEY 가 없을 때 쓴다. 해외 샘플 기사 5건의 번역만 미리 적어 두었고,
// 그 밖의 제목은 번역하지 않는다(null). 실제 기사를 지어내 번역하지 않는다.

import type { TitleTranslator } from "./types";

const SAMPLE_TRANSLATIONS: Record<string, string> = {
  "[Sample] China tightens urea export curbs ahead of spring season": "[샘플] 중국, 봄철 앞두고 요소 수출 통제 강화",
  "[Sample] Caustic soda prices surge in Asia on tight supply": "[샘플] 공급 부족에 아시아 가성소다 가격 급등",
  "[Sample] Soda ash producer announces maintenance halt at main plant": "[샘플] 소다회 생산업체, 주력 공장 정비로 가동 중단",
  "[Sample] India imposes anti-dumping duty on phosphoric acid imports": "[샘플] 인도, 수입 인산에 반덤핑 관세 부과",
  "[Sample] Glycerin demand steady as buyers return after holidays": "[샘플] 연휴 뒤 구매 재개로 글리세린 수요 안정",
};

export const sampleTranslator: TitleTranslator = {
  mode: "sample",
  async translate(titles) {
    return titles.map((t) => SAMPLE_TRANSLATIONS[t] ?? null);
  },
};
