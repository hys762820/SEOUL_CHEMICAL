// 접수의 진행 상태: 접수 작성 → 견적 발송 → 발주 확정.
// 여기서는 직원이 확인한 결과만 기록한다. 팩스·이메일은 보내지 않는다.

export type ProgressChange = "sent" | "unsent" | "ordered" | "unordered";

type Column = "is_quoted" | "is_ordered";

/** 바꿀 값과, 바꾸기 전에 만족해야 하는 조건. 발송한 뒤에만 발주를 확정하고, 발주를 취소한 뒤에만 발송을 취소한다. */
export const PROGRESS_CHANGES: Record<
  ProgressChange,
  { column: Column; value: boolean; require?: { column: Column; value: boolean }; confirm: string }
> = {
  sent: { column: "is_quoted", value: true, confirm: "견적서를 거래처에 발송했나요? '발송 완료'로 기록합니다." },
  unsent: {
    column: "is_quoted",
    value: false,
    require: { column: "is_ordered", value: false },
    confirm: "'발송 완료' 기록을 취소할까요?",
  },
  ordered: {
    column: "is_ordered",
    value: true,
    require: { column: "is_quoted", value: true },
    confirm: "거래처의 발주를 확인했나요? '발주 확정'으로 기록합니다.",
  },
  unordered: { column: "is_ordered", value: false, confirm: "'발주 확정' 기록을 취소할까요?" },
};

export function isProgressChange(value: unknown): value is ProgressChange {
  return typeof value === "string" && Object.hasOwn(PROGRESS_CHANGES, value);
}
