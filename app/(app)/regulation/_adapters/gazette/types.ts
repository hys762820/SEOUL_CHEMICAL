// 전자관보 "관보 목록 정보" 어댑터의 인터페이스(2026-12-05, 37단계).
// 공공데이터포털 15109157(행정안전부), 키 REGULATION_DATA_GO_KR_KEY. 관보는 저작권법 제7조(보호받지 못하는 저작물)라 허락 없이 자유 이용.

/** 관보 한 줄(원문 그대로). 날짜 YYYY-MM-DD. PDF 는 받지 않고 화면 주소만 */
export type GazetteItem = {
  seqNo: string; // 관보번호(cntntSeqNo)
  title: string; // 제목(cntntSj)
  publishedOn: string; // 발행일(hopePblictDt "2026.12.04" → 2026-12-04)
  institution: string; // 발행기관(pblcnInstNm)
  editKind: string; // 편집구분(cmplatSeNm: 공고·고시·대통령령·부령 등)
  basisLaw: string; // 근거법령(basisLawNm)
  isCorrection: boolean; // 정정 여부(crtnYn "예")
  pdfUrl: string; // 관보 PDF 화면 주소(https://gwanbo.go.kr + pdfFilePath)
};

/** from·to: 발행일 YYYY-MM-DD(둘 다 필요). search: 제목 글자 포함 검색 */
export type GazetteQuery = { from: string; to: string; search?: string };

export interface GazetteAdapter {
  readonly source: "sample" | "real";
  /** 조건에 맞는 관보 전부(1000건씩 쪽을 넘긴다, maxPages 까지) */
  list(q: GazetteQuery, maxPages?: number): Promise<{ items: GazetteItem[]; total: number }>;
  readonly calls: () => number;
}
