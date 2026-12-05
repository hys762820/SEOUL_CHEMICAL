// 국회 법률안 화면 조각이 같이 쓰는 모양(2026-12-04, 30단계). 서버·브라우저 어디서나 쓸 수 있다(DB 없음).

export type BillView = {
  id: number;
  billNo: string;
  billName: string; // 의안명 원문
  lawName: string; // 걸린 감시 법률
  level: "걸림" | "확인 필요"; // 확인 필요 = 여러 법을 함께 고치는 안
  proposer: string; // 제안자 원문
  proposedOn: string | null;
  committee: string;
  stage: string; // 지금 단계(원문 결과 값 포함)
  stageOn: string | null;
  status: string; // 계류 중 / 본회의 가결 / 대안반영폐기 / 폐기 / 철회 / 부결
  transferredOn: string | null; // 정부 이송일
  promulgatedOn: string | null; // 공포일
  url: string; // 의안 상세
};

/** 계류 중: 단계 날짜 최신 순(같으면 의안번호 큰 것), 끝난 안: 단계 날짜 최신 순 */
export function splitBills(bills: BillView[]): { pending: BillView[]; done: BillView[] } {
  const byStage = (a: BillView, b: BillView) => (b.stageOn ?? "").localeCompare(a.stageOn ?? "") || b.billNo.localeCompare(a.billNo);
  return {
    pending: bills.filter((b) => b.status === "계류 중").sort(byStage),
    done: bills.filter((b) => b.status !== "계류 중").sort(byStage),
  };
}

/** 관련 법령 탭에서 처음 보여 줄 계류 중 안 수(나머지는 "계류 중 N건 모두 보기") */
export const BILL_PENDING_SHOWN = 5;
