// F. 식품첨가물공전 샘플 구현(키가 없을 때). 가짜 값이 아니라 "샘플" 표시가 붙은 두 줄만 돌려준다.
import type { FoodAdditiveAdapter, FoodSpecRow } from "./types";

const ROWS: FoodSpecRow[] = [
  { productName: "글리세린", productCode: "SAMPLE1", testItem: "(샘플) 납", subItem: "", spec: "(샘플) 2.0 mg/kg 이하", max: "2.0", min: "", unit: "mg/kg", validFrom: "20200101", validTo: "99991231", updatedAt: "" },
  { productName: "염화칼슘", productCode: "SAMPLE2", testItem: "(샘플) 함량", subItem: "", spec: "(샘플) 93.0% 이상", max: "", min: "93.0", unit: "%", validFrom: "20200101", validTo: "99991231", updatedAt: "" },
];

export function createSampleAdapter(): FoodAdditiveAdapter {
  return {
    source: "sample",
    async fetchAll() {
      return { rows: ROWS, total: ROWS.length, calls: 0 };
    },
    async fetchUpdatedSince() {
      return { rows: [], total: 0, calls: 0 };
    },
  };
}
