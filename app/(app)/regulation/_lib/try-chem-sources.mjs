// 시험 실행: 과망간산칼륨(7722-64-7) 1개로 A·B·C 세 API를 불러 핵심 값을 보여주고,
// 응답 원본을 저장소 밖 regulation-output/raw/ 에 API별 파일로 저장한다(키는 들어 있지 않다).
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/try-chem-sources.mjs"

import "./ts-hooks.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { getKecoChemicalsAdapter } = await import("../_adapters/keco-chemicals/index.ts");
const { getKoshaMsdsAdapter } = await import("../_adapters/kosha-msds/index.ts");
const { getNfaHazmatAdapter } = await import("../_adapters/nfa-hazmat/index.ts");

const CAS = "7722-64-7"; // 과망간산칼륨
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const rawDir = path.resolve(repoRoot, "..", "regulation-output", "raw");

const A = getKecoChemicalsAdapter();
const B = getKoshaMsdsAdapter();
const C = getNfaHazmatAdapter();
const real = A.source === "real";
console.log(real ? "[실제 API]" : "[샘플] REGULATION_DATA_GO_KR_KEY 없음");
console.log(`물질: 과망간산칼륨 (CAS ${CAS})`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const saved = [];
async function saveRaw(prefix, raw) {
  if (raw.length === 0) return;
  await mkdir(rawDir, { recursive: true });
  for (const [i, r] of raw.entries()) {
    const ext = r.body.trimStart().startsWith("{") ? "json" : "xml";
    const name = `${prefix}_${CAS}_${i + 1}_${r.label.replace(/[^\w-]+/g, "_")}.${ext}`;
    await writeFile(path.join(rawDir, name), r.body, "utf8");
    saved.push(`${name}  ← ${r.maskedUrl}`);
  }
}
let failed = 0;
async function run(title, fn) {
  console.log(`\n== ${title}`);
  try {
    await fn();
  } catch (e) {
    failed++;
    console.log(`실패: ${e instanceof Error ? e.message : e}`);
  }
}

await run("A 한국환경공단_화학물질 정보", async () => {
  const r = await A.lookupByCas(CAS);
  await saveRaw("A_keco", r.raw);
  if (!r.found) return console.log("검색 결과 없음");
  for (const s of r.substances) {
    console.log(`물질ID ${s.substanceId} | ${s.nameKor || s.nameEng} | KE ${s.keNo}`);
    console.table(
      s.classifications.map((c) => ({
        분류: c.typeName,
        고유번호: c.uniqueNo,
        함량: c.content,
        예외: c.exception,
        고시: c.noticeInfo,
        고시일자: c.noticeDate,
      })),
    );
  }
});
await sleep(300);

await run("B 안전보건공단_MSDS", async () => {
  const r = await B.lookupByCas(CAS);
  await saveRaw("B_kosha", r.raw);
  if (!r.found) return console.log("검색 결과 없음");
  for (const c of r.chemicals) {
    console.log(`chemId ${c.chemId} | ${c.nameKor} | UN ${c.unNo} | KE ${c.keNo} | 갱신 ${c.lastDate}`);
    console.log("15. 법적 규제현황");
    for (const it of c.regulations) {
      if (it.detail) console.log(`  ${"  ".repeat(it.level - 1)}${it.name}: ${it.detail}`);
    }
    const hz = c.hazards.find((it) => it.code === "B02");
    console.log(`2. 유해성·위험성 분류: ${hz?.detail ?? "없음"}`);
  }
});
await sleep(300);

await run("C 소방청_국가 위험물 정보", async () => {
  const r = await C.lookupByCas(CAS);
  await saveRaw("C_nfa", r.raw);
  if (!r.found || !r.material) return console.log("검색 결과 없음");
  const m = r.material;
  console.log(`물질번호 ${m.chemicalNo} | ${m.nameKor} (${m.nameEng})`);
  console.log(`위험물안전관리법 품명: ${m.hazardClass || "없음"}`);
  console.log(`UN 번호: ${m.unNo || "없음"}`);
});

if (saved.length > 0) {
  console.log(`\n원본 저장: ${rawDir}`);
  for (const s of saved) console.log(`  ${s}`);
}
if (failed > 0) process.exitCode = 1;
