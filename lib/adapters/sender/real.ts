import type { SendRequest, SendResult, Sender } from "./types";

// 실제 발송 자리. 아직 연동한 업체가 없어 호출되면 오류를 낸다(발송 건은 '실패'로 남음).
// REAL_SEND_ENABLED=true 일 때만 이 구현이 쓰인다. API 키가 있어도 그 값이 없으면 모의 발송이다(AGENTS.md).
export const realSender: Sender = {
  simulated: false,
  async send(req: SendRequest): Promise<SendResult> {
    // TODO: 서버 함수 경유 · 발신번호 사전 등록 필요
    //  - fax: 팩스 발송 업체 API (현재 회사가 쓰는 외부 팩스 업체 확인 필요)
    //  - sms: 문자 발송 API (발신번호 사전 등록 · 080 수신거부 번호)
    //  - talk: 카카오 알림톡 (채널 개설 · 템플릿 심사)
    //  - mail: 회사 메일 서버(SMTP) 또는 발송 API
    throw new Error(`실제 ${req.channel} 발송은 아직 연동되지 않았습니다`);
  },
};
