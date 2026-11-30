// 샘플 구현. 외부로 아무것도 보내지 않고 접수 조건으로 기본 문구를 만든다.

import type { QuoteWriter } from "./types";

export const sampleQuoteWriter: QuoteWriter = {
  isSample: true,
  async write({ items, unloadMethod, floor, hasDeliveryFee, hasTruckFee }) {
    const names = [...new Set(items.map((item) => item.product))].join(", ");
    const remarks = [
      unloadMethod && `- 하차 방식: ${unloadMethod}`,
      floor && `- 하차 위치: ${floor}`,
      hasDeliveryFee && "- 배송료가 포함되어 있습니다.",
      hasTruckFee && "- 지하독차 비용이 포함되어 있습니다.",
      "- 납품 일정은 발주 확정 후 협의합니다.",
    ];
    return {
      intro: `문의하신 ${names}에 대해 아래와 같이 견적합니다.`,
      remarks: remarks.filter(Boolean).join("\n"),
    };
  },
};
