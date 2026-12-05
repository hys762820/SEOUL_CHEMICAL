// 공공데이터포털 데이터셋 메타데이터(수정일) 조회 어댑터의 인터페이스. 키가 필요 없다.

export type DatasetInfo = {
  id: string; // 데이터 번호 (예: 15049722)
  name: string; // 데이터 이름 (예: 관세청_HS부호)
  modified: string; // 수정일 YYYY-MM-DD
};

export interface CatalogAdapter {
  readonly source: "sample" | "real";
  getDataset(id: string): Promise<DatasetInfo>;
}

/** 관세청_HS부호 파일데이터 번호 (https://www.data.go.kr/data/15049722/fileData.do) */
export const HS_CODE_DATASET_ID = "15049722";

/** 관세청_표준품명 파일데이터 번호 (https://www.data.go.kr/data/15049721/fileData.do, 2026-12-05 40단계) */
export const STD_NAME_DATASET_ID = "15049721";
