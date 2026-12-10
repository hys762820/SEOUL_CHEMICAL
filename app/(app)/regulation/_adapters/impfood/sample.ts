// 샘플 구현: 수입식품정보마루(시험용, 바깥 요청 없음). 가짜 번호·가짜 회사 이름.

import type { ImpfoodAdapter, ImpfoodPost } from "./types";

const SAMPLE: ImpfoodPost[] = [
  { board: "order", id: "900001", title: "(샘플) A국산 시험품목 검사강화", postedOn: "2026-12-01", url: "https://impfood.mfds.go.kr/CFCII02F02/getCntntsDetail?cntntsSn=900001", country: "A국", company: null, itemName: null, violation: null },
  { board: "fail", id: "209900000001", title: "(샘플) 시험 제품", postedOn: "2026-12-02", url: "https://impfood.mfds.go.kr/CFCEE01F01#209900000001", country: "A국", company: "SAMPLE CO.,LTD", itemName: "시험 품목", violation: "함량 부적합(샘플)" },
];

export function createSampleImpfoodAdapter(): ImpfoodAdapter {
  let calls = 0;
  return {
    source: "sample",
    list: async (board, q) => {
      calls++;
      const posts = q.page === 1 ? SAMPLE.filter((p) => p.board === board) : [];
      return { total: posts.length, posts };
    },
    detail: async () => {
      calls++;
      return { targets: ["시험 품목"], company: "SAMPLE CO.,LTD", country: "A국" };
    },
    calls: () => calls,
  };
}
