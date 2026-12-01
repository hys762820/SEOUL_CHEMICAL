// HS부호 목록 갱신: 관세청_HS부호 CSV에서 우리 품목의 6자리 아래 10자리 코드만 뽑아 hs-codes.json으로 저장한다.
// 1년에 한 번(1월) 새 파일을 받아 실행한다. 방법은 regulation.md "HS부호 목록 갱신 방법" 참고.
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/update-hs-list.mjs" "../regulation-output/hs/hs_2026.csv"
// 옵션:
//   --all-only  전체 10자리 목록(hs-codes-all.json)만 만들고 hs-codes.json은 그대로 둔다.
//   --source-modified=YYYY-MM-DD  원본 파일의 포털 수정일을 직접 적는다. 없으면 지금 포털 메타데이터의 수정일을 쓴다
//                                (방금 받은 파일이라고 보고). 포털을 읽지 못하면 비워 둔다.
//
// CSV: 공공데이터포털 "관세청_HS부호"를 엑셀에서 "CSV UTF-8"로 저장한 것.
//   쓰는 열(열 이름으로 찾는다): HS부호(10자리), 한글품목명, 적용시작일자, 적용종료일자
// 뽑는 범위: items.ts 모든 후보 코드 "자신의" 앞 6자리 (예: 글리세린 1520000000 → 152000).
// 저장: { source, sourceModified, savedAt, rows: [{ code, nameKo, hs6 }] }  (공개 자료라 저장소에 둔다)

import "./ts-hooks.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "hs-codes.json");

const args = process.argv.slice(2);
const csvPath = args.find((a) => !a.startsWith("--"));
const sourceModifiedArg = args.find((a) => a.startsWith("--source-modified="))?.split("=")[1];
if (!csvPath) {
  console.error('CSV 파일 경로를 적어 주세요. 예: ... update-hs-list.mjs "../regulation-output/hs/hs_2026.csv"');
  process.exit(2);
}
if (sourceModifiedArg && !/^\d{4}-\d{2}-\d{2}$/.test(sourceModifiedArg)) {
  console.error("--source-modified 는 YYYY-MM-DD 형식이어야 합니다.");
  process.exit(2);
}

const { loadItemList } = await import("./item-list.ts");
const ITEMS = await loadItemList(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
    ? (await import("@/lib/supabase/admin")).createSupabaseAdminClient()
    : null,
); // 지금 품목 목록(기본 28종 + 추가 품목). DB 설정이 없으면 기본 28종

// ---- 1. CSV 읽기 (따옴표 안 쉼표·줄바꿈, "" 이스케이프 처리) ----
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ""));
}

const text = readFileSync(csvPath, "utf8").replace(/^﻿/, "");
const [header, ...data] = parseCsv(text);
const col = (name) => {
  const i = header.findIndex((h) => h.trim() === name);
  if (i < 0) {
    console.error(`CSV에 "${name}" 열이 없습니다. 열 이름: ${header.join(", ")}`);
    process.exit(1);
  }
  return i;
};
const C_CODE = col("HS부호");
const C_NAME = col("한글품목명");
const C_START = col("적용시작일자");
const C_END = col("적용종료일자");

// ---- 1-1. 전체 10자리 목록(hs-codes-all.json): 품목 추가의 "HS 6자리로 찾기"가 쓴다(그 6자리 아래 번호를 꺼내 UNI-PASS로 확인) ----
// [번호, 한글품목명, 8자리 상위 이름] 배열. 적용이 끝난 코드는 뺀다. 공개 자료라 저장소에 둔다.
{
  const todayAll = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const name8 = new Map();
  const all = new Map();
  for (const r of data) {
    const code = (r[C_CODE] ?? "").trim();
    const end = (r[C_END] ?? "").trim();
    if (end && end < todayAll) continue;
    if (/^\d{8}$/.test(code)) name8.set(code, (r[C_NAME] ?? "").trim());
    if (!/^\d{10}$/.test(code)) continue;
    const start = (r[C_START] ?? "").trim();
    const prev = all.get(code);
    if (!prev || start > prev.start) all.set(code, { name: (r[C_NAME] ?? "").trim(), start });
  }
  const rowsAll = [...all.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, v]) => [code, v.name, name8.get(code.slice(0, 8)) ?? ""]);
  const OUT_ALL = path.join(here, "hs-codes-all.json");
  writeFileSync(
    OUT_ALL,
    JSON.stringify({ source: path.basename(csvPath), savedAt: new Date().toISOString(), rows: rowsAll }) + "\n",
    "utf8",
  );
  console.log(`전체 10자리 목록: ${rowsAll.length}개 → ${path.relative(process.cwd(), OUT_ALL)}`);
  if (args.includes("--all-only")) process.exit(0);
}

// ---- 2. 우리 6자리 아래 10자리만 ----
const prefixes = [...new Set(ITEMS.flatMap((it) => it.hsk10.map((h) => h.code.slice(0, 6))))].sort();
const prefixSet = new Set(prefixes);
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());

