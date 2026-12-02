import { realSender } from "./real";
import { mockSender } from "./sample";
import type { Sender } from "./types";

export type { SendChannel, SendRequest, SendResult, Sender } from "./types";

/** REAL_SEND_ENABLED 가 정확히 'true' 일 때만 실제 발송. 그 밖에는 모의 발송 */
export const realSendEnabled = () => process.env.REAL_SEND_ENABLED === "true";

export function getSender(): Sender {
  return realSendEnabled() ? realSender : mockSender;
}
