// 시험 메일 한 통(2026-12-11): 내일 아침 규제 알림 메일과 같은 모양을 지금 DB 값으로 만들어, 옵션으로 준 주소 한 곳에만 보낸다.
// - 받는 사람 표(regulation_alert_recipients)·REGULATION_ALERT_TO 는 읽지 않는다. --to 주소 하나만.
// - DB 는 읽기만(실행 기록·묶음 기록·"메일 줄" 번호를 남기지 않음 → 다음 정식 메일에서 빠지는 내용 없음).
// - 기본은 미리보기(보내지 않음). --send 일 때만 보낸다. 실제 발송은 이 명령 한 번에 REAL_SEND_ENABLED=true 를 붙이고 공용 SMTP 값이 있을 때만(아니면 모의 발송).
//
// 미리보기: node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/send-test-alert.mjs" --to=<주소>
// 보내기:   REAL_SEND_ENABLED=true node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/send-test-alert.mjs" --to=<주소> --send

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const to = argv.filter((a) => a.startsWith("--to=")).map((a) => a.slice(5).trim()).filter(Boolean);
const send = argv.includes("--send");
if (to.length !== 1 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to[0])) {
  console.error("받는 주소를 --to=<주소> 로 하나만 주세요.");
  process.exit(2);
}

const { buildTestAlert } = await import("./test-alert.ts");
const { getEmailAdapter, isRealSendOn } = await import("../_adapters/email/index.ts");

const r = await buildTestAlert({ to, log: (l) => console.log(l) });
console.log(`받는 사람: ${to[0]} (1명)`);
console.log(`링크 앞부분: ${r.siteUrl}`);
for (const s of r.sections) console.log(`- ${s.name}: ${s.count}건 (최근 ${s.days}일)`);
if (!r.message) {
  console.log("넣을 내용이 없어 메일을 만들지 않았습니다.");
  process.exit(0);
}
console.log(`제목: ${r.message.subject}`);
console.log("---- 본문(글자) ----");
console.log(r.message.text);
console.log("--------------------");
if (!send) {
  console.log("미리보기만 했습니다(보내지 않음). 보내려면 --send 를 붙이세요.");
  process.exit(0);
}
console.log(isRealSendOn() ? "실제 발송합니다(공용 SMTP)." : "실제 발송이 꺼져 있거나 SMTP 값이 없어 모의 발송합니다.");
const sent = await getEmailAdapter((l) => console.log(l)).send(r.message);
console.log(`결과: ${sent.mode === "real" ? "실제 발송" : "모의 발송"} · 보냄 ${sent.sent ?? 0}통 · 실패 ${sent.failed ?? 0}통${sent.warning ? ` · ${sent.warning}` : ""}`);
if (sent.mode === "real" && (sent.sent ?? 0) !== 1) process.exitCode = 1;
