// E. 실제 구현: 해양수산부_위험물정보 (data.go.kr 15029605)
//   GET https://apis.data.go.kr/1192000/DgstInqire3/Info
//   serviceKey, pageNo, numOfRows(최대 50), unno(UN 번호 4자리). 응답 XML.
// 2026-12-05 실제 응답으로 확인(41단계): 정상 resultCode "00" "NORMAL_SERVICE".
//   없는 UN 은 <items/> 와 totalCount 0. 값이 없는 칸은 "-" 로 온다.

import { callDataGoKr, normalizeServiceKey, xmlItems, xmlTag } from "../data-go-kr/common";
import type { ImdgLookup, ImdgRow, MofImdgAdapter } from "./types";

const ENDPOINT = "https://apis.data.go.kr/1192000/DgstInqire3/Info";
const API_NAME = "해양수산부 위험물정보(IMDG) API";
const OK_CODES = new Set(["00", "0"]);

const clean = (v: string) => (v.trim() === "-" ? "" : v.trim());

export function createRealAdapter(serviceKey: string): MofImdgAdapter {
  const key = normalizeServiceKey(serviceKey);

  return {
    source: "real",
    async lookupByUn(unNo: string): Promise<ImdgLookup> {
      if (!/^\d{4}$/.test(unNo)) throw new Error(`UN 번호 형식이 아닙니다: "${unNo}"`);
      const res = await callDataGoKr({
        endpoint: ENDPOINT,
        keyParam: "serviceKey",
        key,
        params: { pageNo: "1", numOfRows: "50", unno: unNo },
        label: "Info",
        apiName: API_NAME,
      });
      const raw = [res];

      const code = xmlTag(res.body, "resultCode");
      if (!OK_CODES.has(code)) {
        throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"} ${xmlTag(res.body, "resultMsg")}`);
      }
      const rows: ImdgRow[] = xmlItems(res.body)
        .map((it) => ({
          unNo: clean(xmlTag(it, "unno")),
          nameKor: clean(xmlTag(it, "imdgNm")),
          nameEng: clean(xmlTag(it, "imdgEngNm")),
          classCode: clean(xmlTag(it, "imdgGradCd")),
          className: clean(xmlTag(it, "kndNm")),
          subsidiary: clean(xmlTag(it, "subImdgGradDc")),
          packingGroup: clean(xmlTag(it, "packngGrad")),
          specialProvisions: clean(xmlTag(it, "speclRule")),
          ems: clean(xmlTag(it, "emergManagtCd")),
          stowage: clean(xmlTag(it, "ldadngMth")),
          segregation: clean(xmlTag(it, "catinMatter")),
        }))
        .filter((r) => r.unNo === unNo);
      return { found: rows.length > 0, rows, raw };
    },
  };
}
