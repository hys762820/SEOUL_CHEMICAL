// 베트남 국가 법률 DB(vbpl.vn) 보조 확인 실행(2026-12-10, 12단계). 로직은 vn-vbpl.ts, 화면 읽기는 _adapters/overseas/vn-vbpl/.
// 06:30 해외 확인(overseas-check.ts)이 같은 함수를 부른다. 이 파일은 손으로 돌리는 dry-run·첫 기준 저장용.
//
// 실행 (한 줄, 프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/run-vn-vbpl.mjs" [옵션]
// 옵션:
//   (옵션 없음)           매일: 사이트맵(색인 1 + 중앙 2) + 상세(새 짝·lastmod 바뀜·처음 확인). 기본은 dry-run(표는 읽기만).
//   --weekly              주 1회 전체 확인처럼(짝지은 문서 전체 상세).
//   --sample-dir=<폴더>    사이트 대신 받아 둔 화면으로(sm1.xml, sm2.xml …, d-*.html). 요청 0번.
//   --write               표에 쓰고 collection_runs 에 기록(허락 뒤에만).

import "./ts-hooks.mjs";
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const valueOf = (name) => argv.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1);
const write = has("--write");
const sampleDir = valueOf("--sample-dir");
if (write && sampleDir) {
  console.error("--write 는 --sample-dir 과 같이 쓰지 않습니다.");
  process.exit(2);
}

const { createVbplReal, createVbplSample } = await import("../_adapters/overseas/vn-vbpl/index.ts");
const V = await import("./vn-vbpl.ts");
const hasDb = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
if (!hasDb) {
  console.error("DB 설정이 없어 우리 문서를 읽을 수 없습니다.");
  process.exit(2);
}
const db = (await import("@/lib/supabase/admin")).createSupabaseAdminClient();

let adapter;
if (sampleDir) {
  const read = (f) => fs.readFileSync(path.join(sampleDir, f), "utf8");
  const sitemaps = fs.readdirSync(sampleDir).filter((f) => /^sm[12]\.xml$/.test(f)).sort().map(read);
  const details = {};
  for (const f of fs.readdirSync(sampleDir).filter((x) => /^d-.*\.html$/.test(x))) {
    const html = read(f);
    const canon = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    if (canon) details[canon] = html;
  }
  adapter = createVbplSample({ sitemaps, details });
} else adapter = createVbplReal();

const { recordCollectionRun } = write ? await import("@/lib/shared/collection-runs") : { recordCollectionRun: null };
console.log(`== 베트남 국가 법률 DB(vbpl.vn) (${sampleDir ? "받아 둔 화면" : "실제 사이트"}, ${write ? "표에 씀" : "dry-run: DB 에 쓰지 않음"})`);
const r = await V.runVbplCheck({
  db,
  adapter,
  dryRun: !write,
  weekly: has("--weekly") ? true : undefined,
  log: (l) => console.log(`  ${l}`),
  record: recordCollectionRun ? (x) => recordCollectionRun({ source: V.VBPL_RUN_SOURCE, ...x }) : undefined,
});
const p = r.plan;
if (p) {
  for (const k of r.picks) console.log(`    상세 | ${k.why} | ${k.url.split("/").pop().slice(0, 90)}`);
  for (const l of p.links) {
    const was = l.id ? "고침" : "새 줄";
    console.log(
      `    짝 표 ${was} | ${l.doc_no} | ${l.vbpl_url ? `vbpl ${l.vbpl_id}` : "못 짝지음"} | ${l.vbpl_url ? V.vbplStatusText(l.eff_status) : "-"} | 시행일 ${l.eff_from ?? "-"} | lastmod ${l.sitemap_lastmod ?? "-"} | 통합본 ${l.vbhn_no ?? "-"}`,
    );
  }
  for (const a of p.alerts) console.log(`    알림 줄 | ${a.doc_type} | ${a.title.slice(0, 70)} | ${a.matched_terms.at(-1)}`);
  for (const f of p.fills) console.log(`    시행일 채움 | ${f.docNo} → ${f.effectiveOn}`);
  for (const q of p.quiet) console.log(`    기록만 | ${q.docNo} | ${q.field} ${q.from ?? "-"} → ${q.to ?? "-"}`);
  for (const x of p.problems) console.log(`    확인 필요 | ${x.docNo} | ${x.why}`);
}
for (const e of r.errors) console.log(`  실패: ${e}`);
console.log(write ? "  표에 저장했습니다." : "  dry-run 이라 표와 collection_runs 에 쓰지 않았습니다.");
if (r.errors.length) process.exitCode = 1;
