// 시험(dry-run): 추가 품목 해외 검색 이름 자동 찾기(overseas-name-lookup.ts)를 CAS 몇 개와 기본 28종에 돌려 본다. DB 에 쓰지 않는다.
// 실행(프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/try-overseas-names.mjs" [--cas=7722-84-1,64-19-7] [--base28]
// - --cas: 그 CAS 들을 하나씩 조회(검색 1번 + 이름표 1번). 한국환경공단 영문명은 REGULATION_DATA_GO_KR_KEY 가 있으면 받아 영어 다른 이름에 쓴다.
// - --base28: 기본 28종을 같은 함수로 조회(검색 28번 + 이름표 묶음 1번)해 overseas-names.ts 와 다른 언어 칸을 센다(고치지 않음).
// 요청 규칙은 Wikidata 어댑터(_adapters/wikidata/real.ts): 하나씩 1초 간격, maxlag=5.

import "./ts-hooks.mjs";

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const casList = (arg("cas") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const base28 = process.argv.includes("--base28");

const { getWikidataAdapter } = await import("../_adapters/wikidata/index.ts");
const { lookupOverseasNames, fromEntity, viSpellings } = await import("./overseas-name-lookup.ts");
const { OVERSEAS_NAMES, VI_ALT } = await import("./overseas-names.ts");
const { REGULATION_ITEMS } = await import("./items.ts");
const { getKecoChemicalsAdapter } = await import("../_adapters/keco-chemicals/index.ts");

const wd = getWikidataAdapter();
const keco = getKecoChemicalsAdapter();
const t0 = Date.now();

async function kecoNames(cas) {
  if (keco.source !== "real") return [];
  try {
    const r = await keco.lookupByCas(cas);
    return r.substances.map((s) => s.nameEng).filter(Boolean);
  } catch {
    return [];
  }
}

const show = (r) =>
  [
    `상태 ${r.status}`,
    `근거 ${r.source || "-"}`,
    `en ${r.en || "-"}${r.enAlt.length ? ` (+ ${r.enAlt.join(" / ")})` : ""}`,
    `zh ${r.zh || "-"}`,
    `ja ${r.ja || "-"}`,
    `vi ${r.vi || "-"}${r.viAlt.length ? ` (+ ${r.viAlt.join(" / ")})` : ""}`,
    `de ${r.de || "-"}`,
    `sv ${r.sv || "-"}`,
    r.error ? `오류 ${r.error}` : "",
  ]
    .filter(Boolean)
    .join("\n    ");

for (const cas of casList) {
  const k = await kecoNames(cas);
  const r = await lookupOverseasNames(wd, cas, k);
  const base = REGULATION_ITEMS.find((it) => it.cas === cas);
  console.log(`== CAS ${cas}${base ? ` (기본 ${base.no}. ${base.nameKo})` : ""} 한국환경공단 영문명: ${k.join(" ; ") || "-"}`);
  console.log(`    ${show(r)}`);
  if (base) {
    const o = OVERSEAS_NAMES[base.no];
    console.log(`    기본 28종 파일: en ${o.en || "-"} | zh ${o.zh || "-"} | ja ${o.ja || "-"} | vi ${o.vi || "-"} | de ${o.de || "-"} | sv ${o.sv || "-"}${VI_ALT[base.no] ? ` | VI_ALT ${VI_ALT[base.no].join(" / ")}` : ""}`);
  }
}

if (base28) {
  console.log("");
  console.log("== 기본 28종 비교 (Wikidata 지금 값 vs overseas-names.ts)");
  const found = [];
  for (const it of REGULATION_ITEMS) {
    let qids = [];
    let err = "";
    try {
      qids = await wd.findByCas(it.cas);
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
    found.push({ it, qids, err });
  }
  const single = found.filter((f) => f.qids.length === 1);
  const entities = new Map();
  for (let i = 0; i < single.length; i += 50) {
    try {
      for (const e of await wd.getEntities(single.slice(i, i + 50).map((f) => f.qids[0]))) entities.set(e.qid, e);
    } catch (e) {
      console.log(`이름표 묶음 조회 실패: ${e instanceof Error ? e.message : e}. 비교를 멈춥니다.`);
      process.exit(1);
    }
  }
  const LANGS = ["en", "zh", "ja", "vi", "de", "sv"];
  let diffCells = 0;
  const diffRows = [];
  let viAltMatch = 0, viAltOnlyFile = 0, viAltOnlyAuto = 0;
  for (const { it, qids, err } of found) {
    const o = OVERSEAS_NAMES[it.no];
    const n = qids.length === 1 && entities.get(qids[0]) ? fromEntity(entities.get(qids[0]), []) : { en: "", zh: "", ja: "", vi: "", de: "", sv: "", enAlt: [], viAlt: [] };
    const diffs = LANGS.filter((l) => (o?.[l] ?? "") !== n[l]).map((l) => `${l}: 파일 "${o?.[l] ?? ""}" / 지금 "${n[l]}"`);
    diffCells += diffs.length;
    const status = err ? `조회 실패(${err})` : qids.length === 1 ? qids[0] : qids.length === 0 ? "항목 없음" : `항목 ${qids.length}개`;
    if (diffs.length) diffRows.push(`  ${String(it.no).padStart(2)}. ${it.nameKo} [${status}] ${diffs.join(" ; ")}`);
    // 베트남어 다른 표기: 자동 규칙 vs VI_ALT(사람이 정한 것)
    const auto = o?.vi ? viSpellings(o.vi) : [];
    const file = VI_ALT[it.no] ?? [];
    const norm = (s) => s.toLowerCase();
    for (const a of auto) {
      if (file.map(norm).includes(norm(a))) viAltMatch++;
      else viAltOnlyAuto++;
    }
    for (const f of file) if (!auto.map(norm).includes(norm(f))) viAltOnlyFile++;
    if (auto.length || file.length) console.log(`  vi ${it.no}. ${o?.vi}: 자동 [${auto.join(" / ") || "-"}] / VI_ALT [${file.join(" / ") || "-"}]`);
  }
  console.log("");
  console.log(`다른 칸 ${diffCells}개 (28품목 × 6언어 = 168칸 중), 다른 품목 ${diffRows.length}개`);
  for (const r of diffRows) console.log(r);
  console.log(`베트남어 다른 표기: 자동 규칙과 VI_ALT 가 같은 것 ${viAltMatch}개, 자동에만 ${viAltOnlyAuto}개, VI_ALT 에만 ${viAltOnlyFile}개`);
}
console.log("");
console.log(`Wikidata 요청 ${wd.calls}번, ${((Date.now() - t0) / 1000).toFixed(1)}초. DB 에 쓰지 않았습니다.`);
