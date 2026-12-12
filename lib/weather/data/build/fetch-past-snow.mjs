// 기상청 과거 눈 자료 내려받기 (4순위: 실제 눈 사례로 샘플 만들기, 2026-12-09)
// 사용(저장소 맨 위에서):
//   node lib/weather/data/build/fetch-past-snow.mjs check              ← 키가 되는지 한 번씩만 불러 봄
//   node lib/weather/data/build/fetch-past-snow.mjs warn               ← 최근 3겨울(2023-11 ~ 2026-03) 대설 특보 발표·해제 기록
//   node lib/weather/data/build/fetch-past-snow.mjs stn                ← 지상 관측소 목록(위치)
//   node lib/weather/data/build/fetch-past-snow.mjs obs 20241126 20241129  ← 그 기간 전국 관측소 시간 자료(적설·신적설)
// 키: .env.local 의 KMA_APIHUB_..._KEY (아래 ENV_OF). 화면·앱 코드는 이 키를 쓰지 않는다.
// 받은 원본은 app/(app)/weather/_data/kma-past/ 에 둔다(git 제외). 이미 받은 파일은 다시 받지 않는다.
// 기상청 공개 자료라 회사 자료가 아니다. 샘플 시나리오는 이 원본을 보고 따로 만든다.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "app/(app)/weather/_data/kma-past");
const BASE = "https://apihub.kma.go.kr/api/typ01/url";
const CGI = "https://apihub.kma.go.kr/api/typ01/cgi-bin/url";

