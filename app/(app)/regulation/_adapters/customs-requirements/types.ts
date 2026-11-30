// 세관장확인대상 물품(수입요건) 조회 어댑터의 인터페이스.

/** 수입요건 한 줄: 이 품목을 수입할 때 확인받아야 하는 법령과 기관. */
export type CustomsRequirement = {
  hsCode: string; // HSK 10자리
  lawCode: string; // 세관장확인 법령 코드
  lawName: string; // 법령 이름
  agencyCode: string; // 요건승인기관 코드
  agencyName: string; // 요건승인기관 이름
  documentName: string; // 요건확인 서류 이름
  startDate: string; // 적용 시작일 (API가 준 그대로, 예: 20200101)
};

export type CustomsRequirementsSource = "sample" | "real";

export interface CustomsRequirementsAdapter {
  /** 샘플 구현인지 실제 API인지. */
  readonly source: CustomsRequirementsSource;
  /** HSK 10자리를 받아 수입요건 목록을 돌려준다. 요건이 없으면 빈 배열. */
  getRequirements(hsCode: string): Promise<CustomsRequirement[]>;
}

/** HSK 10자리 숫자인지 확인한다. 아니면 오류를 낸다. */
export function assertHsCode(hsCode: string): void {
  if (!/^\d{10}$/.test(hsCode)) {
    throw new Error(`HSK는 숫자 10자리여야 합니다: "${hsCode}"`);
  }
}
