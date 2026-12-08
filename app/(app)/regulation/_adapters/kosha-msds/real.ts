// B. 실제 구현: 안전보건공단_물질안전보건자료(MSDS) (data.go.kr 15157612)
// 공식 명세(포털 Swagger), 서비스 주소 https://apis.data.go.kr/B552468/msdschem1
//   목록  GET /getChemList001    serviceKey, searchWrd, searchCnd(0 국문명, 1 CAS No, 2 UN No, 3 KE No, 4 EN No), numOfRows, pageNo
//   상세  GET /getChemDetail021  serviceKey, chemId   (2. 유해성·위험성)
//         GET /getChemDetail151  serviceKey, chemId   (15. 법적 규제현황)
// 응답은 XML. 목록 body에 totalCount, pageNo, numOfRows가 있다. 상세에는 페이지 값이 없다.
// 정상 결과 코드는 "00"이다(2026-11-30 실제 응답으로 확인).

import {
  assertCas,
  callDataGoKr,
  normalizeServiceKey,
  sleep,
  xmlItems,
  xmlTag,
} from "../data-go-kr/common";
import type { RawResponse } from "../data-go-kr/common";
import type { KoshaMsdsAdapter, MsdsChemical, MsdsItem, MsdsLookup, MsdsNameHit } from "./types";

const BASE = "https://apis.data.go.kr/B552468/msdschem1";
const API_NAME = "물질안전보건자료(안전보건공단) API";
const OK_CODES = new Set(["00", "0", "200"]);
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

export function createRealAdapter(serviceKey: string, delayMs = 300): KoshaMsdsAdapter {
  const key = normalizeServiceKey(serviceKey);

  async function call(path: string, params: Record<string, string>, label: string, raw: RawResponse[]) {
    if (raw.length > 0) await sleep(delayMs);
    const res = await callDataGoKr({
      endpoint: `${BASE}/${path}`,
      keyParam: "serviceKey",
      key,
      params,
      label,
      apiName: API_NAME,
    });
    raw.push(res);
    const code = xmlTag(res.body, "resultCode");
    if (!OK_CODES.has(code)) {
      throw new Error(
        `${API_NAME} 오류 (${res.maskedUrl}): 결과 코드 ${code || "없음"} ${xmlTag(res.body, "resultMsg")}`,
      );
    }
    return res.body;
  }

  return {
    source: "real",
    async searchByKoreanName(name: string): Promise<MsdsNameHit[]> {
      const raw: RawResponse[] = [];
      const out: MsdsNameHit[] = [];
      for (let page = 1; page <= 3; page++) {
        const xml = await call(
          "getChemList001",
          { searchWrd: name, searchCnd: "0", numOfRows: String(PAGE_SIZE), pageNo: String(page) },
          `getChemList001 국문명 p${page}`,
          raw,
        );
        const items = xmlItems(xml);
        for (const it of items) {
          const cas = xmlTag(it, "casNo");
          if (cas) out.push({ nameKo: xmlTag(it, "chemNameKor"), cas });
        }
        const total = Number(xmlTag(xml, "totalCount") || 0);
        if (items.length === 0 || page * Number(PAGE_SIZE) >= total) break;
      }
      return out;
    },
    async lookupByCas(cas: string): Promise<MsdsLookup> {
      assertCas(cas);
      const raw: RawResponse[] = [];

      // 1) 목록에서 CAS로 물질 ID 찾기. 여러 페이지면 totalCount만큼 받는다.
      const listItems: string[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const xml = await call(
          "getChemList001",
          { searchWrd: cas, searchCnd: "1", numOfRows: String(PAGE_SIZE), pageNo: String(page) },
          `getChemList001 p${page}`,
          raw,
        );
        const items = xmlItems(xml);
        listItems.push(...items);
        const total = Number(xmlTag(xml, "totalCount") || 0);
        if (items.length === 0 || listItems.length >= total) break;
      }

      const matches = listItems.filter((it) => xmlTag(it, "casNo") === cas);

      // 2) 찾은 물질마다 15번(법적 규제현황)과 2번(유해성·위험성) 상세를 부른다.
      const chemicals: MsdsChemical[] = [];
      for (const it of matches) {
        const chemId = xmlTag(it, "chemId");
        const reg = await call("getChemDetail151", { chemId }, `getChemDetail151 ${chemId}`, raw);
        const haz = await call("getChemDetail021", { chemId }, `getChemDetail021 ${chemId}`, raw);
        chemicals.push({
          chemId,
          casNo: xmlTag(it, "casNo"),
          nameKor: xmlTag(it, "chemNameKor"),
          unNo: xmlTag(it, "unNo"),
          keNo: xmlTag(it, "keNo"),
          enNo: xmlTag(it, "enNo"),
          lastDate: xmlTag(it, "lastDate"),
          regulations: xmlItems(reg).map(toMsdsItem),
          hazards: xmlItems(haz).map(toMsdsItem),
        });
      }

      return { found: chemicals.length > 0, chemicals, raw };
    },
  };
}

function toMsdsItem(xml: string): MsdsItem {
  return {
    code: xmlTag(xml, "msdsItemCode"),
    upCode: xmlTag(xml, "upMsdsItemCode"),
    level: Number(xmlTag(xml, "lev") || 0),
    name: xmlTag(xml, "msdsItemNameKor"),
    detail: xmlTag(xml, "itemDetail"),
  };
}
