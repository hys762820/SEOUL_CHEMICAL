// 통관포털 이용약관 제15·16조: 회사 사용은 관세청 사전 승낙 필요 → 쓰지 않음(2026-12-05, 40단계). 지우지 않고 어디서도 부르지 않는다.
// 시험: 관세청 UNI-PASS HS부호 조회(API018)로 우리 HS 10자리 코드(items.ts + 품목 설정의 지금 코드)를 한 번 조회하고,
// 지금 쓰는 HS부호 파일(hs-codes.json, 공공데이터포털 15049722에서 만든 것)과 한글품명을 나란히 비교한다.
// DB는 품목 설정을 읽기만 한다(쓰기 없음). 화면·매일 비교는 바꾸지 않는다. 결과는 저장소 밖 ../regulation-output/unipass_hs_test_YYYYMMDD.csv.
// 인증키(REGULATION_UNIPASS_HS_KEY)는 출력·파일에 남기지 않는다(주소는 crkyCn=***).
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/try-unipass-hs.mjs"

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { getUnipassHsAdapter } = await import("../_adapters/unipass-hs/index.ts");
const { collectRetries } = await import("../_adapters/data-go-kr/common.ts");
const { loadItemList } = await import("./item-list.ts");
const { activeCodes, loadItemSettings } = await import("./item-settings.ts");
const { HS_LIST_JSON: HS_LIST, hsIndex } = await import("./hs-codes.ts"); // 76단계: 예전 시험 도구라 저장소 JSON 그대로
const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");

const PAUSE_MS = 300;
const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));
const adapter = getUnipassHsAdapter();
console.log(adapter.source === "real" ? "[실제 API] UNI-PASS HS부호 조회(API018)" : "[샘플] REGULATION_UNIPASS_HS_KEY 없음");

// ---- 대상 코드: 품목마다 켜진 지금 코드(10단계 HS 코드 점검과 같은 목록), 겹치면 한 번 ----
const settings = await loadItemSettings(createSupabaseAdminClient());
const ITEMS = await loadItemList(createSupabaseAdminClient()); // 지금 품목 목록(기본 28종 + 추가 품목)
const byCode = new Map(); // code → ["15. 과망간산칼륨", …]
for (const item of ITEMS) {
  for (const code of activeCodes(item, settings.get(item.no))) {
    byCode.set(code, [...(byCode.get(code) ?? []), `${item.no}. ${item.nameKo}`]);
  }
}
const codes = [...byCode.keys()];
const fileIndex = hsIndex(HS_LIST);
console.log(`대상 코드 ${codes.length}개 / HS부호 파일 ${HS_LIST.source} (포털 수정일 ${HS_LIST.sourceModified}, ${HS_LIST.rows.length}줄)`);

