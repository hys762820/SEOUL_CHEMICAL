// 접수의 진행 상태: 접수 작성 → 견적서 발송 → 발주 확정.
// '견적서 발송'은 견적서를 거래처에 보냈다는 뜻이다(물건 배송이 아니다).
// 여기서는 직원이 확인한 결과만 기록한다. 팩스·이메일은 보내지 않는다.

/** unquoted: 견적만 푼다(이력관리 일괄 '견적 해제'). 발주 확정은 그대로 둔다. */
export type ProgressChange = "sent" | "unsent" | "unquoted" | "ordered" | "unordered";

export type ProgressValues = { is_quoted?: boolean; is_ordered?: boolean };

/**
 * 바꿀 값. 발주는 견적서를 보낸 뒤에만 들어오므로, 발주를 확정하면 견적서 발송도 함께 체크하고
 * 견적서 발송을 취소하면 발주 확정도 함께 푼다.
 */
export const PROGRESS_CHANGES: Record<ProgressChange, { set: ProgressValues; confirm: string }> = {
  sent: { set: { is_quoted: true }, confirm: "견적서를 거래처에 보냈나요? '견적서 발송'으로 기록합니다." },
  unsent: {
    set: { is_quoted: false, is_ordered: false },
    confirm: "'견적서 발송' 기록을 취소할까요? 발주 확정이 체크돼 있으면 함께 풀립니다.",
  },
  unquoted: { set: { is_quoted: false }, confirm: "'견적서 발송' 기록만 취소할까요? 발주 확정은 그대로 둡니다." },
  ordered: {
    set: { is_quoted: true, is_ordered: true },
    confirm: "거래처가 발주했나요? '발주 확정'으로 기록합니다. 견적서 발송도 함께 체크됩니다.",
  },
  unordered: { set: { is_ordered: false }, confirm: "발주 확정을 취소하시겠습니까? 입력한 발주일과 발주서 파일은 그대로 남습니다." },
};

export function isProgressChange(value: unknown): value is ProgressChange {
  return typeof value === "string" && Object.hasOwn(PROGRESS_CHANGES, value);
}

/** 화면에서 쓰는 이름. 표처럼 좁은 칸에서는 short 를 쓴다. */
export const PROGRESS_LABEL = {
  quoted: { name: "견적서 발송", short: "견적", help: "견적서를 거래처에 보냈으면 체크합니다(물건 배송이 아닙니다)." },
  ordered: { name: "발주 확정", short: "발주", help: "거래처가 발주(주문 확정)했으면 체크합니다. 견적서 발송도 함께 체크됩니다." },
} as const;
