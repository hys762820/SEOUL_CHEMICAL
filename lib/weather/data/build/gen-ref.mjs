// docs/ref 공식 목록 3개로 이름 특징을 세어 다음을 만든다.
//   docs/ref/naming-patterns.md            사람이 보는 특징 표
//   docs/ref/org/org_agency-names_<버전>.csv  기관코드 원본(약 95MB)에서 분류에 쓰는 줄·칸만 남긴 파일 (GitHub용)
//   lib/weather/data/ref-names.ts          분류 함수(classify.ts)가 쓰는 이름·특징 목록 (자동 생성)
// 사용(저장소 맨 위에서): node lib/weather/data/build/gen-ref.mjs
// 목록이 새 버전으로 바뀌면 아래 FILES 경로를 고치고 다시 돌린다.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { core, endings } from "../../name-norm.ts";

const ExcelJS = createRequire(path.resolve("package.json"))("exceljs");
const FILES = {
  kapt: "docs/ref/kapt/kapt_complex-area_261127.xlsx",
  org: "docs/ref/org/org_agency-codes_261130.txt",
  orgOut: "docs/ref/org/org_agency-names_261130.csv",
  alio: "docs/ref/alio/alio_institution-list_2026.xlsx",
  grid: "docs/kma/vilage-fcst/vilage-fcst_grid-latlon_2610.csv",
};

/* ───────── 1. 읽기 ───────── */
const cellText = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((x) => x.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
  }
  return String(v);
};
async function sheetRows(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.worksheets[0];
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (r) => rows.push(r.values.slice(1).map(cellText)));
  return { name: ws.name, rows };
}

// K-apt: 1줄 안내, 2줄 머리글. 단지 하나가 평형마다 여러 줄 → 단지코드로 하나만
const kapt = await sheetRows(FILES.kapt);
const kHdr = kapt.rows[1];
const kI = (n) => kHdr.indexOf(n);
const complexes = new Map();
for (const r of kapt.rows.slice(2)) if (r[kI("단지코드")]) complexes.set(r[kI("단지코드")], { name: r[kI("단지명")], sido: r[kI("시도")] });

// 기관코드: 탭 구분, CP949
const orgText = new TextDecoder("euc-kr").decode(readFileSync(FILES.org));
const orgLines = orgText.split(/\r?\n/).filter(Boolean);
const oHdr = orgLines[0].split("\t");
const oI = (n) => oHdr.indexOf(n);
const SCHOOL = new Set(["유치원", "초등학교", "중학교", "고등학교", "특수학교", "고등교육기관", "평생교육기관", "금융기관"]);
const ADMIN = new Set(["국가행정조직", "자치행정조직", "교육행정조직", "국군조직", "사법조직"]);
const SUB_OUT = new Set(["보조기관", "보좌기관", "기관장", "제외기구", "의회사무기구"]);
const LEAF_OUT = new Set(["과", "담당관", "팀", "계", "실", "국", "관"]);
let orgAll = 0,
  orgNow = 0;
const orgKept = [];
for (const line of orgLines.slice(1)) {
  const c = line.split("\t");
  orgAll++;
  if (c[oI("존폐여부")] !== "0") continue;
  orgNow++;
  const big = c[oI("유형분류_대_의미")],
    mid = c[oI("유형분류_중_의미")],
    leaf = c[oI("유형분류_소_의미")];
  if (SCHOOL.has(big)) continue;
  if (ADMIN.has(big)) {
    if (SUB_OUT.has(mid) || LEAF_OUT.has(leaf)) continue; // 부서(과·팀 등)는 수신처가 아니다
  } else if (c[oI("기관코드")] !== c[oI("대표기관코드")]) continue; // 산하기관 등은 대표 기관만
  orgKept.push({ code: c[oI("기관코드")], name: c[oI("최하위기관명")], full: c[oI("전체기관명")], big, mid, leaf });
}
const csvCell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
writeFileSync(
  FILES.orgOut,
  ["기관코드,최하위기관명,전체기관명,유형분류_대_의미,유형분류_중_의미,유형분류_소_의미", ...orgKept.map((o) => [o.code, o.name, o.full, o.big, o.mid, o.leaf].map((x) => csvCell(x === "NULL" ? "" : x)).join(","))].join("\n") + "\n",
);

// 알리오: 1줄 안내, 2~3줄 머리글(두 줄)
const alio = await sheetRows(FILES.alio);
const aI = alio.rows[1].indexOf("기관명");
const alioNames = alio.rows.slice(3).filter((r) => /^\d+$/.test(r[0])).map((r) => r[aI]).filter(Boolean); // 번호가 있는 줄만 (맨 아래 색 구분 안내 줄 제외)

