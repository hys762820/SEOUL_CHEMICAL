// 발송 어댑터 인터페이스 (팩스 · 문자 · 알림톡 · 메일).
// 화면과 승인 로직은 이 모양만 알고, 모의 발송과 실제 발송 구현을 바꿔 끼운다.

export type SendChannel = "fax" | "sms" | "talk" | "mail";
export type SendRequest = {
  channel: SendChannel;
  /** 받는 곳의 번호·주소 (채널에 맞는 것만) */
  to: string[];
  subject: string;
  body: string;
  /** 메일 본문 HTML (메일 채널만, 없으면 body 글자로 보냄) */
  html?: string;
};
export type SendResult = { ok: number; fail: number };

export interface Sender {
  /** true면 실제로 보내지 않는 모의 발송 */
  readonly simulated: boolean;
  send(req: SendRequest): Promise<SendResult>;
}
