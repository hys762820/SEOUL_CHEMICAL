// 샘플(모의) 구현: 실제로 보내지 않고 받는 사람·제목·본문을 로그에 보여준다.

import type { EmailAdapter, EmailMessage, SendResult } from "./types";

export function createMockEmailAdapter(
  log: (line: string) => void = console.log,
  warning?: string,
): EmailAdapter {
  return {
    mode: "mock",
    async send(message: EmailMessage): Promise<SendResult> {
      if (warning) log(`경고: ${warning}`);
      log("[모의 발송] 실제로 보내지 않았습니다.");
      log(`받는 사람: ${message.to.length > 0 ? message.to.join(", ") : "(받는 사람 미설정)"}`);
      log(`제목: ${message.subject}`);
      log("본문:");
      for (const line of message.text.split("\n")) log(`  ${line}`);
      log(`(HTML 본문 ${message.html.length}자)`);
      return { mode: "mock", ...(warning ? { warning } : {}) };
    },
  };
}
