// 문자 중계 프로그램 (시연·테스트용). 내 컴퓨터에서 켜 두면 배포 사이트(Vercel)의 문자 요청을 받아 솔라피로 보낸다.
// 왜: 솔라피 문자는 미리 등록한 고정 IP에서만 보낼 수 있는데, Vercel은 보낼 때마다 IP가 바뀐다. 내 컴퓨터 IP는 솔라피에 등록돼 있다.
// 이관할 때는 쓰지 않는다 (회사 명의 알림톡으로 바꾸고 Vercel의 SMS_RELAY_URL 을 지운다).
//
// 켜기 (저장소 맨 위 폴더에서, Node 24):
//   node --env-file=.env.local "app/(app)/quote/delivery/_adapters/sms/sms-relay.mjs"
// 그다음 다른 창에서 터널:
//   cloudflared tunnel --url http://localhost:3999
// 터널이 알려 주는 https 주소를 Vercel 의 SMS_RELAY_URL 에, .env.local 의 SMS_RELAY_SECRET 을 Vercel 에도 같은 값으로 넣는다.
//
// 필요한 값 (.env.local): SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_SENDER · SMS_RELAY_SECRET

import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { solapiSms } from "./solapi.ts";

const PORT = Number(process.env.SMS_RELAY_PORT ?? 3999);
const secret = process.env.SMS_RELAY_SECRET?.trim() ?? "";
const key = process.env.SOLAPI_API_KEY?.trim();
const apiSecret = process.env.SOLAPI_API_SECRET?.trim();
const from = process.env.SOLAPI_SENDER?.replace(/\D/g, "");

if (secret.length < 24 || !key || !apiSecret || !from) {
  console.error("필요한 값이 없습니다: SMS_RELAY_SECRET(24자 이상) · SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_SENDER (.env.local)");
  process.exit(1);
}
const sms = solapiSms(key, apiSecret, from);

const same = (a, b) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const reply = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};
const mask = (n) => (n.length > 4 ? `***${n.slice(-4)}` : "***");

createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/send") return reply(res, 404, { ok: false, detail: "없는 주소" });
  const auth = req.headers.authorization ?? "";
  if (!same(auth, `Bearer ${secret}`)) return reply(res, 401, { ok: false, detail: "중계 암호가 다릅니다" });
  let raw = "";
  req.on("data", (c) => {
    raw += c;
    if (raw.length > 20000) req.destroy();
  });
  req.on("end", async () => {
    try {
      const { to, text, subject } = JSON.parse(raw);
      const num = String(to ?? "").replace(/\D/g, "");
      if (!/^01\d{8,9}$/.test(num) || typeof text !== "string" || !text || text.length > 2000) return reply(res, 400, { ok: false, detail: "잘못된 요청" });
      const r = await sms.send(num, text, typeof subject === "string" ? subject : undefined);
      console.log(new Date().toLocaleString("ko-KR"), mask(num), r.ok ? "접수" : `실패: ${r.detail}`);
      reply(res, 200, r);
    } catch (e) {
      reply(res, 500, { ok: false, detail: `중계 오류: ${e instanceof Error ? e.message : String(e)}` });
    }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`문자 중계 켜짐: http://localhost:${PORT} (끄려면 Ctrl+C)`));
