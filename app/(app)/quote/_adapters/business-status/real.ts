// 실제 구현: 국세청 사업자등록 상태조회(공공데이터포털 '국세청_사업자등록정보 진위확인 및 상태조회 서비스').
//   POST https://api.odcloud.kr/api/nts-businessman/v1/status?serviceKey=<인증키>  body {"b_no":["1234567890"]}
//   응답 data[0]: b_stt(계속사업자/휴업자/폐업자), b_stt_cd(01/02/03), tax_type, end_dt(폐업일 YYYYMMDD)
// 무료. 외부로 보내는 것은 사업자번호뿐이다.

import type { BusinessStatus, BusinessStatusCheck } from "./types";

const ENDPOINT = "https://api.odcloud.kr/api/nts-businessman/v1/status";
const TIMEOUT_MS = 6000;

type Row = { b_no?: string; b_stt?: string; b_stt_cd?: string; tax_type?: string; end_dt?: string };

export function createNtsBusinessStatus(serviceKey: string): BusinessStatusCheck {
  return {
    isSample: false,
    async check(bno): Promise<BusinessStatus> {
      const res = await fetch(`${ENDPOINT}?serviceKey=${encodeURIComponent(serviceKey)}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ b_no: [bno] }),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`국세청 상태조회 실패 (${res.status})`);
      const row = ((await res.json()) as { data?: Row[] }).data?.[0] ?? {};
      const end = row.end_dt && /^\d{8}$/.test(row.end_dt) ? `${row.end_dt.slice(0, 4)}-${row.end_dt.slice(4, 6)}-${row.end_dt.slice(6, 8)}` : "";
      // 등록되지 않은 번호는 b_stt 가 비고 tax_type 에 안내 글이 온다
      const known = Boolean(row.b_stt);
      return {
        bno,
        status: known ? row.b_stt! : "등록되지 않은 번호",
        active: row.b_stt_cd === "01",
        taxType: known ? (row.tax_type ?? "") : "",
        closedOn: end,
      };
    },
  };
}
