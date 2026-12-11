import type { SmsProvider } from "./types";

/** 키가 없을 때: 보내지 않고 성공으로 돌려준다 (기록에는 모의 발송으로 남는다) */
export const sampleSms: SmsProvider = {
  name: "sample",
  async send() {
    return { ok: true, detail: "샘플 (문자 업체 키 없음)" };
  },
};
