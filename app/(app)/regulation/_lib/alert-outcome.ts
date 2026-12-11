// 111단계(2026-12-11): 알림 메일을 보낼지와 실행 기록 note(run-check.ts 6. 알림 메일). DB·메일을 부르지 않아 바로 시험한다.
// note 는 overseas-screen.ts overseasMailSince 가 "지난 메일 실행"을 찾는 데 쓴다(MAIL_RUN_NOTE_WORDS 가 들어간 실행 = 메일 단계를 마친 실행).
// 받는 사람이 0명이면 보내지 않고 "알림 보내지 않음(받는 사람 없음)"으로 남긴다. 이 글에는 세 낱말이 없어, 다음 메일이 그 기간의 새 해외 문서를 다시 넣는다.

/** "지난 메일 실행"으로 보는 note 낱말(overseasMailSince). "알림 실제 발송"은 예전 기록과 같게 바꾸지 않는다 */
export const MAIL_RUN_NOTE_WORDS = ["알림 없음", "알림 모의 발송", "알림 실제 발송"] as const;

/** 받는 사람이 없어 보내지 않았을 때 note(지난 메일 실행으로 치지 않는다) */
export const NO_RECIPIENT_NOTE = "알림 보내지 않음(받는 사람 없음)";

/** note 가 "지난 메일 실행"인지(overseasMailSince 의 DB 거르기와 같은 규칙) */
export const isMailRunNote = (note: string | null | undefined): boolean => MAIL_RUN_NOTE_WORDS.some((w) => (note ?? "").includes(w));

export type NotifyPlan = "no-changes" | "no-recipients" | "send";

/** 보낼지: 메일 내용이 없으면 "no-changes", 받는 사람이 0명이면 "no-recipients"(모의·실제 같은 규칙), 아니면 "send" */
export function planNotify(hasMessage: boolean, recipients: number): NotifyPlan {
  if (!hasMessage) return "no-changes";
  return recipients > 0 ? "send" : "no-recipients";
}

export type SendResultLike = { mode: "mock" | "real"; sent?: number; failed?: number };

/**
 * 보낸 뒤: 보낸 것으로 칠지와 note. 실제 발송인데 한 통도 못 보냈으면 보낸 것으로 치지 않고, note 도 "알림 발송 실패(…)"(지난 메일 실행이 아님).
 * 받는 사람 0명은 planNotify 에서 걸러져 여기 오지 않는다.
 */
export function sentOutcome(send: SendResultLike, changes: number, recipients: number): { sent: boolean; note: string } {
  const allFailed = send.mode === "real" && (send.sent ?? 0) === 0 && (send.failed ?? 0) > 0;
  // 111단계: 한 통도 못 보냈으면 "지난 메일 실행"으로 치지 않게 세 낱말을 쓰지 않는다(다음 메일이 그 기간을 다시 넣는다)
  if (allFailed) return { sent: false, note: `알림 발송 실패(${changes}건, 받는 사람 ${recipients}명, 실패 ${send.failed}통)` };
  const note =
    send.mode === "mock"
      ? `알림 모의 발송 ${changes}건(받는 사람 ${recipients}명)`
      : `알림 실제 발송 ${changes}건(받는 사람 ${recipients}명${send.failed ? `, 실패 ${send.failed}통` : ""})`;
  return { sent: true, note };
}
