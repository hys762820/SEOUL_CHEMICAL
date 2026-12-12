// F. 식품첨가물공전 실제 구현: 식품안전나라 OpenAPI I0950(JSON, 1,000건씩).
//   주소 http://openapi.foodsafetykorea.go.kr/api/{키}/I0950/json/{시작}/{끝}[/LAST_UPDT_DTM=YYYYMMDD]
//   한 번에 하나, 1초 간격, User-Agent regulation-monitor/1.0. 결과 코드 INFO-000 정상, INFO-200 자료 없음(빈 목록), 그 밖은 오류.
//   403·429·503·인증 오류(ERROR-290 등)면 바로 멈춘다(이 출처만 실패로 남는다). 키는 오류 글자에 *** 로 가린다.
import type { FoodAdditiveAdapter, FoodSpecFetch, FoodSpecRow } from "./types";

const BASE = "http://openapi.foodsafetykorea.go.kr/api";
const PAGE = 1000;
const GAP_MS = 1000;
const UA = "regulation-monitor/1.0";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Raw = Record<string, string | undefined>;
const s = (v: string | undefined) => (v ?? "").trim();
const toRow = (r: Raw): FoodSpecRow => ({
  productName: s(r.PC_KOR_NM),
  productCode: s(r.PRDLST_CD),
  testItem: s(r.T_KOR_NM),
  subItem: s(r.FNPRT_ITM_NM),
  spec: s(r.SPEC_VAL_SUMUP) || s(r.SPEC_VAL),
  max: s(r.MXMM_VAL),
  min: s(r.MIMM_VAL),
  unit: s(r.UNIT_NM),
  validFrom: s(r.VALD_BEGN_DT),
  validTo: s(r.VALD_END_DT),
  updatedAt: s(r.LAST_UPDT_DTM),
});

export function createRealAdapter(key: string): FoodAdditiveAdapter {
  let calls = 0;
  let last = 0;
  const mask = (t: string) => t.split(key).join("***");

  async function page(start: number, end: number, extra: string): Promise<{ rows: FoodSpecRow[]; total: number }> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    calls += 1;
    const url = `${BASE}/${encodeURIComponent(key)}/I0950/json/${start}/${end}${extra}`;
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
    } catch (e) {
      throw new Error(mask(`식품안전나라 연결 실패: ${e instanceof Error ? e.message : String(e)}`));
    }
    if ([403, 429, 503].includes(res.status)) throw new Error(`식품안전나라가 요청을 막음(HTTP ${res.status}). 오늘은 멈춥니다.`);
    if (!res.ok) throw new Error(`식품안전나라 오류(HTTP ${res.status})`);
    const text = await res.text();
    let j: { I0950?: { total_count?: string; row?: Raw[]; RESULT?: { CODE?: string; MSG?: string } }; RESULT?: { CODE?: string; MSG?: string } };
    try {
      j = JSON.parse(text);
    } catch {
      throw new Error(mask(`식품안전나라 응답이 JSON 이 아님: ${text.slice(0, 120)}`));
    }
    const result = j.I0950?.RESULT ?? j.RESULT;
    const code = result?.CODE ?? "";
    if (code === "INFO-200") return { rows: [], total: 0 }; // 해당하는 데이터 없음
    if (code !== "INFO-000") throw new Error(mask(`식품안전나라 오류(${code} ${result?.MSG ?? ""})`.trim()));
    return { rows: (j.I0950?.row ?? []).map(toRow), total: Number(j.I0950?.total_count ?? 0) };
  }

  async function all(extra: string): Promise<FoodSpecFetch> {
    const before = calls;
    const out: FoodSpecRow[] = [];
    let total = Infinity;
    for (let start = 1; start <= total; start += PAGE) {
      const r = await page(start, start + PAGE - 1, extra);
      total = r.total;
      out.push(...r.rows);
      if (r.rows.length === 0) break;
    }
    return { rows: out, total: Number.isFinite(total) ? total : out.length, calls: calls - before };
  }

  return {
    source: "real",
    fetchAll: () => all(""),
    fetchUpdatedSince: (d) => all(`/LAST_UPDT_DTM=${d}`),
  };
}
