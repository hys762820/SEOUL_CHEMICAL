// 국회 법률안(열린국회정보 Open API) 어댑터 고르기. REGULATION_ASSEMBLY_KEY 가 있으면 실제 API, 없으면 샘플(실패로 세지 않음).

import { createRealAssemblyAdapter } from "./real";
import { createSampleAssemblyAdapter } from "./sample";
import type { AssemblyAdapter } from "./types";

export type { AssemblyAdapter, BillAfter, BillRow } from "./types";
export { AssemblyStopError } from "./types";

export function getAssemblyAdapter(): AssemblyAdapter {
  const key = process.env.REGULATION_ASSEMBLY_KEY?.trim();
  return key ? createRealAssemblyAdapter(key) : createSampleAssemblyAdapter();
}

/** 의안정보시스템 상세 주소(응답 LINK_URL 과 같은 모양, 2026-12-04 확인) */
export function billPageUrl(billId: string): string {
  return `https://likms.assembly.go.kr/bill/billDetail.do?billId=${encodeURIComponent(billId)}`;
}
