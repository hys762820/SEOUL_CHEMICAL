import type { SendRequest, SendResult, Sender } from "./types";

// 모의 발송: 아무것도 보내지 않고 성공·실패 수만 돌려준다.
// 실패 수는 받는 곳 목록으로 정해지는 가짜 값(약 0.6%)이라 같은 요청이면 같은 결과다.
export const mockSender: Sender = {
  simulated: true,
  async send(req: SendRequest): Promise<SendResult> {
    let h = 7;
    for (const t of req.to) for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const fail = req.to.length ? Math.round(req.to.length * 0.006) + (h % 3 === 0 && req.to.length > 20 ? 1 : 0) : 0;
    return { ok: req.to.length - fail, fail };
  },
};
