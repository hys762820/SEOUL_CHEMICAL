// 국회사무처 열린국회정보 Open API(국회 법률안) 어댑터의 인터페이스(2026-12-04, 30단계).

/** "법률안 심사 및 처리(의안검색)" TVBPMBILL11 한 줄. 값은 원문 그대로(빈 칸은 빈 글자). 날짜 YYYY-MM-DD */
export type BillRow = {
  billId: string; // BILL_ID
  billNo: string; // BILL_NO
  age: number; // AGE
  billName: string; // BILL_NAME
  proposer: string; // PROPOSER (예 "어기구의원 등 11인")
  proposerKind: string; // PROPOSER_KIND (의원·위원장·정부)
  proposeDt: string; // PROPOSE_DT
  committee: string; // CURR_COMMITTEE
  committeeDt: string; // COMMITTEE_DT 소관위 회부일
  cmtPresentDt: string; // CMT_PRESENT_DT
  cmtProcDt: string; // CMT_PROC_DT
  cmtProcResult: string; // CMT_PROC_RESULT_CD
  lawSubmitDt: string; // LAW_SUBMIT_DT 법사위 회부일
  lawPresentDt: string; // LAW_PRESENT_DT
  lawProcDt: string; // LAW_PROC_DT
  lawProcResult: string; // LAW_PROC_RESULT_CD
  procDt: string; // PROC_DT 의결일
  procResult: string; // PROC_RESULT_CD 본회의 심의결과
  linkUrl: string; // LINK_URL 의안정보시스템 상세
};

/** "의안정보 통합 API" ALLBILL 의 가결 뒤 칸 */
export type BillAfter = { transferredOn: string | null; promulgatedOn: string | null; promLawName: string; promNo: string };

export interface AssemblyAdapter {
  readonly source: "sample" | "real";
  /** 그 대수의 의안 중 의안명에 name 글자가 든 것 전부(1000건씩 쪽을 끝까지) */
  listBillsByName(age: number, name: string): Promise<BillRow[]>;
  /** 의안번호 하나의 정부 이송일·공포일(가결된 안만 부른다). 없으면 null 칸 */
  getBillAfter(billNo: string): Promise<BillAfter>;
  readonly calls: () => number;
}

/** 정해진 까닭으로 멈춤(키 오류·요청 제한 등, 다시 시도해도 같음). 메시지는 쉬운 말 */
export class AssemblyStopError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssemblyStopError";
  }
}
