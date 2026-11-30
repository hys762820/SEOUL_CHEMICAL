// 메일 발송 어댑터의 인터페이스.

export type EmailMessage = {
  to: string[]; // 받는 사람 목록. 비어 있으면 받는 사람 미설정
  subject: string;
  text: string; // 글자 본문
  html: string; // HTML 본문
};

export type SendResult = {
  mode: "mock" | "real"; // 모의 발송인지 실제 발송인지
  warning?: string; // 예: 실제 메일 서비스가 아직 없음
};

export interface EmailAdapter {
  readonly mode: "mock" | "real";
  send(message: EmailMessage): Promise<SendResult>;
}
