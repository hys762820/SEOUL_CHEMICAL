// HS부호·표준품명 목록 처음 1회 넣기(2026-12-09, 76단계). 기본은 dry-run(보기만), --write 일 때만 DB 에 넣는다.
// 넣는 곳: regulation_hs_list_versions(판) · regulation_hs_codes · regulation_hs_std_names(supabase/migrations/20261209023427_regulation_hs_list.sql).
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/seed-hs-list.mjs"            (보기만)
//   node --env-file=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/seed-hs-list.mjs" --write    (넣기)
// 옵션:
//   --hs=<파일>  --std=<파일>   원본 파일(xlsx 또는 CSV). 없으면 ../regulation-output/hs/hs_2026.csv · std_names_2026.csv,
//                               그것도 없으면 저장소 JSON(hs-codes-all.json · hs-std-names.json, 영문명·날짜 없음)
//   --hs-modified=YYYY-MM-DD  --std-modified=YYYY-MM-DD   원본 파일 수정일(없으면 저장소 JSON 에 적힌 값)
// 규칙:
//   - 적용종료일·만료일로 거르지 않는다(지금 판에 든 줄이 곧 쓸 목록).
//   - 판을 loading 으로 만들고 1,000줄씩 넣은 뒤 ready 로 바꾸고 regulation_hs_set_current 로 "지금 판"을 옮긴다. 중간에 실패하면 failed 로 남기고 지금 판은 그대로.
//   - 다시 돌려도 같다: 같은 파일 이름·같은 수정일의 ready 판이 이미 지금 판이면 "이미 들어 있음"으로 끝낸다.

import "./ts-hooks.mjs";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const write = args.includes("--write");
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const outDir = path.resolve(process.cwd(), "../regulation-output/hs");

const { readHsTable, parseHsCodes, parseStdNames } = await import("./hs-file-read.ts");
const { loadItemList } = await import("./item-list.ts");
const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const db = createSupabaseAdminClient();
const json = (name) => JSON.parse(readFileSync(path.join(here, name), "utf8"));
const okDay = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** 종류 하나 준비: 파일(있으면) 또는 저장소 JSON */
function prepare(kind) {
  const file = opt(kind === "hs_codes" ? "hs" : "std") ?? path.join(outDir, kind === "hs_codes" ? "hs_2026.csv" : "std_names_2026.csv");
  const modifiedArg = okDay(opt(kind === "hs_codes" ? "hs-modified" : "std-modified"));
  // 수정일: HS부호 전체 JSON 에는 값이 없어 같은 CSV 로 만든 hs-codes.json 의 값을 쓴다
  const jsonModified = kind === "hs_codes" ? json("hs-codes.json").sourceModified : json("hs-std-names.json").sourceModified;
  if (existsSync(file)) {
    const t = readHsTable(readFileSync(file));
    if (t.kind !== kind) throw new Error(`${path.basename(file)} 은(는) ${kind === "hs_codes" ? "HS부호" : "표준품명"} 파일이 아닙니다.`);
    const entries = kind === "hs_codes" ? parseHsCodes(t.rows) : parseStdNames(t.rows).entries;
    return { kind, from: `원본 ${t.format}`, sourceFile: path.basename(file), sourceModified: modifiedArg ?? jsonModified ?? null, entries };
  }
  if (kind === "hs_codes") {
    const j = json("hs-codes-all.json");
    const entries = j.rows.map((r) => ({ hs10: r[0], nameKo: r[1] ?? "", parent: r[2] ?? "", nameEn: "", startsOn: null, endsOn: null }));
    return { kind, from: "저장소 JSON(hs-codes-all.json)", sourceFile: j.source, sourceModified: modifiedArg ?? jsonModified ?? null, entries };
  }
  const j = json("hs-std-names.json");
  const entries = j.rows.map((r) => ({ hs10: r[0], nameKo: r[1] ?? "", nameEn: r[2] ?? "", startsOn: null, endsOn: null }));
  return { kind, from: "저장소 JSON(hs-std-names.json)", sourceFile: j.source, sourceModified: modifiedArg ?? jsonModified ?? null, entries };
}

