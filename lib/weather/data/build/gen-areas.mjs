// docs/kma CSV 3개로 lib/weather/data/areas.ts, wrn-zones.ts 를 만든다.
// 사용(저장소 맨 위에서): node lib/weather/data/build/gen-areas.mjs .
// 기상청 코드표(docs/kma)가 새 버전으로 바뀌면 경로를 고치고 다시 돌린다. 끝에 나오는 '확인 필요' 목록을 확인한다.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
const K = (p) => path.join(ROOT, "docs/kma", p);
const csv = (p) =>
  readFileSync(K(p), "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => l.split(","));

/* ── 시·도 키 ── */
const SIDO = {
  서울특별시: "seoul", 부산광역시: "busan", 대구광역시: "daegu", 인천광역시: "incheon", 대전광역시: "daejeon",
  울산광역시: "ulsan", 세종특별자치시: "sejong", 경기도: "gyeonggi", 강원특별자치도: "gangwon", 충청북도: "chungbuk",
  충청남도: "chungnam", 전북특별자치도: "jeonbuk", 경상북도: "gyeongbuk", 경상남도: "gyeongnam", 제주특별자치도: "jeju",
};
const GWANGJU_GU = new Set(["동구", "서구", "남구", "북구", "광산구"]);
const keyOf = (sido, name) =>
  sido === "전남광주통합특별시" ? (GWANGJU_GU.has(name) ? "gwangju" : "jeonnam") : SIDO[sido];

/* ── 중기 육상예보 구역(특성 A) ── */
const MID_BY_KEY = {
  seoul: "11B00000", incheon: "11B00000", gyeonggi: "11B00000",
  daejeon: "11C20000", sejong: "11C20000", chungnam: "11C20000", chungbuk: "11C10000",
  gwangju: "11F20000", jeonnam: "11F20000", jeonbuk: "11F10000",
  daegu: "11H10000", gyeongbuk: "11H10000", busan: "11H20000", ulsan: "11H20000", gyeongnam: "11H20000",
  jeju: "11G00000",
};
const midRows = csv("mid-fcst/mid-fcst_zone-codes_2512.csv").slice(1);
const landA = new Set(midRows.filter((r) => r[2] === "A").map((r) => r[0]));
for (const v of Object.values(MID_BY_KEY)) if (!landA.has(v)) throw new Error("육상 구역 아님: " + v);
// 강원은 영서(11D1)·영동(11D2)을 코드표의 C 줄 이름으로 나눈다
const gangwonC = midRows.filter((r) => r[2] === "C" && r[0].startsWith("11D")).map((r) => ({ reg: r[0].slice(0, 4) + "0000", name: r[1] }));

/* ── 행정구역 ↔ 격자 ── */
const grid = csv("vilage-fcst/vilage-fcst_grid-latlon_2610.csv").slice(1);
const areas = [];
const check = [];
for (const r of grid) {
  const [, code, sido, name, dong, nx, ny] = r;
  if (!name || dong || sido === "이어도") continue;
  const key = keyOf(sido, name);
  if (!key) throw new Error("시·도 키 없음: " + sido);
  let mid = MID_BY_KEY[key];
  if (key === "gangwon") {
    const hit = gangwonC.find((c) => name.startsWith(c.name));
    if (hit) mid = hit.reg;
    else {
      mid = "11D10000";
      check.push(`[중기] 강원 ${name}: 영서·영동 코드표에 이름 없음 → 영서(11D10000)로 둠`);
    }
  }
  areas.push({ code, sido, key, name, nx: +nx, ny: +ny, mid });
}

/* ── 특보구역 ↔ 시·도·시·군·구 ── */
const GROUP = {
  L101: ["gyeonggi"], L102: ["gangwon"], L103: ["chungnam"], L104: ["chungbuk"], L106: ["jeonbuk"],
  L107: ["gyeongbuk"], L108: ["gyeongnam"], L109: ["jeju"], L110: ["seoul"], L111: ["incheon"],
  L112: ["daejeon"], L114: ["daegu"], L115: ["busan"], L116: ["ulsan"], L117: ["sejong"],
  L118: ["gwangju", "jeonnam"], L160: ["gyeongbuk"],
};
const METRO = { 서울: "seoul", 부산: "busan", 대구: "daegu", 인천: "incheon", 광주: "gwangju", 대전: "daejeon", 울산: "ulsan", 세종: "sejong" };
// 섬 이름처럼 행정구역 이름과 다른 구역. 섬이 속한 군·시가 분명한 것만 둔다.
const ALIAS = {
  "울릉도.독도": ["gyeongbuk", "울릉군"],
  서해5도: ["incheon", "옹진군"],
  "백령도.대청도": ["incheon", "옹진군"],
  "연평도.우도": ["incheon", "옹진군"],
  "흑산도.홍도": ["jeonnam", "신안군"],
  "거문도.초도": ["jeonnam", "여수시"],
  추자도: ["jeju", "제주시"],
};
const SUFFIXES = ["평지", "산지", "산간", "중산간", "동북부", "서북부", "동남부", "서남부", "중북부", "동부", "서부", "남부", "북부", "중부", "도서", "위도면", "옥도면", "어청도", "낙월면", "여서도", "권", "동남권", "동북권", "서남권", "서북권", "영종"];
/** 뗄 수 있는 접미사를 하나씩 뗀 이름 후보. 긴 이름(덜 뗀 것)부터 */
const baseNames = (n) => {
  const b0 = n.replace(/\(.*$/, "");
  const out = new Set([b0]);
  let layer = [b0];
  for (let i = 0; i < 3; i++) {
    const next = [];
    for (const b of layer) for (const s of SUFFIXES) if (b.endsWith(s) && b.length > s.length) next.push(b.slice(0, -s.length));
    next.forEach((x) => out.add(x));
    layer = next;
  }
  return [...out].sort((a, b) => b.length - a.length);
};
const findIn = (keys, base) =>
  areas.filter((a) => keys.includes(a.key) && (a.name === base || /^[시군구]/.test(a.name.slice(base.length)) && a.name.startsWith(base)));

const zones = [];
for (const [code, name, , end] of csv("wthr-wrn/wthr-wrn_zone-codes_261125.csv").slice(1)) {
  if (!code.startsWith("L") || code === "L1000000") continue;
  if (end && +end < 202611300000) continue; // 종료일 지난 구역
  const keys = GROUP[code.slice(0, 4)];
  if (!keys) {
    check.push(`[특보] ${code} ${name}: 그룹을 알 수 없음`);
    continue;
  }
  const z = { code, name, keys: [...keys], sigungu: null, note: "ok" };
  if (code.endsWith("0000") || code === "L1600000") {
    if (code === "L1600000") Object.assign(z, { keys: ["gyeongbuk"], sigungu: ["울릉군"] });
    zones.push(z);
    continue;
  }
  if (ALIAS[name]) {
    z.keys = [ALIAS[name][0]];
    z.sigungu = [ALIAS[name][1]];
    z.note = "alias";
    zones.push(z);
    continue;
  }
  // 접미사를 짧은 것부터 떼어 본다(안동북부 → 안동, 동북부를 먼저 떼면 '안'이 됨)
  const ALL = Object.values(SIDO).concat(["gwangju", "jeonnam"]);
  const cands = baseNames(name);
  let hit = [],
    base = cands[cands.length - 1],
    metro = null;
  for (const c of cands) {
    hit = findIn(keys, c); // 1) 같은 묶음의 시·도 안에서
    if (!hit.length && METRO[c]) {
      metro = c; // 2) 광역시 이름 (다른 도의 같은 이름 시보다 먼저)
      base = c;
      break;
    }
    if (!hit.length) {
      const other = findIn(ALL, c); // 3) 다른 시·도에서 하나만 맞을 때 (강화 → 인천)
      if (other.length && new Set(other.map((a) => a.key)).size === 1) hit = other;
    }
    if (hit.length) {
      base = c;
      break;
    }
  }
  if (hit.length) {
    z.keys = [...new Set(hit.map((a) => a.key))];
    z.sigungu = hit.map((a) => a.name);
    if (base !== name) z.note = "part"; // 시·군 일부(평지·산지 등)
  } else if (metro && metro === name) {
    z.keys = [METRO[metro]];
  } else {
    const m = Object.keys(METRO).find((k) => base.startsWith(k));
    if (m) z.keys = [METRO[m]];
    z.note = "check";
    check.push(`[특보] ${code} ${name}: 시·군·구 연결 불확실 → ${z.keys.join("·")} 시·도 단위로만 연결`);
  }
  zones.push(z);
}

/* ── 파일 쓰기 ── */
const out = path.join(ROOT, "lib/weather/data");
mkdirSync(out, { recursive: true });
const head = (what) =>
  `// 자동 생성 파일. 손으로 고치지 않는다.\n// 원본: ${what}\n// 다시 만들기: node lib/weather/data/build/gen-areas.mjs .\n\n`;
writeFileSync(
  path.join(out, "areas.ts"),
  head("docs/kma/vilage-fcst/vilage-fcst_grid-latlon_2610.csv (격자) · docs/kma/mid-fcst/mid-fcst_zone-codes_2512.csv (중기 육상 구역)") +
    `/** 시·군·구: 행정구역코드, 원문 시·도, 앱 시·도 키, 시·군·구 이름, 단기예보 격자, 중기 육상예보 구역 */\n` +
    `export type Area = { code: string; sido: string; key: string; name: string; nx: number; ny: number; mid: string };\n\n` +
    `export const AREAS: Area[] = ${JSON.stringify(areas)};\n`,
);
writeFileSync(
  path.join(out, "wrn-zones.ts"),
  head("docs/kma/wthr-wrn/wthr-wrn_zone-codes_261125.csv (육상 특보구역 L…, 해상 S…는 뺌)") +
    `/**\n * 특보구역 → 시·도 키와 시·군·구.\n * note: ok 이름이 같음 · part 시·군 일부(평지·산지 등) · alias 섬 이름 · check 시·군·구 불확실(시·도 단위로만 씀)\n * sigungu가 null이면 시·도 전체.\n */\n` +
    `export type WrnZone = { code: string; name: string; keys: string[]; sigungu: string[] | null; note: "ok" | "part" | "alias" | "check" };\n\n` +
    `export const WRN_ZONES: WrnZone[] = ${JSON.stringify(zones)};\n`,
);
console.log(`시·군·구 ${areas.length}곳, 격자 ${new Set(areas.map((a) => a.nx + "," + a.ny)).size}개, 특보구역 ${zones.length}곳`);
console.log("키별 시·군·구 수:", Object.entries(areas.reduce((m, a) => ((m[a.key] = (m[a.key] || 0) + 1), m), {})).map((e) => e.join(" ")).join(", "));
console.log("\n확인 필요 " + check.length + "건");
check.forEach((c) => console.log(" - " + c));
const notes = zones.reduce((m, z) => ((m[z.note] = (m[z.note] || 0) + 1), m), {});
console.log("\n특보구역 연결 종류:", notes);
