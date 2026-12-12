import type { SmsProvider, SmsResult } from "./types";

// 문자 중계로 보내기 (시연·테스트용). 배포(Vercel)는 IP가 매번 바뀌어 솔라피 문자가 막힌다.
// 그래서 솔라피에 IP를 등록한 컴퓨터에서 중계 프로그램(배차 폴더의 sms-relay.mjs)을 켜 두고,
// ngrok 고정 주소(SMS_RELAY_URL)로 부탁한다. 중계 프로그램과는 HTTP로만 주고받는다(코드를 불러 쓰지 않음).
// 중계가 꺼져 있으면 '못 보냄'으로 돌려준다.

export function relaySms(url: string, secret: string): SmsProvider {
  const base = url.replace(/\/$/, "");
  return {
    name: "relay",
    async send(to: string, text: string, subject?: string): Promise<SmsResult> {
      let res: Response;
      try {
        res = await fetch(`${base}/send`, {
          method: "POST",
          // ngrok 무료 주소의 안내 화면을 건너뛴다
          headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json", "ngrok-skip-browser-warning": "1" },
          body: JSON.stringify({ to, text, subject }),
          signal: AbortSignal.timeout(20000),
        });
      } catch {
        return { ok: false, detail: "문자 중계에 연결 못 함 (중계 컴퓨터·ngrok이 꺼져 있나요?)" };
      }
      const body = (await res.json().catch(() => null)) as Partial<SmsResult> | null;
      if (body && typeof body.ok === "boolean" && typeof body.detail === "string") return { ok: body.ok, detail: body.detail };
      return { ok: false, detail: `문자 중계 ${res.status}` };
    },
  };
}
