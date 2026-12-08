// 실제 구현: 공공데이터포털 데이터셋 메타데이터(schema.org Dataset JSON). 키 없이 읽힌다.
//   GET https://www.data.go.kr/catalog/<데이터 번호>/fileData.json
//   응답(2026-11-30 확인): {"@type":"Dataset","name":"관세청_HS부호","alternateName":"관세청_HS부호_20260101",
//                          "dateCreated":"2026-01-02","datePublished":"2026-01-02","dateModified":"2026-09-29", ...}
//   content-type은 text/html로 오지만 본문은 JSON이다.
// (https://www.data.go.kr/dcat/metadata/<번호> 는 503이라 쓰지 않는다.)

import type { CatalogAdapter, DatasetInfo } from "./types";

const TIMEOUT_MS = 20_000;

export function createRealCatalogAdapter(): CatalogAdapter {
  return {
    source: "real",
    async getDataset(id: string): Promise<DatasetInfo> {
      if (!/^\d+$/.test(id)) throw new Error(`데이터 번호 형식이 아닙니다: ${id}`);
      const url = `https://www.data.go.kr/catalog/${id}/fileData.json`;
      let res: Response;
      let text: string;
      try {
        res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        text = await res.text();
      } catch (e) {
        throw new Error(`공공데이터포털 메타데이터 연결 실패 (${url}): ${e instanceof Error ? e.message : e}`);
      }
      if (!res.ok) throw new Error(`공공데이터포털 메타데이터 HTTP ${res.status} (${url})`);
      let json: { name?: unknown; dateModified?: unknown };
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`공공데이터포털 메타데이터가 JSON이 아닙니다 (${url})`);
      }
      const modified = String(json.dateModified ?? "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(modified)) {
        throw new Error(`공공데이터포털 메타데이터에 수정일(dateModified)이 없습니다 (${url})`);
      }
      return { id, name: String(json.name ?? ""), modified };
    },
  };
}