// ---- 조회 ----
let calls = 0;
const failures = [];
const started = Date.now();
async function call(label, fn) {
  calls++;
  try {
    const { result, retries } = await collectRetries(fn);
    calls += retries.length;
    for (const r of retries) failures.push({ label, reason: `다시 시도 ${r.attempt}: ${r.reason}` });
    return result;
  } catch (e) {
    failures.push({ label, reason: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

const results = [];
for (const [i, code] of codes.entries()) {
  if (i > 0) await pause();
  process.stderr.write(`\r조회 ${i + 1}/${codes.length} ${code}`.padEnd(40));
  const r = await call(`hsSgn ${code}`, () => adapter.searchByCode(code));
  if (i === 0 && r) {
    console.log(`\n== 1. 첫 호출 응답 원문 (${r.raw.maskedUrl}, HTTP ${r.raw.status}) 앞 40줄`);
    console.log(r.raw.body.split(/\r?\n/).slice(0, 40).join("\n"));
  }
  results.push({ code, r });
}
process.stderr.write("\r".padEnd(40) + "\r");

// ---- 비교 ----
const squash = (s) => String(s ?? "").replace(/\s+/g, "");
const rows = results.map(({ code, r }, i) => {
  const apiRows = r && !r.notice ? r.rows.filter((x) => x.hsSgn === code) : [];
  const apiName = apiRows[0]?.korePrnm ?? "";
  const file = fileIndex.get(code);
  const apiHas = apiRows.length > 0;
  const fileHas = Boolean(file);
  const verdict = !r
    ? "조회 실패"
    : r.notice
      ? "API 안내(조회 못 함)"
      : apiHas && fileHas
      ? squash(apiName) === squash(file.nameKo)
        ? "둘 다 있음·품명 같음"
        : "둘 다 있음·품명 다름"
      : apiHas
        ? "API 에만 있음"
        : fileHas
          ? "파일에만 있음"
          : "둘 다 없음";
  const rates = apiRows.map((x) => `${x.txtpSgn}(${x.txrt})`).join(", ");
  return {
    no: i + 1,
    items: byCode.get(code).join(", "),
    code,
    total: r ? (r.total ?? "-") : "실패",
    apiName,
    fileName: file?.nameKo ?? "",
    verdict,
    rates,
    notice: r?.notice ?? "",
  };
});

console.log("\n== 2. 35개 표");
console.log("번호 | 품목 | HS 10자리 | API 건수 | API 한글품명 | 파일 한글품명 | 판단 | 세종부호(세율)");
for (const x of rows) {
  console.log(`${x.no} | ${x.items} | ${x.code} | ${x.total} | ${x.apiName || "-"} | ${x.fileName || "-"} | ${x.verdict} | ${x.rates || "-"}${x.notice ? ` | 안내: ${x.notice}` : ""}`);
}

console.log("\n== 3. 판단별 건수");
const counts = new Map();
for (const x of rows) counts.set(x.verdict, (counts.get(x.verdict) ?? 0) + 1);
for (const [k, v] of counts) console.log(`${k}: ${v}`);
const odd = rows.filter((x) => x.verdict !== "둘 다 있음·품명 같음");
console.log(`\n"둘 다 있음·품명 같음"이 아닌 것 ${odd.length}개:`);
for (const x of odd) {
  console.log(`- ${x.no} | ${x.items} | ${x.code} | ${x.verdict}`);
  console.log(`    API : ${x.apiName || "(없음)"}`);
  console.log(`    파일: ${x.fileName || "(없음)"}`);
}

// ---- 없는 코드 ----
await pause();
const none = await call("hsSgn 9999999999", () => adapter.searchByCode("9999999999"));
console.log("\n== 4. 없는 코드(9999999999) 응답 원문");
if (none) {
  console.log(`${none.raw.maskedUrl}, HTTP ${none.raw.status} / tCnt ${none.total ?? "(없음)"} / ntceInfo ${none.notice ? `"${none.notice}"` : "(비어 있음)"} / 결과 줄 ${none.rows.length}`);
  console.log(none.raw.body);
} else {
  console.log(`호출 실패: ${failures.at(-1)?.reason}`);
}

// ---- 물품명 검색 ----
await pause();
const byName = await call("prnm 과망간산칼륨", () => adapter.searchByName("과망간산칼륨", "1"));
console.log("\n== 5. 물품명 검색 prnm=과망간산칼륨, koenTp=1");
if (byName) {
  console.log(`${decodeURI(byName.raw.maskedUrl)}, HTTP ${byName.raw.status} / tCnt ${byName.total ?? "(없음)"} / ntceInfo ${byName.notice ? `"${byName.notice}"` : "(비어 있음)"}`);
  for (const x of byName.rows) console.log(`  ${x.hsSgn} | ${x.korePrnm} | ${x.englPrnm} | ${x.txtpSgn}(${x.txrt})`);
} else {
  console.log(`호출 실패: ${failures.at(-1)?.reason}`);
}

// ---- 호출 수·시간·실패 ----
console.log("\n== 6. 호출 수, 걸린 시간, 실패");
console.log(`호출 ${calls}번(다시 시도 포함), 걸린 시간 ${((Date.now() - started) / 1000).toFixed(1)}초, 실패·다시 시도 ${failures.length}건`);
for (const f of failures) console.log(`  ${f.label}: ${f.reason}`);

// ---- CSV (저장소 밖) ----
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const outDir = path.resolve(repoRoot, "..", "regulation-output");
fs.mkdirSync(outDir, { recursive: true });
const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()).replaceAll("-", "");
const csvPath = path.join(outDir, `unipass_hs_test_${ymd}.csv`);
const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const csv = [
  ["번호", "품목", "HS 10자리", "API 건수", "API 한글품명", "파일 한글품명", "판단", "세종부호(세율)", "ntceInfo"].map(q).join(","),
  ...rows.map((x) => [x.no, x.items, x.code, x.total, x.apiName, x.fileName, x.verdict, x.rates, x.notice].map(q).join(",")),
].join("\r\n");
fs.writeFileSync(csvPath, "﻿" + csv);
console.log(`\nCSV 저장: ${csvPath}`);
