// 통관포털 이용약관 제15·16조: 회사 사용은 관세청 사전 승낙 필요 → 쓰지 않음(2026-12-05, 40단계). 지우지 않고 어디서도 부르지 않는다.
// 샘플 구현: REGULATION_UNIPASS_HS_KEY가 없을 때 쓰는 가짜 응답. 과망간산칼륨 코드(2841610000) 하나만 있다.

import type { HsSgnResult, UnipassHsAdapter } from "./types";

const SAMPLE_CODE = "2841610000";

function result(found: boolean, label: string): HsSgnResult {
  const rows = found
    ? [{ hsSgn: SAMPLE_CODE, korePrnm: "과망간산칼륨(샘플)", englPrnm: "Potassium permanganate (sample)", txrt: "샘플", txtpSgn: "A", qtyUt: "", wghtUt: "KG" }]
    : [];
  return {
    total: rows.length,
    notice: "",
    rows,
    raw: { label, maskedUrl: "(샘플)", status: 200, body: "(샘플 응답)" },
  };
}

export function createSampleAdapter(): UnipassHsAdapter {
  return {
    source: "sample",
    async searchByCode(hsSgn: string): Promise<HsSgnResult> {
      return result(hsSgn === SAMPLE_CODE, `hsSgn ${hsSgn}`);
    },
    async searchByName(prnm: string): Promise<HsSgnResult> {
      return result(prnm.includes("과망간산칼륨"), `prnm ${prnm}`);
    },
  };
}
