// D. 실제 구현: 한국환경공단_유독물GHS 정보 조회 서비스 (data.go.kr 15149423)
// 포털 명세(Swagger):
//   GET https://apis.data.go.kr/B552584/kecoapi/ncisghs/ghsList
//   serviceKey, pageNo, numOfRows, searchGubun(1 영문명, 2 CAS, 3 고유번호), searchNm, returnType(XML|JSON)
// 2026-12-05 실제 응답으로 확인(41단계):
//   정상 header.resultCode "200" "NORMAL SERVICE.". 분류가 없는 물질도 1줄 온다(신호어·그림문자 빈 값, hrmflnList []).
//   한 CAS 에 물질이 여럿 올 수 있다(염화수소 7647-01-0 → "염화 수소", "염산"). 여러 값은 "^" 로 이어 온다.

import { assertCas, callDataGoKr, normalizeServiceKey } from "../data-go-kr/common";
import type { GhsLookup, GhsSubstance, KecoGhsAdapter } from "./types";

const ENDPOINT = "https://apis.data.go.kr/B552584/kecoapi/ncisghs/ghsList";
const API_NAME = "유독물 GHS 정보(한국환경공단) API";
const OK_CODES = new Set(["200", "00", "0"]);

type RawItem = {
  sbstnId?: string;
  casNo?: string;
  sbstnNmKor?: string;
  sbstnNmEng?: string;
  sfsgwd?: string;
  mfctrCn?: string;
  pctgrmCd?: string;
  hrmflnList?: { hrmflnClsfArtclNm?: string; hrmDngrCd?: string; clsfGrd?: string }[];
};

const clean = (v: unknown) => {
  const s = String(v ?? "").trim();
  return s === "-" ? "" : s;
};
const split = (v: unknown) => clean(v).split("^").map((x) => x.trim()).filter(Boolean);

export function createRealAdapter(serviceKey: string): KecoGhsAdapter {
  const key = normalizeServiceKey(serviceKey);

  return {
    source: "real",
    async lookupByCas(cas: string): Promise<GhsLookup> {
      assertCas(cas);
      const res = await callDataGoKr({
        endpoint: ENDPOINT,
        keyParam: "serviceKey",
        key,
        params: { pageNo: "1", numOfRows: "20", searchGubun: "2", searchNm: cas, returnType: "JSON" },
        label: "ghsList",
        apiName: API_NAME,
      });
      const raw = [res];

      let json: { header?: { resultCode?: string; resultMsg?: string }; body?: { items?: RawItem[] | { item?: RawItem[] } } };
      try {
        json = JSON.parse(res.body);
      } catch {
        throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): JSON 이 아닌 응답`);
      }
      const code = String(json.header?.resultCode ?? "");
      if (!OK_CODES.has(code)) {
        throw new Error(`${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"} ${json.header?.resultMsg ?? ""}`);
      }
      const items = json.body?.items;
      const list: RawItem[] = Array.isArray(items) ? items : Array.isArray(items?.item) ? items.item : [];

      const substances: GhsSubstance[] = list
        .filter((it) => clean(it.casNo) === cas)
        .map((it) => ({
          substanceId: clean(it.sbstnId),
          casNo: clean(it.casNo),
          nameKor: clean(it.sbstnNmKor),
          nameEng: clean(it.sbstnNmEng),
          signalWord: clean(it.sfsgwd),
          mFactor: clean(it.mfctrCn),
          pictograms: split(it.pctgrmCd),
          hazards: (it.hrmflnList ?? [])
            .map((h) => ({ item: clean(h.hrmflnClsfArtclNm), hCode: clean(h.hrmDngrCd), grade: clean(h.clsfGrd) }))
            .filter((h) => h.item),
        }));
      return { found: substances.length > 0, substances, raw };
    },
  };
}
