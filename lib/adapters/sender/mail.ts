import nodemailer from "nodemailer";

// 메일 실제 발송 (SMTP). 서버에서만 쓴다. 유료 서비스 없이 메일 계정의 SMTP로 보낸다.
// 계정 정보는 환경 변수에서만 읽는다 (코드·커밋에 넣지 않는다):
//   SMTP_HOST (예: smtp.gmail.com) · SMTP_PORT (465 = SSL, 587 = STARTTLS) · SMTP_USER · SMTP_PASS (Gmail은 앱 비밀번호) · MAIL_FROM (보낸 사람 이름)
// 개발 중에는 개인 Gmail, 회사로 넘길 때는 위 값만 회사 메일로 바꾼다. Gmail 개인 계정은 하루 약 500통까지.
// 거래처에게 보내는 실제 발송은 REAL_SEND_ENABLED=true 일 때만 이 코드를 거친다 (real.ts · index.ts).

export type MailEnv = { host: string; port: number; user: string; pass: string; fromName: string };

/** SMTP 설정을 읽는다. 하나라도 비어 있으면 null */
export function mailEnv(): MailEnv | null {
  const host = process.env.SMTP_HOST?.trim(),
    user = process.env.SMTP_USER?.trim(),
    pass = process.env.SMTP_PASS?.replace(/\s+/g, ""); // 앱 비밀번호를 띄어 쓴 채 넣어도 되게
  const port = Number(process.env.SMTP_PORT || 465);
  if (!host || !user || !pass || !Number.isFinite(port)) return null;
  return { host, port, user, pass, fromName: process.env.MAIL_FROM?.trim() || "(주)서울케미칼" };
}

/**
 * 받는 사람마다 한 통씩 보낸다 (다른 거래처 주소가 서로 보이지 않게). 성공·실패 수를 돌려준다.
 * 한 곳이 실패해도 나머지는 계속 보낸다.
 */
export async function sendMails(to: string[], subject: string, html: string, text: string): Promise<{ ok: number; fail: number; lastError?: string }> {
  const env = mailEnv();
  if (!env) throw new Error("메일 발송 설정(SMTP_HOST·SMTP_USER·SMTP_PASS)이 없습니다");
  const tx = nodemailer.createTransport({ host: env.host, port: env.port, secure: env.port === 465, auth: { user: env.user, pass: env.pass } });
  let ok = 0,
    fail = 0,
    lastError: string | undefined;
  for (const addr of to) {
    try {
      await tx.sendMail({ from: { name: env.fromName, address: env.user }, to: addr, subject, html, text });
      ok++;
    } catch (e) {
      fail++;
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  tx.close();
  return { ok, fail, lastError };
}