// 지역 이름(특징에서 뺀다: 아파트·관공서 모두에 나오는 지명은 분류 근거가 아니다)
const REGION = new Set();
for (const l of readFileSync(FILES.grid, "utf8").split(/\r?\n/).slice(1)) {
  const c = l.split(",");
  for (const n of [c[2], c[3], c[4]]) {
    if (!n) continue;
    REGION.add(n);
    const stem = n.replace(/(특별자치시|특별자치도|특별시|광역시|통합특별시|시|군|구|동|읍|면|리|도|가)$/, "");
    if (stem.length >= 2) REGION.add(stem);
  }
}
for (const s of ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"]) REGION.add(s);

/* ───────── 2. 세기 ───────── */
const uniq = (a) => [...new Set(a.filter(Boolean))];
const G = {
  apt: uniq([...complexes.values()].map((x) => core(x.name))),
  org: uniq(orgKept.map((o) => core(o.name))),
  alio: uniq(alioNames.map(core)),
};
G.gov = uniq([...G.org, ...G.alio]);

/** 낱말 후보: 2~6글자 조각(숫자 없는 것, 지명 아닌 것) */
function grams(c) {
  const out = new Set();
  for (let n = 2; n <= 6; n++) for (let i = 0; i + n <= c.length; i++) out.add(c.slice(i, i + n));
  return [...out].filter((g) => !/\d/.test(g) && !REGION.has(g));
}
function count(names) {
  const end = new Map(),
    word = new Map();
  const add = (m, k, name) => {
    let e = m.get(k);
    if (!e) m.set(k, (e = { n: 0, ex: [] }));
    e.n++;
    if (e.ex.length < 3) e.ex.push(name);
  };
  for (const c of names) {
    for (const e of uniq(endings(c))) if (!REGION.has(e)) add(end, e, c);
    for (const g of grams(c)) add(word, g, c);
  }
  return { end, word };
}
const C = { apt: count(G.apt), gov: count(G.gov), org: count(G.org), alio: count(G.alio) };

// 낱말은 더 긴 낱말에 거의 다 들어 있는 조각을 뺀다(예: '래미'는 '래미안'에 포함)
function maximal(m) {
  const keys = [...m.keys()].sort((a, b) => b.length - a.length);
  const drop = new Set();
  for (const k of keys) {
    const n = m.get(k).n;
    if (n < 5) {
      drop.add(k);
      continue;
    }
    for (const sub of grams(k)) if (sub !== k && m.get(sub) && m.get(k).n >= m.get(sub).n * 0.8) drop.add(sub);
  }
  return new Map([...m].filter(([k]) => !drop.has(k)));
}
C.apt.word = maximal(C.apt.word);
C.gov.word = maximal(C.gov.word);

const N = { apt: G.apt.length, gov: G.gov.length };
const n = (grp, kind, k) => C[grp][kind].get(k)?.n ?? 0;
/** 아파트 비율 ÷ 관공서 비율 (0을 피하려고 1을 더함) */
const ratio = (kind, k) => ((n("apt", kind, k) + 1) / N.apt) / ((n("gov", kind, k) + 1) / N.gov);
const MIN = 20,
  STRONG = 10,
  LOW = 3;
function judge(kind, k) {
  const a = n("apt", kind, k),
    g = n("gov", kind, k),
    r = ratio(kind, k);
  if (a >= MIN && g >= MIN && r >= 1 / LOW && r <= LOW) return "구분력 낮음";
  if (a >= MIN && r >= STRONG) return "아파트 쪽";
  if (g >= MIN && r <= 1 / STRONG) return "관공서 쪽";
  return "약함";
}
const TOP = 120;
const top = (grp, kind) =>
  [...C[grp][kind]]
    .sort((x, y) => y[1].n - x[1].n || x[0].localeCompare(y[0]))
    .slice(0, TOP)
    .map(([k]) => k);

/* ───────── 3. 분류용 목록 (ref-names.ts) ───────── */
// 분류에 쓰는 특징은 짧은 것과 지명 성격인 것을 뺀다(엉뚱한 이름에 걸리지 않게):
//   끝말 2글자 이상, 동·읍·면·리·가·로·길로 끝나는 지명 끝말 제외 / 낱말 3글자 이상, 시·도 이름이 들어간 것 제외
const SIDO_PART = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|전라|경상|제주|남도|북도|광역|특별|자치)/;
const usable = (kind, k) => (kind === "end" ? k.length >= 2 && !/[동읍면리가로길]$/.test(k) : k.length >= 3 && !SIDO_PART.test(k));
const strongAll = (kind, side) => [...new Set([...C.apt[kind].keys(), ...C.gov[kind].keys()])].filter((k) => judge(kind, k) === side).sort();
const strong = (kind, side) => strongAll(kind, side).filter((k) => usable(kind, k));
const lowAll = uniq([...strongAll("end", "구분력 낮음").map((k) => "~" + k), ...strongAll("word", "구분력 낮음")]);
// 공식 기관명 포함 비교: 지명으로 끝나는 이름(예: '화성시', '동탄1동')은 아파트 이름에도 들어가므로 일치만 본다
const REGION_END = /(시|군|구|동|읍|면|리|도|가)$/;
const govExact = uniq(G.gov.filter((c) => c.length >= 2)).sort();
const govContains = govExact.filter((c) => c.length >= 3 && !REGION_END.test(c) && !REGION.has(c));
const out = `// 자동 생성 파일. 손으로 고치지 않는다.
// 원본: ${FILES.kapt} · ${FILES.org} · ${FILES.alio}
// 다시 만들기: node lib/weather/data/build/gen-ref.mjs
// 이름은 모두 name-norm.ts 의 core() 로 정리한 값이다.

/** K-apt 단지명 (${N.apt.toLocaleString()}개) */
export const APT_NAMES: string[] = ${JSON.stringify(G.apt.sort())};
/** 관공서·공공기관 이름 — 일치 비교용 (${govExact.length.toLocaleString()}개) */
export const GOV_NAMES: string[] = ${JSON.stringify(govExact)};
/** 관공서·공공기관 이름 — '포함' 비교용 (3글자 이상, 지명으로 끝나지 않는 것 ${govContains.length.toLocaleString()}개) */
export const GOV_CONTAINS: string[] = ${JSON.stringify(govContains)};
/** 관공서·공공기관 쪽이 뚜렷하게 많은 끝말·낱말 (관공서 비율이 아파트의 ${STRONG}배 이상, ${MIN}곳 이상) */
export const GOV_END: string[] = ${JSON.stringify(strong("end", "관공서 쪽"))};
export const GOV_WORD: string[] = ${JSON.stringify(strong("word", "관공서 쪽"))};
/** 아파트 쪽이 뚜렷하게 많은 끝말·낱말 */
export const APT_END: string[] = ${JSON.stringify(strong("end", "아파트 쪽"))};
export const APT_WORD: string[] = ${JSON.stringify(strong("word", "아파트 쪽"))};
/** 두 집단에 모두 자주 나오는 것 (판단에 쓰지 않음, 끝말은 ~ 표시) */
export const LOW_FEATURES: string[] = ${JSON.stringify(lowAll)};
`;
writeFileSync("lib/weather/data/ref-names.ts", out);

