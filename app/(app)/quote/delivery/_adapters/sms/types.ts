// 문자 발송 서비스의 공통 모양 (배차: 기사 링크 · 아파트 안내).
// 지금은 배차 폴더에만 둔다. 기상 등 다른 분야도 문자를 쓰게 되면 공용(lib/adapters/sender)으로 옮긴다 (병합 담당과 상의).

export type SmsResult = { ok: boolean; detail: string };

export interface SmsProvider {
  name: string;
  /** 받는 번호(숫자만) 한 곳에 글 한 건. 길면 업체가 장문(LMS)으로 보낸다 */
  send(to: string, text: string, subject?: string): Promise<SmsResult>;
}
