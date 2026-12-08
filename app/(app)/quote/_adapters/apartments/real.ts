// 실제 구현. 국토교통부 공동주택 단지 목록제공 서비스 · 기본 정보제공 서비스(공공데이터포털, 키 QUOTE_APT_KEY).
//   목록: https://apis.data.go.kr/1613000/AptListService4/getTotalAptList4 (pageNo, numOfRows)
//   기본 정보: https://apis.data.go.kr/1613000/AptBasisInfoServiceV5/getAphusBassInfoV5 (kaptCode)
// 외부로 보내는 것은 단지코드와 쪽 번호뿐이다.

import type { AptInfo, AptListItem, ApartmentSource } from "./types";

const BASE = "https://apis.data.go.kr/1613000";
const TIME_LIMIT_MS = 15_000;

type Envelope<T> = { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: T } };

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

export function createKaptApartments(serviceKey: string): ApartmentSource {
  const key = encodeURIComponent(serviceKey);

  async function get<T>(path: string): Promise<T | undefined> {
    const response = await fetch(`${BASE}/${path}&serviceKey=${key}`, { signal: AbortSignal.timeout(TIME_LIMIT_MS), cache: "no-store" });
    const body = await response.text();
    // 키 · 한도 오류는 JSON 이 아닌 글(XML)로 올 때가 있다. 오류 이름만 남긴다(키는 남기지 않는다).
    let json: Envelope<T>;
    try {
      json = JSON.parse(body) as Envelope<T>;
    } catch {
      const reason = body.match(/<errMsg>([^<]+)<\/errMsg>/)?.[1] ?? body.match(/"errMsg"\s*:\s*"([^"]+)"/)?.[1] ?? `HTTP ${response.status}`;
      throw new Error(`공동주택 API 오류: ${reason}`);
    }
    const reason = (json as { OpenAPI_ServiceResponse?: { cmmMsgHeader?: { errMsg?: string } } }).OpenAPI_ServiceResponse?.cmmMsgHeader?.errMsg;
    if (reason) throw new Error(`공동주택 API 오류: ${reason}`);
    const code = json.response?.header?.resultCode;
    if (code && code !== "00") throw new Error(`공동주택 API 오류: ${json.response?.header?.resultMsg ?? code}`);
    return json.response?.body;
  }

  return {
    isSample: false,
    async listPage(pageNo, rows) {
      const body = await get<{ items?: unknown; totalCount?: number }>(`AptListService4/getTotalAptList4?pageNo=${pageNo}&numOfRows=${rows}`);
      const raw = Array.isArray(body?.items) ? body.items : [];
      const items: AptListItem[] = raw.flatMap((r: Record<string, unknown>) => {
        const kaptCode = text(r.kaptCode);
        const name = text(r.kaptName);
        return kaptCode && name
          ? [{ kaptCode, name, sido: text(r.as1), sigungu: text(r.as2), dong: text(r.as3), bjdCode: text(r.bjdCode) }]
          : [];
      });
      return { items, total: Number(body?.totalCount) || 0 };
    },
    async info(kaptCode) {
      const body = await get<{ item?: Record<string, unknown> }>(`AptBasisInfoServiceV5/getAphusBassInfoV5?kaptCode=${encodeURIComponent(kaptCode)}`);
      const r = body?.item;
      if (!r || !text(r.kaptCode)) return null;
      const info: AptInfo = {
        kaptCode: text(r.kaptCode),
        name: text(r.kaptName),
        roadAddress: text(r.doroJuso),
        jibunAddress: text(r.kaptAddr),
        tel: text(r.kaptTel),
        fax: text(r.kaptFax),
      };
      return info;
    },
  };
}
