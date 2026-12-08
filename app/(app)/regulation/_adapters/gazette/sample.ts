// 샘플 구현: API 에 요청하지 않고 "(샘플)" 관보 두 줄을 돌려준다(키가 없거나 시험용). 번호·제목은 가짜.

import type { GazetteAdapter, GazetteItem } from "./types";

export function createGazetteSample(): GazetteAdapter {
  const items: GazetteItem[] = [
    {
      seqNo: "SAMPLE-0001",
      title: "(샘플) 무역위원회공고제0000-1호(A-1산 수산화나트륨의 국내산업피해조사 공청회 개최)",
      publishedOn: "2026-11-30",
      institution: "산업통상부",
      editKind: "공고",
      basisLaw: "",
      isCorrection: false,
      pdfUrl: "https://gwanbo.go.kr/",
    },
    {
      seqNo: "SAMPLE-0002",
      title: "(샘플) 총리령제0000호(화장품법 시행규칙 일부개정령 중 정정)",
      publishedOn: "2026-11-30",
      institution: "식품의약품안전처",
      editKind: "총리령",
      basisLaw: "",
      isCorrection: true,
      pdfUrl: "https://gwanbo.go.kr/",
    },
  ];
  return { source: "sample", calls: () => 0, list: async () => ({ items, total: items.length }) };
}
