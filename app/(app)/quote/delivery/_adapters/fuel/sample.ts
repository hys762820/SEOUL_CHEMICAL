import type { FuelProvider } from "./types";

// 키(OPINET_API_KEY)가 없을 때 쓰는 샘플. 실제 가격이 아니다. 화면에 "샘플"로 표시한다.
export const SAMPLE_DIESEL_WON = 1600;

export const sampleFuel: FuelProvider = {
  name: "샘플 (키 없음)",
  async dieselPrice() {
    return { dieselWon: SAMPLE_DIESEL_WON, date: "", diffWon: null, source: "샘플 값 (실제 가격 아님)", live: false };
  },
};