/* ───────── 4. 사람이 보는 표 (naming-patterns.md) ───────── */
const ex = (kind, k) => {
  const side = judge(kind, k);
  const grp = side === "관공서 쪽" ? "gov" : side === "아파트 쪽" ? "apt" : n("apt", kind, k) >= n("gov", kind, k) ? "apt" : "gov";
  return (C[grp][kind].get(k)?.ex ?? []).join(", ");
};
const judgeTxt = (kind, k) => {
  const j = judge(kind, k);
  return (j === "아파트 쪽" || j === "관공서 쪽") && !usable(kind, k) ? `${j} (짧거나 지명 성격이라 분류에 안 씀)` : j;
};
const shown = (kind) => (kind === "end" ? (k) => "~" + k : (k) => k);
const table = (rows, kind) =>
  [
    "| 순위 | 특징 | 아파트에서 나온 수 | 관공서·공공기관에서 나온 수 | 판단 | 예시 3개 |",
    "|---:|---|---:|---:|---|---|",
    ...rows.map((k, i) => `| ${i + 1} | ${shown(kind)(k)} | ${n("apt", kind, k).toLocaleString()} | ${n("gov", kind, k).toLocaleString()} | ${judgeTxt(kind, k)} | ${ex(kind, k)} |`),
  ].join("\n");
const sub = (grp, kind, k) => (C[grp][kind].get(k)?.n ?? 0).toLocaleString();
const govTable = (kind) =>
  [
    "| 순위 | 특징 | 관공서(기관코드) | 공공기관(알리오) | 아파트 | 판단 |",
    "|---:|---|---:|---:|---:|---|",
    ...top("gov", kind)
      .slice(0, 20)
      .map((k, i) => `| ${i + 1} | ${shown(kind)(k)} | ${sub("org", kind, k)} | ${sub("alio", kind, k)} | ${n("apt", kind, k).toLocaleString()} | ${judgeTxt(kind, k)} |`),
  ].join("\n");

