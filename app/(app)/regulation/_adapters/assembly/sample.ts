// 샘플 구현: REGULATION_ASSEMBLY_KEY 가 없을 때. 감시 법률 이름으로 만든 가짜 법률안 하나(의안ID S 로 시작, 제안자 "샘플").

import type { AssemblyAdapter, BillAfter, BillRow } from "./types";

export function createSampleAssemblyAdapter(): AssemblyAdapter {
  return {
    source: "sample",
    calls: () => 0,
    async listBillsByName(age, name): Promise<BillRow[]> {
      if (name !== "화학물질관리법") return [];
      return [
        {
          billId: "S-1", billNo: "S1", age, billName: `${name} 일부개정법률안`, proposer: "샘플", proposerKind: "의원", proposeDt: "2026-11-01",
          committee: "샘플", committeeDt: "2026-11-02", cmtPresentDt: "", cmtProcDt: "", cmtProcResult: "", lawSubmitDt: "", lawPresentDt: "",
          lawProcDt: "", lawProcResult: "", procDt: "", procResult: "", linkUrl: "https://likms.assembly.go.kr/",
        },
      ];
    },
    async getBillAfter(): Promise<BillAfter> {
      return { transferredOn: null, promulgatedOn: null, promLawName: "", promNo: "" };
    },
  };
}
