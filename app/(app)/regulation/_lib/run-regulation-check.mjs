// 규제 변경 확인: 세관장확인(4단계)과 A·B·C(5단계)를 새로 조회해 DB의 현재 상태와 비교하고,
// 바뀐 것만 regulation_changes에 남긴다. 실행할 때마다 collection_runs에 기록한다(실패해도).
// 실제 로직은 run-check.ts의 runRegulationCheck이고, 매일 예약 실행 경로도 같은 함수를 쓴다
// (예약 경로와 vercel.json은 분야 폴더 밖이라 PR에 요청한다. 저장소 밖 ../regulation-output/pr-request/ 참고).
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-regulation-check.mjs" [옵션]
// 옵션:
//   --dry-run   비교 결과만 보여주고 DB에는 아무것도 쓰지 않는다(collection_runs도 쓰지 않는다).
//   --simulate  --dry-run과 같이 쓰는 시험용. 새로 조회한 결과에서 메모리 안에서만
//               줄 하나를 빼고, 줄 하나의 값을 바꾸고, 가짜 줄 하나를 더해 비교가 잡는지 보여준다.
//   --notify    비교 뒤 변경 내역이 있으면 알림 메일을 보낸다(기본 모의 발송. REAL_SEND_ENABLED=true + 공용 SMTP 값이 있으면 실제 발송, --dry-run 이면 늘 모의 발송).
//               받는 사람은 알림 받는 사람 표 + REGULATION_ALERT_TO(쉼표로 여러 명).
//   --test-hs-missing=<10자리>        (--dry-run과 같이) HS 목록에서 그 코드를 메모리 안에서만 뺀 것처럼 점검
//   --test-source-modified=YYYY-MM-DD (--dry-run과 같이) 목록을 만든 파일의 수정일을 메모리 안에서만 바꿔 점검
//   --test-today=YYYY-MM-DD           (--dry-run과 같이) 법령 비교의 오늘을 메모리 안에서만 바꿔 점검(시행 예정 판이 시행된 뒤)
//   --food-now                        식품첨가물공전(F)을 일주일 간격과 상관없이 오늘 받는다(60단계, 전체 7번 요청)
// 키가 없어 샘플 구현으로 돌면 DB를 읽거나 쓰지 않고 터미널에만 보여준다.

// "@/lib/..."(공용 코드)와 확장자 없는 import는 ts-hooks.mjs가 찾아 준다.
import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const args = new Set(argv);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const dryRun = args.has("--dry-run");
const simulate = args.has("--simulate");
const notify = args.has("--notify");
const forceFood = args.has("--food-now");
// 시험용(--dry-run과 같이만): 파일을 바꾸지 않고 메모리 안에서만 점검 조건을 바꾼다.
const testHsMissing = valueOf("--test-hs-missing"); // HS 목록에서 이 코드를 뺀 것처럼
const testSourceModified = valueOf("--test-source-modified"); // 목록을 만든 파일의 수정일을 이 날짜로
const testToday = valueOf("--test-today"); // 법령 비교의 오늘을 이 날짜로
if ((simulate || testHsMissing || testSourceModified || testToday) && !dryRun) {
  console.error("--simulate, --test-hs-missing, --test-source-modified, --test-today 는 --dry-run과 같이 써야 합니다.");
  process.exit(2);
}

const { runRegulationCheck } = await import("./run-check.ts");

try {
  const result = await runRegulationCheck({
    dryRun,
    simulate,
    notify,
    forceFood,
    testHsMissing,
    testSourceModified,
    testToday,
    timeLimitMs: null, // 112단계: 손 명령은 시간 상한 없음(예약 경로만 240초)
    log: (line) => console.log(line),
    progress: (text) => process.stderr.write(`\r${text}`.padEnd(70)),
  });
  process.stderr.write("\r" + " ".repeat(70) + "\r");
  if (result.failedSources.length > 0) process.exitCode = 1;
} catch {
  // 오류 내용은 runRegulationCheck가 이미 출력했다.
  process.exitCode = 1;
}