const md = `# 이름 특징 분석 (수신처 자동 분류 근거)

자동 생성 문서입니다. 손으로 고치지 말고 \`node lib/weather/data/build/gen-ref.mjs\` 로 다시 만듭니다.
원본 목록과 버전은 [README.md](README.md)에 있습니다.

## 1. 집단과 세는 방법

| 집단 | 원본 | 센 이름 수 |
|---|---|---:|
| 아파트 | K-apt 단지명 (단지코드 기준 ${complexes.size.toLocaleString()}곳) | ${N.apt.toLocaleString()} |
| 관공서 | 기관코드 현존 ${orgNow.toLocaleString()}곳 중 아래 기준으로 남긴 ${orgKept.length.toLocaleString()}곳의 최하위기관명 | ${G.org.length.toLocaleString()} |
| 공공기관 | 알리오 기관명 (${alioNames.length}곳) | ${G.alio.length.toLocaleString()} |
| 관공서·공공기관 합계 | 위 두 집단 (겹치는 이름은 하나로) | ${N.gov.toLocaleString()} |

- **이름 정리:** 괄호 안 내용, 공백, 아파트 관리 주체를 뜻하는 말(입주자대표회의·관리사무소·관리소·아파트 등)을 빼고 같은 이름은 한 번만 셉니다. 숫자는 \`n\`으로 바꿉니다(3단지 → n단지).
- **기관코드에서 뺀 것:** 폐지 기관, 학교·유치원·대학·금융기관, 행정조직의 부서(유형분류_중이 보조기관·보좌기관·기관장·제외기구·의회사무기구이거나 유형분류_소가 과·담당관·팀·계·실·국·관인 줄), 산하기관·위원회 등의 하위 조직(대표기관만 남김). 남긴 줄은 \`org/org_agency-names_261130.csv\`에 있습니다.
- **끝말:** 이름의 마지막 1~4글자. **낱말:** 이름 안의 2~6글자 조각 중 숫자와 지명(시·도, 시·군·구, 읍·면·동 이름)이 아닌 것. 더 긴 낱말에 거의 다(80% 이상) 들어 있는 짧은 조각은 뺍니다(예: '래미' → '래미안').
- **수:** 그 특징이 있는 이름의 수(같은 이름은 한 번).

**판단 기준** (집단 크기가 달라 비율로 비교)
- **아파트 쪽:** 아파트에서 ${MIN}곳 이상이고, 아파트 비율이 관공서·공공기관 비율의 ${STRONG}배 이상
- **관공서 쪽:** 관공서·공공기관에서 ${MIN}곳 이상이고, 그 비율이 아파트 비율의 ${STRONG}배 이상
- **구분력 낮음:** 두 집단 모두 ${MIN}곳 이상이고 비율 차이가 ${LOW}배 안쪽 → 판단에 쓰지 않음
- **약함:** 그 밖 → 판단에 쓰지 않음

분류 함수는 '아파트 쪽'·'관공서 쪽' 특징만 씁니다(규칙 3·5). 그중에서도 엉뚱한 이름에 걸리지 않도록 **끝말은 2글자 이상**(동·읍·면·리·가·로·길로 끝나는 지명 끝말 제외), **낱말은 3글자 이상**(시·도 이름이 들어간 것 제외)만 씁니다. 개수: 관공서 쪽 끝말 ${strong("end", "관공서 쪽").length} · 낱말 ${strong("word", "관공서 쪽").length}, 아파트 쪽 끝말 ${strong("end", "아파트 쪽").length} · 낱말 ${strong("word", "아파트 쪽").length}.

## 2. 아파트 — 자주 나오는 끝말 (상위 ${TOP})

${table(top("apt", "end"), "end")}

## 3. 아파트 — 자주 나오는 낱말 (브랜드명 포함, 상위 ${TOP})

${table(top("apt", "word"), "word")}

## 4. 관공서·공공기관 — 자주 나오는 끝말 (상위 ${TOP})

${table(top("gov", "end"), "end")}

## 5. 관공서·공공기관 — 자주 나오는 낱말 (상위 ${TOP})

${table(top("gov", "word"), "word")}

## 6. 관공서와 공공기관 나눠 보기 (상위 20)

**끝말**

${govTable("end")}

**낱말**

${govTable("word")}

## 7. 구분력 낮음 (두 집단에 모두 자주 나옴 · 판단에 쓰지 않음)

${lowAll.join(", ") || "없음"}
`;
writeFileSync("docs/ref/naming-patterns.md", md);

console.log(`아파트 ${N.apt} · 관공서 ${G.org.length} · 공공기관 ${G.alio.length} · 합계(관공서·공공기관) ${N.gov}`);
console.log(`기관코드: 전체 ${orgAll} · 현존 ${orgNow} · 남김 ${orgKept.length}`);
console.log(`관공서 쪽 끝말 ${strong("end", "관공서 쪽").length} · 낱말 ${strong("word", "관공서 쪽").length} / 아파트 쪽 끝말 ${strong("end", "아파트 쪽").length} · 낱말 ${strong("word", "아파트 쪽").length} / 구분력 낮음 ${lowAll.length}`);
console.log(`GOV_CONTAINS ${govContains.length}`);
