// E. 해양수산부_위험물정보(공공데이터포털 15029605) 어댑터의 인터페이스.
// UN 번호로 해상 운송(IMDG Code) 등급·포장등급·비상조치(EmS)·적재방법 등을 받는다.
// 한 UN 번호에 포장등급별로 여러 줄이 올 수 있다(예: 과탄산 소듐 UN 3378 → II, III 두 줄).

import type { RawResponse } from "../data-go-kr/common";

export type ImdgRow = {
  unNo: string; // unno
  nameKor: string; // imdgNm. 화면에는 쓰지 않는다(우리 품목 이름을 쓴다)
  nameEng: string; // imdgEngNm
  classCode: string; // 등급 (imdgGradCd), 예: "8", "5.1"
  className: string; // 종류 (kndNm), 예: "8 - 부식성 물질(Corrosive substances)"
  subsidiary: string; // 부위험성 (subImdgGradDc). "P" 는 해양오염물질. 없으면 ""
  packingGroup: string; // 포장등급 (packngGrad), 예: "II"
  specialProvisions: string; // 특별규정 (speclRule). 없으면 ""
  ems: string; // 비상조치 (emergManagtCd), 예: "F-A, S-B"
  stowage: string; // 적재방법 (ldadngMth), 예: "적재방법 A."
  segregation: string; // 격리 (catinMatter)
};

export type ImdgLookup = {
  found: boolean;
  rows: ImdgRow[];
  raw: RawResponse[]; // 응답 원본 (샘플이면 빈 배열)
};

export interface MofImdgAdapter {
  readonly source: "sample" | "real";
  lookupByUn(unNo: string): Promise<ImdgLookup>;
}
