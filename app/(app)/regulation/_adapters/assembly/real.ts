// 실제 구현: 국회사무처 열린국회정보 Open API(2026-12-04, 30단계). 명세는 사이트 서비스 화면의 "API" 탭에서 확인.
//   법률안 심사 및 처리(의안검색)  https://open.assembly.go.kr/portal/openapi/TVBPMBILL11  KEY, Type=json, pIndex, pSize(최대 1000), AGE(필수), BILL_NAME(글자 포함)
//   의안정보 통합 API             https://open.assembly.go.kr/portal/openapi/ALLBILL      KEY, Type=json, BILL_NO(필수) → 정부 이송일·공포일
//   응답 {"<서비스>":[{"head":[{"list_total_count":N},{"RESULT":{"CODE":"INFO-000","MESSAGE":"정상 처리되었습니다."}}]},{"row":[…]}]}
//   자료가 없으면 {"RESULT":{"CODE":"INFO-200",…}}. 그 밖의 코드(키 오류·요청 제한 등)는 바로 멈춘다(AssemblyStopError).
// 이용안내: 인증키는 발급받은 본인만 쓴다(코드·로그·화면·문서에 값 금지, 주소는 KEY=*** 로 가린다). 정보는 위·변조하지 않는다(원문 값 그대로).
// 요청은 한 번에 하나씩, 1초 넘게 띄운다. robots.txt 는 /admin/ 만 막는다(2026-12-04).

import { AssemblyStopError } from "./types";
import type { AssemblyAdapter, BillAfter, BillRow } from "./types";

const BASE = "https://open.assembly.go.kr/portal/openapi/";
const GAP_MS = 1100;
const PAGE = 1000;

type Row = Record<string, unknown>;
const s = (v: unknown) => (v == null ? "" : String(v).trim());
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(s(v)) ? s(v).slice(0, 10) : "");

export function createRealAssemblyAdapter(key: string): AssemblyAdapter {
  let calls = 0;
  let last = 0;

  async function call(code: string, params: Record<string, string>): Promise<{ rows: Row[]; total: number }> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    calls++;
    const q = new URLSearchParams({ KEY: key, Type: "json", ...params });
    const masked = `${BASE}${code}?${new URLSearchParams({ KEY: "***", Type: "json", ...params })}`;
    let res: Response;
    let text: string;
    try {
      res = await fetch(`${BASE}${code}?${q}`, { headers: { "User-Agent": "regulation-monitor/1.0" }, signal: AbortSignal.timeout(90_000) });
      text = (await res.text()).split(key).join("***");
    } catch (e) {
      throw new Error(`국회 Open API 연결 실패 (${masked}): ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      last = Date.now();
    }
    if (res.status === 403 || res.status === 429 || res.status >= 500) throw new AssemblyStopError(`국회 Open API 가 요청을 받지 않음(HTTP ${res.status})`);
    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text);
    } catch {
      throw new AssemblyStopError(`국회 Open API 응답이 JSON 이 아님(HTTP ${res.status})`);
    }
    const top = json.RESULT as { CODE?: string; MESSAGE?: string } | undefined;
    if (top?.CODE === "INFO-200") return { rows: [], total: 0 }; // 자료 없음
    if (top?.CODE) throw new AssemblyStopError(`국회 Open API 결과 ${top.CODE}: ${s(top.MESSAGE)}`);
    const box = json[code] as Row[] | undefined;
    const head = (box?.[0]?.head ?? []) as Row[];
    const result = head.find((h) => h.RESULT)?.RESULT as { CODE?: string; MESSAGE?: string } | undefined;
    if (result?.CODE && result.CODE !== "INFO-000") throw new AssemblyStopError(`국회 Open API 결과 ${result.CODE}: ${s(result.MESSAGE)}`);
    const total = Number(head.find((h) => h.list_total_count != null)?.list_total_count ?? 0);
    return { rows: ((box?.[1]?.row ?? []) as Row[]), total };
  }

  return {
    source: "real",
    calls: () => calls,
    async listBillsByName(age, name) {
      const out: BillRow[] = [];
      for (let p = 1; p <= 30; p++) {
        const { rows, total } = await call("TVBPMBILL11", { pIndex: String(p), pSize: String(PAGE), AGE: String(age), BILL_NAME: name });
        for (const r of rows) {
          out.push({
            billId: s(r.BILL_ID),
            billNo: s(r.BILL_NO),
            age: Number(r.AGE) || age,
            billName: s(r.BILL_NAME),
            proposer: s(r.PROPOSER),
            proposerKind: s(r.PROPOSER_KIND),
            proposeDt: day(r.PROPOSE_DT),
            committee: s(r.CURR_COMMITTEE),
            committeeDt: day(r.COMMITTEE_DT),
            cmtPresentDt: day(r.CMT_PRESENT_DT),
            cmtProcDt: day(r.CMT_PROC_DT),
            cmtProcResult: s(r.CMT_PROC_RESULT_CD),
            lawSubmitDt: day(r.LAW_SUBMIT_DT),
            lawPresentDt: day(r.LAW_PRESENT_DT),
            lawProcDt: day(r.LAW_PROC_DT),
            lawProcResult: s(r.LAW_PROC_RESULT_CD),
            procDt: day(r.PROC_DT),
            procResult: s(r.PROC_RESULT_CD),
            linkUrl: s(r.LINK_URL),
          });
        }
        if (rows.length === 0 || out.length >= total) break;
      }
      return out;
    },
    async getBillAfter(billNo): Promise<BillAfter> {
      const { rows } = await call("ALLBILL", { BILL_NO: billNo });
      const r = rows[0] ?? {};
      return { transferredOn: day(r.GVRN_TRSF_DT) || null, promulgatedOn: day(r.PROM_DT) || null, promLawName: s(r.PROM_LAW_NM), promNo: s(r.PROM_NO) };
    },
  };
}
