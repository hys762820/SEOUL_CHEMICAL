// A. 실제 구현: 한국환경공단_화학물질 정보 조회 (data.go.kr 15149420)
// 공식 명세(포털 Swagger): GET https://apis.data.go.kr/B552584/kecoapi/ncissbstn/chemSbstnList
//   serviceKey, pageNo, numOfRows, searchGubun(1 영문명, 2 CAS번호, 3 고유번호), searchNm, returnType(XML, JSON)
// 응답: header{resultCode,resultMsg}, body{items[], numOfRows, pageNo, totalCount}
// 정상 결과 코드는 "200"이다(2026-11-30 실제 응답으로 확인).

import { assertCas, callDataGoKr, normalizeServiceKey, sleep } from "../data-go-kr/common";
import type { RawResponse } from "../data-go-kr/common";
import type { KecoChemicalsAdapter, KecoClassification, KecoLookup, KecoNameHit, KecoSubstance } from "./types";

const ENDPOINT = "https://apis.data.go.kr/B552584/kecoapi/ncissbstn/chemSbstnList";
const API_NAME = "화학물질 정보(한국환경공단) API";
const OK_CODES = new Set(["200", "00", "0"]);
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

type ApiItem = {
  sbstnId?: string;
  casNo?: string;
  korexst?: string;
  sbstnNmKor?: string;
  sbstnNmEng?: string;
  sbstnNm2Kor?: string; // 다른 한글 이름(예: 구연산)
  typeList?: {
    sbstnClsfTypeNm?: string;
    unqNo?: string;
    contInfo?: string;
    excpInfo?: string;
    ancmntYmd?: string;
    ancmntInfo?: string;
  }[];
};

type ApiResponse = {
  header?: { resultCode?: string; resultMsg?: string };
  body?: { items?: ApiItem[]; totalCount?: number | string };
};

export function createRealAdapter(serviceKey: string, delayMs = 300): KecoChemicalsAdapter {
  const key = normalizeServiceKey(serviceKey);

  return {
    source: "real",
    async lookupByCas(cas: string): Promise<KecoLookup> {
      assertCas(cas);
      const raw: RawResponse[] = [];
      const all: ApiItem[] = [];

      // 결과가 여러 페이지면 totalCount만큼 받을 때까지 다음 페이지를 부른다.
      for (let page = 1; page <= MAX_PAGES; page++) {
        if (page > 1) await sleep(delayMs);
        const res = await callDataGoKr({
          endpoint: ENDPOINT,
          keyParam: "serviceKey",
          key,
          params: {
            pageNo: String(page),
            numOfRows: String(PAGE_SIZE),
            searchGubun: "2",
            searchNm: cas,
            returnType: "JSON",
          },
          label: `chemSbstnList p${page}`,
          apiName: API_NAME,
        });
        raw.push(res);

        let json: ApiResponse;
        try {
          json = JSON.parse(res.body) as ApiResponse;
        } catch {
          throw new Error(`${API_NAME} 응답이 JSON이 아닙니다 (${res.maskedUrl}): ${res.body.slice(0, 200)}`);
        }
        const code = String(json.header?.resultCode ?? "");
        if (!OK_CODES.has(code)) {
          throw new Error(
            `${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"} ${json.header?.resultMsg ?? ""}`,
          );
        }
        const items = json.body?.items ?? [];
        all.push(...items);
        const total = Number(json.body?.totalCount ?? 0);
        if (items.length === 0 || all.length >= total) break;
      }

      // CAS가 정확히 같은 것만 남긴다.
      const substances = all.filter((it) => (it.casNo ?? "").trim() === cas).map(toSubstance);
      return { found: substances.length > 0, substances, raw };
    },
    async searchByEnglishName(name: string): Promise<KecoNameHit[]> {
      const res = await callDataGoKr({
        endpoint: ENDPOINT,
        keyParam: "serviceKey",
        key,
        params: { pageNo: "1", numOfRows: String(PAGE_SIZE), searchGubun: "1", searchNm: name, returnType: "JSON" },
        label: `chemSbstnList 영문명`,
        apiName: API_NAME,
      });
      let json: ApiResponse;
      try {
        json = JSON.parse(res.body) as ApiResponse;
      } catch {
        throw new Error(`${API_NAME} 응답이 JSON이 아닙니다 (${res.maskedUrl})`);
      }
      const code = String(json.header?.resultCode ?? "");
      if (!OK_CODES.has(code)) throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"}`);
      return (json.body?.items ?? [])
        .filter((it) => (it.casNo ?? "").trim())
        .map((it) => ({
          nameKo: (it.sbstnNmKor ?? "").trim(),
          nameKo2: (it.sbstnNm2Kor ?? "").trim(),
          nameEn: (it.sbstnNmEng ?? "").trim(),
          cas: (it.casNo ?? "").trim(),
        }));
    },
  };
}

function toSubstance(it: ApiItem): KecoSubstance {
  return {
    substanceId: s(it.sbstnId),
    casNo: s(it.casNo),
    keNo: s(it.korexst),
    nameKor: s(it.sbstnNmKor),
    nameEng: s(it.sbstnNmEng),
    classifications: (it.typeList ?? []).map(
      (t): KecoClassification => ({
        typeName: s(t.sbstnClsfTypeNm),
        uniqueNo: s(t.unqNo),
        content: s(t.contInfo),
        exception: s(t.excpInfo),
        noticeDate: s(t.ancmntYmd),
        noticeInfo: s(t.ancmntInfo),
      }),
    ),
  };
}

function s(v: unknown): string {
  return v == null ? "" : String(v).trim();
}