const byCode = new Map();
let expired = 0;
for (const r of data) {
  const code = (r[C_CODE] ?? "").trim();
  if (!/^\d{10}$/.test(code) || !prefixSet.has(code.slice(0, 6))) continue;
  const start = (r[C_START] ?? "").trim();
  const end = (r[C_END] ?? "").trim();
  // 이미 끝난 코드는 뺀다(적용종료일자가 오늘보다 이전).
  if (end && end < today) {
    expired++;
    continue;
  }
  const prev = byCode.get(code);
  // 같은 코드가 여러 줄이면 적용 시작이 가장 늦은 줄을 쓴다.
  if (!prev || start > prev.start) byCode.set(code, { code, nameKo: (r[C_NAME] ?? "").trim(), hs6: code.slice(0, 6), start });
}
const rows = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code)).map(({ code, nameKo, hs6 }) => ({ code, nameKo, hs6 }));

console.log(`CSV: ${path.basename(csvPath)} (${data.length}줄, 열: HS부호=${C_CODE + 1}번째, 한글품목명=${C_NAME + 1}번째, 적용시작일자=${C_START + 1}번째, 적용종료일자=${C_END + 1}번째)`);
console.log(`뽑은 6자리: ${prefixes.length}개 (${prefixes.join(", ")})`);
console.log(`뽑은 10자리 코드: ${rows.length}개${expired ? ` (적용 끝난 코드 ${expired}개 뺌)` : ""}`);
for (const p of prefixes) if (!rows.some((r) => r.hs6 === p)) console.log(`  주의: ${p} 아래 10자리 코드가 CSV에 없습니다.`);

// ---- 3. items.ts 후보가 모두 있는지 ----
const codeSet = new Set(rows.map((r) => r.code));
const candidates = ITEMS.flatMap((it) => it.hsk10.map((h) => ({ no: it.no, nameKo: it.nameKo, code: h.code })));
const missingCandidates = candidates.filter((c) => !codeSet.has(c.code));
console.log(
  `items.ts 후보 ${candidates.length}개 중 목록에 있는 것 ${candidates.length - missingCandidates.length}개` +
    (missingCandidates.length ? `, 없는 것: ${missingCandidates.map((c) => `${c.no}. ${c.nameKo} ${c.code}`).join(", ")}` : " (모두 있음)"),
);

// ---- 4. 원본 파일의 포털 수정일 ----
let sourceModified = sourceModifiedArg ?? null;
if (!sourceModified) {
  try {
    const { getCatalogAdapter, HS_CODE_DATASET_ID } = await import("../_adapters/data-go-kr-catalog/index.ts");
    const info = await getCatalogAdapter().getDataset(HS_CODE_DATASET_ID);
    sourceModified = info.modified;
    console.log(`포털 "${info.name}" 수정일: ${info.modified} → 이 파일의 수정일로 저장 (다르면 --source-modified= 로 적어 주세요)`);
  } catch (e) {
    console.log(`주의: 포털 수정일을 읽지 못해 비워 둡니다 (${e instanceof Error ? e.message : e})`);
  }
}

// ---- 5. 이전 목록과 비교 ----
if (existsSync(OUT)) {
  const prev = JSON.parse(readFileSync(OUT, "utf8"));
  const prevSet = new Set(prev.rows.map((r) => r.code));
  const removed = prev.rows.filter((r) => !codeSet.has(r.code));
  const added = rows.filter((r) => !prevSet.has(r.code));
  console.log(`\n이전 목록(${prev.source}, 저장 ${prev.savedAt})과 비교: 없어진 코드 ${removed.length}개, 새 코드 ${added.length}개`);
  for (const r of removed) console.log(`  없어짐 ${r.code} ${r.nameKo}`);
  for (const r of added) console.log(`  새로 생김 ${r.code} ${r.nameKo}`);

  // 지금 쓰는 코드 = items.ts 후보 + 화면에서 바꾼 코드(설정 표). 설정 표를 못 읽으면 items.ts만 본다.
  const inUse = candidates.map((c) => ({ no: c.no, code: c.code }));
  try {
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const { data: settings, error } = await createSupabaseAdminClient()
      .from("regulation_item_settings")
      .select("item_no, code_slots");
    if (error) throw new Error(error.message);
    for (const s of settings ?? []) {
      for (const slot of s.code_slots ?? []) if (slot.enabled) inUse.push({ no: s.item_no, code: slot.code });
    }
  } catch (e) {
    console.log(`  (설정 표를 읽지 못해 items.ts 후보만 봅니다: ${e instanceof Error ? e.message : e})`);
  }
  const goneInUse = [...new Map(inUse.filter((u) => !codeSet.has(u.code)).map((u) => [`${u.no}|${u.code}`, u])).values()];
  console.log(
    `지금 쓰는 코드 중 없어진 것: ${goneInUse.length}개` +
      (goneInUse.length ? ` → ${goneInUse.map((u) => `${u.no}번 ${u.code}`).join(", ")} (화면에서 새 코드를 골라 주세요)` : ""),
  );
} else {
  console.log("\n이전 목록이 없어 비교하지 않습니다(처음 만듦).");
}

// ---- 6. 저장 (한 줄에 코드 하나씩: 바뀐 부분이 잘 보이게) ----
const meta = { source: path.basename(csvPath), sourceModified, savedAt: new Date().toISOString() };
const body =
  "{\n" +
  Object.entries(meta)
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join("\n") +
  '\n  "rows": [\n' +
  rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n") +
  "\n  ]\n}\n";
writeFileSync(OUT, body, "utf8");
console.log(`\n저장: ${path.relative(process.cwd(), OUT)} (${rows.length}개)`);
if (missingCandidates.length > 0) process.exitCode = 1;
