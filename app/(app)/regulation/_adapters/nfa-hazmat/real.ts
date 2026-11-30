// C. 실제 구현: 소방청_국가 위험물 정보 (data.go.kr 15061055)
// 공식 명세(포털 상세기능 "국가 위험물 정보 상세 조회"):
//   GET https://apis.data.go.kr/1661000/materialInfoSvc/getMaterialInfo
//   ServiceKey(대문자 S), pageNo, numOfRows, casNo
// CAS로 바로 찾는 기능이 있어서 전체 목록(getMaterialList)은 받지 않는다.
// 응답은 XML이고 body 아래에 <item> 하나가 온다. totalCount 같은 페이지 값은 응답에 없다.
//
// 2026-11-30 실제 응답으로 확인한 결과 코드:
//   "0" NORMAR_SERVICE (정상. 응답 글자가 원래 이렇게 틀려 있다)
//   "10" INVALID_REQUEST_PARAMETER_ERROR: 등록되지 않은 CAS를 넣어도 이 코드가 온다(예: 99999-99-9).
//   CAS 형식은 부르기 전에 확인하고 바뀌는 값은 casNo뿐이라, "10"은 "검색 결과 없음"으로 본다.
//   그 밖의 코드는 오류로 낸다.

import { assertCas, callDataGoKr, normalizeServiceKey, xmlItems, xmlTag } from "../data-go-kr/common";
import type { HazmatLookup, NfaHazmatAdapter } from "./types";

const ENDPOINT = "https://apis.data.go.kr/1661000/materialInfoSvc/getMaterialInfo";
const API_NAME = "국가 위험물 정보(소방청) API";
const OK_CODES = new Set(["0", "00"]);
const NOT_FOUND_CODE = "10";

export function createRealAdapter(serviceKey: string): NfaHazmatAdapter {
  const key = normalizeServiceKey(serviceKey);

  return {
    source: "real",
    async lookupByCas(cas: string): Promise<HazmatLookup> {
      assertCas(cas);
      const res = await callDataGoKr({
        endpoint: ENDPOINT,
        keyParam: "ServiceKey",
        key,
        params: { pageNo: "1", numOfRows: "10", casNo: cas },
        label: "getMaterialInfo",
        apiName: API_NAME,
      });
      const raw = [res];

      const code = xmlTag(res.body, "resultCode");
      if (code === NOT_FOUND_CODE) return { found: false, material: null, raw };
      if (!OK_CODES.has(code)) {
        throw new Error(
          `${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"} ${xmlTag(res.body, "resultMsg")}`,
        );
      }

      const item = xmlItems(res.body).find((it) => xmlTag(it, "casno") === cas);
      if (!item) return { found: false, material: null, raw };
      return {
        found: true,
        raw,
        material: {
          casNo: xmlTag(item, "casno"),
          chemicalNo: xmlTag(item, "chemicalno"),
          nameKor: xmlTag(item, "materialkorname"),
          nameEng: xmlTag(item, "materialengname"),
          hazardClass: xmlTag(item, "hazardmaterialclass"),
          unNo: xmlTag(item, "unno"),
        },
      };
    },
  };
}
