// 실제 눈 사례 샘플 만들기 (4순위, 2026-12-10): 2024-11-27 05시 기상청 단기예보 + 그때의 대설 특보
// 사용(저장소 맨 위에서): node lib/weather/data/build/gen-past-sample.mjs .
//   1) 기상청 API허브 과거 단기예보 격자(nph-dfs_shrt_grd)에서 시·군·구 격자의 POP·PTY·SNO를 시간마다 받는다
//      (받은 값은 app/(app)/weather/_data/kma-past/grd/ 에 저장해 두고 다시 받지 않는다 · git 제외)
//   2) 앱과 같은 함수(vilageToHalfDays)로 반나절 칸을 만든다
//   3) 특보 기록(fetch-past-snow.mjs warn 으로 받은 wrn_202411.txt)에서 기준 시각까지의 대설 특보를 고른다
//   4) lib/weather/data/past-sample.ts 를 쓴다 (기상청 공개 자료라 저장소에 둔다)
// 키: .env.local 의 KMA_APIHUB_SHRT_GRD_KEY (없으면 KMA_APIHUB_KEY)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2] ?? ".";
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { AREAS } = await imp("lib/weather/data/areas.ts");
const { vilageToHalfDays } = await imp("lib/weather/engine.ts");

/** 사례: 2024-11-26~29 수도권 폭설. 27일 05시 발표 예보를 '오늘 아침 예보'처럼 보여 준다 */
const TMFC = "2024112705";
const DAY0 = "20241127";
/** 특보는 이 시각까지 나온 것만 (예보 발표 뒤 아침 9시 상황) */
const WRN_CUT = "202411270900";
const HOURS = []; // 27일 06시 ~ 29일 23시
for (let d = 0; d < 3; d++)
  for (let h = d === 0 ? 6 : 0; h < 24; h++) {
    const dt = new Date(Date.UTC(2024, 10, 27 + d, h));
    HOURS.push(`${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, "0")}${String(dt.getUTCDate()).padStart(2, "0")}${String(h).padStart(2, "0")}`);
  }

function envKey() {
  const f = path.join(ROOT, ".env.local");
  if (!existsSync(f)) return "";
  const vals = {};
  for (const l of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^(KMA_APIHUB_[A-Z_]*KEY)=(.*)$/.exec(l.trim());
    if (!m) continue;
    let v = m[2].trim().replace(/^["']|["']$/g, "");
    if (/^https?:\/\//.test(v)) v = new URL(v).searchParams.get("authKey") ?? "";
    vals[m[1]] = v;
  }
  return vals.KMA_APIHUB_SHRT_GRD_KEY || vals.KMA_APIHUB_KEY || "";
}
const KEY = envKey();
const GRD = path.join(ROOT, "app/(app)/weather/_data/kma-past/grd");
mkdirSync(GRD, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const grids = [...new Map(AREAS.map((a) => [`${a.nx},${a.ny}`, a])).keys()];

/** 한 시각·한 변수: 필요한 격자 값만 꺼내 저장 */
async function gridValues(v, tmef) {
  const f = path.join(GRD, `${TMFC}_${v}_${tmef}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  if (!KEY) throw new Error("KMA_APIHUB_SHRT_GRD_KEY 가 .env.local 에 없습니다");
  const url = `https://apihub.kma.go.kr/api/typ01/cgi-bin/url/nph-dfs_shrt_grd?tmfc=${TMFC}&tmef=${tmef}&vars=${v}&authKey=${KEY}`;
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) {
        // 격자 순서: ny 1→253, 그 안에서 nx 1→149 (서울 60,127 · 부산 98,76 으로 확인)
        const a = (await res.text()).split(/[,\s]+/).filter(Boolean).map(Number);
        if (a.length !== 149 * 253) throw new Error(`값 개수 ${a.length}`);
        const out = {};
        for (const g of grids) {
          const [nx, ny] = g.split(",").map(Number);
          out[g] = a[(ny - 1) * 149 + (nx - 1)];
        }
        writeFileSync(f, JSON.stringify(out));
        return out;
      }
      if (res.status < 500 || i >= 8) throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (i >= 8) throw new Error(`${v} ${tmef}: ${e.message}`);
    }
    await sleep(1500 * i);
  }
}

/** 1시간 신적설(cm) → 단기예보 글자 모양 (앱의 snoRank가 읽는 꼴) */
const snoTxt = (cm) => (!(cm > 0) ? "적설없음" : cm < 0.5 ? "0.5cm 미만" : cm >= 5 ? "5.0cm 이상" : `${cm.toFixed(1)}cm`);

// 먼저 6개씩 동시에 받아 둔다(하나씩 받으면 API허브 응답이 느려 30분 넘게 걸림)
{
  const jobs = HOURS.flatMap((tmef) => ["POP", "PTY", "SNO"].map((v) => [v, tmef]));
  let next = 0, done = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < jobs.length) {
        const [v, tmef] = jobs[next++];
        await gridValues(v, tmef);
        if (++done % 20 === 0) console.log(`  받음 ${done}/${jobs.length}`);
      }
    }),
  );
}

