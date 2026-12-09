// 메일 발송 어댑터의 인터페이스.

export type EmailMessage = {
  to: string[]; // 받는 사람 목록. 비어 있으면 받는 사람 미설정
  subject: string;
  text: string; // 글자 본문
  html: string; // HTML 본문
};

export type SendResult = {
  mode: "mock" | "real"; // 모의 발송인지 실제 발송인지
  warning?: string; // 예: 메일 설정(SMTP)이 없어 모의 발송, 메일 N통 실패
  sent?: number; // 실제 발송: 보낸 통 수(모의 발송은 비움)
  failed?: number; // 실제 발송: 실패한 통 수(모의 발송은 비움)
};

export interface EmailAdapter {
  readonly mode: "mock" | "real";
  send(message: EmailMessage): Promise<SendResult>;
}
