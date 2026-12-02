// C. 소방청_국가 위험물 정보 어댑터의 인터페이스.
// 위험물안전관리법상 품명(류별이 글자 안에 들어 있음)과 UN 번호.

import type { RawResponse } from "../data-go-kr/common";

export type HazmatMaterial = {
  casNo: string;
  chemicalNo: string; // 물질번호 (chemicalno)
  nameKor: string; // 물질국문명 (materialkorname)
  nameEng: string; // 물질영문명 (materialengname)
  hazardClass: string; // 위험물안전관리법상 품명 (hazardmaterialclass), 예: "제1류 산화성고체 질산염류", "비위험물 비위험물"
  unNo: string; // UN 번호 (unno). 없으면 빈 글자
};

export type HazmatLookup = {
  found: boolean;
  material: HazmatMaterial | null;
  raw: RawResponse[]; // 응답 원본 (샘플이면 빈 배열)
};

export interface NfaHazmatAdapter {
  readonly source: "sample" | "real";
  lookupByCas(cas: string): Promise<HazmatLookup>;
}