// 키: API마다 변수 하나씩 (값은 모두 같은 API허브 인증키여도 된다. 'URL복사' 주소를 통째로 넣어도 됨)
//   KMA_APIHUB_SHRT_GRD_KEY  단기예보 격자(과거 예보: 강수확률·강수형태·신적설)   nph-dfs_shrt_grd
//   KMA_APIHUB_SHRT_LAND_KEY 단기 육상예보(과거)                                   fct_afs_dl.php
//   KMA_APIHUB_WRN_REG_KEY   특보구역                                              wrn_reg.php
//   KMA_APIHUB_SFC_KEY       지상관측(시간 자료 · 지점정보)                         kma_sfctm3.php · stn_inf.php
//   KMA_APIHUB_WRN_KEY       특보 기록(발표·해제)                                   wrn_met_data.php
//   KMA_APIHUB_KEY           (예전 이름) 위 변수가 없을 때 대신 쓴다
const ENV_OF = {
  "nph-dfs_shrt_grd": "KMA_APIHUB_SHRT_GRD_KEY",
  "fct_afs_dl.php": "KMA_APIHUB_SHRT_LAND_KEY",
  "wrn_reg.php": "KMA_APIHUB_WRN_REG_KEY",
  "kma_sfctm3.php": "KMA_APIHUB_SFC_KEY",
  "stn_inf.php": "KMA_APIHUB_SFC_KEY",
  "wrn_met_data.php": "KMA_APIHUB_WRN_KEY",
};
const ENV = (() => {
  const f = path.join(ROOT, ".env.local");
  const out = {};
  if (!existsSync(f)) return out;
  for (const l of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^(KMA_APIHUB_[A-Z_]*KEY)=(.*)$/.exec(l.trim());
    if (!m) continue;
    let v = m[2].trim().replace(/^["']|["']$/g, "");
    if (/^https?:\/\//.test(v)) v = new URL(v).searchParams.get("authKey") ?? "";
    if (v) out[m[1]] = v;
  }
  return out;
})();
/** 이 API에 쓸 키: 자기 변수 → 없으면 KMA_APIHUB_KEY */
function keyFor(file) {
  const k = ENV[ENV_OF[file]] ?? ENV.KMA_APIHUB_KEY;
  if (!k) throw new Error(`${ENV_OF[file] ?? "KMA_APIHUB_KEY"} 가 .env.local 에 없습니다`);
  return k;
}
if (!Object.keys(ENV).length) {
  console.error("기상청 API허브 키(KMA_APIHUB_..._KEY)가 .env.local 에 없습니다.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 응답은 EUC-KR 글자일 수 있어 둘 다 시도한다. 키는 화면에 찍지 않는다 */
async function get(file, params) {
  const q = new URLSearchParams({ ...params, help: "1", authKey: keyFor(file) });
  const url = `${file.startsWith("nph-") ? CGI : BASE}/${file}?${q}`;
  // API허브는 가끔 504·연결 끊김을 낸다(같은 주소를 다시 부르면 바로 됨) → 3번까지 다시 부른다
  let res;
  for (let i = 1; ; i++) {
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (res.status < 500 || i >= 3) break;
    } catch (e) {
      if (i >= 3) throw new Error(`${file}: ${e.message}`);
    }
    await sleep(1500 * i);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  let text = new TextDecoder("utf-8").decode(buf);
  if (text.includes("�")) text = new TextDecoder("euc-kr").decode(buf);
  if (!res.ok) throw new Error(`${file} HTTP ${res.status}: ${text.slice(0, 200)}`);
  return text;
}
function save(name, text) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, name), text, "utf8");
}
const dataLines = (t) => t.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).length;
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");

const [cmd, a1, a2] = process.argv.slice(2);

if (cmd === "check") {
  const tests = [
    ["특보 기록", "wrn_met_data.php", { wrn: "S", reg: "0", tmfc1: "202411270000", tmfc2: "202411280000", disp: "0" }],
    ["관측소 목록", "stn_inf.php", { inf: "SFC", stn: "0", tm: "202411270000" }],
    ["시간 관측", "kma_sfctm3.php", { tm1: "202411271200", tm2: "202411271200", stn: "0" }],
    ["과거 단기예보 격자(강수확률)", "nph-dfs_shrt_grd", { tmfc: "2024112617", tmef: "2024112806", vars: "POP" }],
    ["과거 단기 육상예보", "fct_afs_dl.php", { reg: "", tmfc1: "2024112617", tmfc2: "2024112617", disp: "0" }],
  ];
  for (const [label, file, p] of tests) {
    try {
      const t = await get(file, p);
      console.log(`○ ${label}: 자료 ${dataLines(t)}줄`);
      console.log(t.split(/\r?\n/).slice(0, 6).map((l) => "   " + l.slice(0, 140)).join("\n"));
    } catch (e) {
      console.log(`× ${label}: ${e.message}`);
    }
    await sleep(400);
  }
} else if (cmd === "warn") {
  // 겨울만(11~3월). 한 달씩 받는다
  const months = [];
  for (let y = 2023; y <= 2026; y++)
    for (const m of [1, 2, 3, 11, 12]) {
      const key = y * 100 + m;
      if (key >= 202311 && key <= 202603) months.push([y, m]);
    }
  months.sort((x, y) => x[0] * 100 + x[1] - (y[0] * 100 + y[1]));
  for (const [y, m] of months) {
    const name = `wrn_${y}${String(m).padStart(2, "0")}.txt`;
    if (existsSync(path.join(OUT, name))) {
      console.log(`- ${name} 이미 있음`);
      continue;
    }
    const s = new Date(Date.UTC(y, m - 1, 1)), e = new Date(Date.UTC(y, m, 1));
    const t = await get("wrn_met_data.php", { wrn: "S", reg: "0", tmfc1: ymd(s) + "0000", tmfc2: ymd(e) + "0000", disp: "0" });
    save(name, t);
    console.log(`○ ${name}: ${dataLines(t)}줄`);
    await sleep(400);
  }
} else if (cmd === "stn") {
  const t = await get("stn_inf.php", { inf: "SFC", stn: "0", tm: "202411270000" });
  save("stn_sfc.txt", t);
  console.log(`○ stn_sfc.txt: ${dataLines(t)}줄`);
} else if (cmd === "obs" && /^\d{8}$/.test(a1 ?? "") && /^\d{8}$/.test(a2 ?? "")) {
  // 하루씩 받는다(전국 관측소, 1시간마다)
  for (let d = new Date(`${a1.slice(0, 4)}-${a1.slice(4, 6)}-${a1.slice(6)}T00:00:00Z`); ymd(d) <= a2; d = new Date(d.getTime() + 864e5)) {
    const day = ymd(d), name = `obs_${day}.txt`;
    if (existsSync(path.join(OUT, name))) {
      console.log(`- ${name} 이미 있음`);
      continue;
    }
    const t = await get("kma_sfctm3.php", { tm1: day + "0000", tm2: day + "2300", stn: "0" });
    save(name, t);
    console.log(`○ ${name}: ${dataLines(t)}줄`);
    await sleep(400);
  }
} else {
  console.log("사용: check | warn | stn | obs YYYYMMDD YYYYMMDD");
  process.exit(1);
}