const items = await loadItemList(db);
const ourCodes = [...new Set(items.flatMap((it) => it.hsk10.map((h) => h.code)))];
const preps = [prepare("hs_codes"), prepare("std_names")];
const jsonAll = new Set(json("hs-codes-all.json").rows.map((r) => r[0]));

console.log(write ? "[넣기] --write" : "[보기만] dry-run (--write 를 붙이면 넣습니다)");
for (const p of preps) {
  const codes = new Set(p.entries.map((e) => e.hs10));
  const ours = ourCodes.filter((c) => codes.has(c));
  console.log(`\n== ${p.kind === "hs_codes" ? "HS부호" : "표준품명"}: ${p.from} ${p.sourceFile}, 원본 수정일 ${p.sourceModified ?? "모름"}`);
  console.log(`   넣을 줄 ${p.entries.length} (서로 다른 HS 10자리 ${codes.size})`);
  console.log(`   우리 품목 HS 10자리 ${ourCodes.length}개 중 이 목록에 있는 것 ${ours.length}개`);
  if (p.kind === "hs_codes") {
    const onlyNew = [...codes].filter((c) => !jsonAll.has(c)).length;
    const onlyJson = [...jsonAll].filter((c) => !codes.has(c)).length;
    console.log(`   지금 JSON(hs-codes-all.json ${jsonAll.size}줄)과 번호 차이: 여기만 ${onlyNew} · JSON 에만 ${onlyJson}`);
  }
}
if (!write) process.exit(0);

// ---- 넣기 ----
const check = (r, what) => {
  if (r.error) throw new Error(`${what} 실패: ${r.error.message}`);
  return r.data;
};
for (const p of preps) {
  const label = p.kind === "hs_codes" ? "HS부호" : "표준품명";
  const cur = check(await db.from("regulation_hs_list_versions").select("id, source_file, source_modified, status").eq("kind", p.kind).eq("is_current", true).maybeSingle(), "지금 판 읽기");
  if (cur && cur.status === "ready" && cur.source_file === p.sourceFile && String(cur.source_modified ?? "") === String(p.sourceModified ?? "")) {
    console.log(`${label}: 이미 들어 있음(판 ${cur.id})`);
    continue;
  }
  const t0 = Date.now();
  const v = check(
    await db
      .from("regulation_hs_list_versions")
      .insert({ kind: p.kind, source_file: p.sourceFile, source_modified: p.sourceModified, row_count: 0, status: "loading", uploaded_by: "seed", note: `처음 넣기(${p.from})` })
      .select("id")
      .single(),
    "판 만들기",
  );
  try {
    const table = p.kind === "hs_codes" ? "regulation_hs_codes" : "regulation_hs_std_names";
    for (let i = 0; i < p.entries.length; i += 1000) {
      const rows = p.entries.slice(i, i + 1000).map((e) =>
        p.kind === "hs_codes"
          ? { version_id: v.id, hs10: e.hs10, name_ko: e.nameKo, parent_name: e.parent, name_en: e.nameEn, starts_on: e.startsOn, ends_on: e.endsOn }
          : { version_id: v.id, hs10: e.hs10, name_ko: e.nameKo, name_en: e.nameEn, starts_on: e.startsOn, ends_on: e.endsOn },
      );
      check(await db.from(table).insert(rows), `${label} ${i + 1}~${i + rows.length}줄 넣기`);
    }
    check(await db.from("regulation_hs_list_versions").update({ status: "ready", row_count: p.entries.length }).eq("id", v.id), "판 마치기");
    check(await db.rpc("regulation_hs_set_current", { p_version_id: v.id }), "지금 판 옮기기");
    console.log(`${label}: 판 ${v.id} 에 ${p.entries.length}줄 넣고 지금 판으로 옮김(${((Date.now() - t0) / 1000).toFixed(1)}초)`);
  } catch (e) {
    await db.from("regulation_hs_list_versions").update({ status: "failed", note: String(e instanceof Error ? e.message : e).slice(0, 300) }).eq("id", v.id);
    console.error(`${label}: 넣다가 멈춤(판 ${v.id} 는 failed, 지금 판은 그대로): ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
