import { sendMails } from "./mail";
import type { SendRequest, SendResult, Sender } from "./types";

// 실제 발송 자리. 메일은 SMTP로 보낸다(mail.ts · 2026-12-06). 팩스·문자·알림톡은 아직 연동한 업체가 없어 호출되면 오류를 낸다(발송 건은 '실패'로 남음).
// REAL_SEND_ENABLED=true 일 때만 이 구현이 쓰인다. API 키가 있어도 그 값이 없으면 모의 발송이다(AGENTS.md).
export const realSender: Sender = {
  simulated: false,
  async send(req: SendRequest): Promise<SendResult> {
    if (req.channel === "mail") {
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = req.html || `<div style="font-family:sans-serif;white-space:pre-line">${esc(req.body)}</div>`;
      const { ok, fail } = await sendMails(req.to, req.subject, html, req.body);
      return { ok, fail };
    }
    // TODO: 서버 함수 경유 · 발신번호 사전 등록 필요
    //  - fax: 팩스 발송 업체 API (현재 회사가 쓰는 외부 팩스 업체 확인 필요)
    //  - sms: 문자 발송 API (발신번호 사전 등록 · 080 수신거부 번호)
    //  - talk: 카카오 알림톡 (채널 개설 · 템플릿 심사)
    throw new Error(`실제 ${req.channel} 발송은 아직 연동되지 않았습니다`);
  },
};