const items = Object.fromEntries(grids.map((g) => [g, []]));
let n = 0;
for (const tmef of HOURS)
  for (const v of ["POP", "PTY", "SNO"]) {
    const vals = await gridValues(v, tmef);
    for (const g of grids) {
      const x = vals[g];
      if (x === undefined || x <= -90) continue;
      items[g].push({ category: v, fcstDate: tmef.slice(0, 8), fcstTime: tmef.slice(8) + "00", fcstValue: v === "SNO" ? snoTxt(x) : x });
    }
    if (++n % 30 === 0) console.log(`  격자 ${n}/${HOURS.length * 3}`);
  }

/** 칸: [p, pAll, pty, sno] (반나절 14칸 중 앞 6칸만 값이 있음) */
const cells = {};
for (const g of grids) {
  const cs = vilageToHalfDays(items[g], DAY0).slice(0, 6);
  cells[g] = cs.map((c) => [c.p, c.pAll, c.pty, c.sno]);
}

/* 특보: 기준 시각까지, 구역마다 마지막 명령. API허브 명령 → 앱(getPwnCd) 명령으로 바꾼다 */
const CMD = { 1: 1, 2: 7, 3: 2, 5: 3, 6: 7, 7: 8 }; // 4(대치해제·자동)는 새 대치 기록과 겹쳐 뺀다
const wrn = [];
for (const l of readFileSync(path.join(ROOT, "app/(app)/weather/_data/kma-past/wrn_202411.txt"), "utf8").split(/\r?\n/)) {
  if (!/^\d{12},/.test(l)) continue;
  const [tmfc, tmef, , , reg, kind, lvl, cmd] = l.split(",").map((s) => s.trim());
  if (kind !== "S" || !["2", "3"].includes(lvl) || !CMD[cmd] || tmfc > WRN_CUT || tmfc < "202411250000") continue;
  wrn.push([reg, lvl === "3" ? 1 : 0, CMD[cmd], tmfc, tmef]);
}

const out = `// 자동 생성 파일. 손으로 고치지 않는다. 다시 만들기: node lib/weather/data/build/gen-past-sample.mjs .
// 실제 눈 사례 샘플 (기상청 공개 자료): 2024-11-27 05시 발표 단기예보(API허브 과거 격자) + 같은 날 09시까지의 대설 특보 기록.
// 샘플 화면은 DAY0 를 '오늘'로 옮겨 보여 준다(날짜만 옮기고 시각은 그대로).

export const PAST_SAMPLE_LABEL = "2024.11.27 05시 기상청 실제 예보·특보";
export const PAST_SAMPLE_DAY0 = "${DAY0}";
/** 격자 'nx,ny' → 반나절 칸 [눈 강수확률, 강수확률, 강수형태, 신적설] (오늘 오전부터 6칸) */
export const PAST_SAMPLE_CELLS: Record<string, [number, number, number, string | null][]> = ${JSON.stringify(cells)};
/** 대설 특보 [특보구역, 0 주의보·1 경보, 명령(1 발표 2 해제 3 연장 7 변경발표 8 변경해제), 발표시각, 발효시각] */
export const PAST_SAMPLE_WARNINGS: [string, number, number, string, string][] = ${JSON.stringify(wrn)};
`;
writeFileSync(path.join(ROOT, "lib/weather/data/past-sample.ts"), out);
const snowy = Object.values(cells).filter((cs) => cs.some((c) => c[0] >= 70)).length;
console.log(`past-sample.ts: 격자 ${grids.length}곳 (눈 70% 이상 ${snowy}곳) · 특보 기록 ${wrn.length}건`);
