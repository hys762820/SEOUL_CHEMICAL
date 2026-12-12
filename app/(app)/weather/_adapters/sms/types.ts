// 기상 알림 문자 발송의 모양. 배차 문자(app/(app)/quote/delivery/_adapters/sms)와 같은 중계 프로그램을 쓰지만,
// 분야 폴더를 넘어 불러 쓰지 않도록 기상 폴더 안에 따로 둔다 (2026-12-11 결정).

export type SmsResult = { ok: boolean; detail: string };

export interface SmsProvider {
  name: string;
  /** 받는 번호(숫자만) 한 곳에 글 한 건. 길면 업체가 장문(LMS)으로 보낸다 */
  send(to: string, text: string, subject?: string): Promise<SmsResult>;
}
