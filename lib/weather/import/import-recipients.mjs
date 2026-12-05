// 견적 접수 엑셀(private/) → 수신처 목록 (1~4단계) → Supabase weather_recipients.
// 로컬에서만 실행한다. 키는 .env.local 의 SUPABASE_SECRET_KEY 를 쓴다(화면에 출력하지 않음).
//
//   node lib/weather/import/import-recipients.mjs                 미리보기: 결과 요약 + 직원 확인용 엑셀만 만든다 (DB에 쓰지 않음)
//   node lib/weather/import/import-recipients.mjs --apply         DB에 넣는다
//   node lib/weather/import/import-recipients.mjs --file private/orders_261201.xlsx
//
// - 원본 엑셀은 읽기만 한다. 결과 엑셀은 private/recipients_review_YYMMDD.xlsx (GitHub에 올라가지 않음)
// - 직원이 화면에서 바꾼 분류(수동)·지역(수동)·고른 번호·수신거부는 다시 실행해도 그대로 둔다.
// - 콘솔에는 개수만 출력한다(실제 고객 이름·번호를 출력하지 않음).
import "./ts-hooks.mjs";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const ROOT = process.cwd();
const req = createRequire(path.join(ROOT, "package.json"));
const ExcelJS = req("exceljs");
const { mergeRows, parseDate, importId, SIDO_SHORT } = await import("../recipient-import.ts");
const { classifyRecipient, TYPE_NAME } = await import("../classify.ts");

/* ───────── 인자 ───────── */
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const fileArg = args.includes("--file") ? args[args.indexOf("--file") + 1] : null;
const PRIVATE = path.join(ROOT, "private");
function latestOrders() {
  if (!existsSync(PRIVATE)) return null;
  const f = readdirSync(PRIVATE).filter((n) => /^orders_\d{6}\.xlsx$/.test(n)).sort().at(-1);
  return f ? path.join(PRIVATE, f) : null;
}
const FILE = fileArg ? path.resolve(fileArg) : latestOrders();
if (!FILE || !existsSync(FILE)) {
  console.error("견적 접수 엑셀이 없습니다. private/orders_YYMMDD.xlsx 로 넣어 주세요.");
  process.exit(1);
}
if (!path.resolve(FILE).startsWith(PRIVATE + path.sep)) {
  console.error("실제 고객 자료는 private/ 폴더 안의 파일만 읽습니다.");
  process.exit(1);
}

/* ───────── 1. 엑셀 읽기 ('접수내역' 시트, 3번째 줄 머리글) ───────── */
const text = (c) => {
  const v = c?.value;
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((x) => x.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
  }
  return String(v);
};
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(FILE);
const ws = wb.getWorksheet("접수내역");
if (!ws) {
  console.error("'접수내역' 시트가 없습니다.");
  process.exit(1);
}
const hdr = ws.getRow(3).values.map((v) => String(v ?? "").replace(/\s+/g, " ").trim());
const COL = { date: "접수일", name: "아파트명", office: "사무실번호", fax: "팩스", addr: "주소(도-시-구)", detail: "상세주소" };
for (const [k, n] of Object.entries(COL)) {
  COL[k] = hdr.indexOf(n);
  if (COL[k] < 0) {
    console.error(`머리글 '${n}'이 3번째 줄에 없습니다.`);
    process.exit(1);
  }
}
const rows = [];
ws.eachRow((r, i) => {
  if (i <= 3) return;
  const g = (k) => text(r.getCell(COL[k]));
  const o = { rowNo: i, date: parseDate(g("date")), name: String(g("name")).trim(), office: String(g("office")), fax: String(g("fax")), addr: String(g("addr")), detail: String(g("detail")) };
  if (o.name || o.fax || o.office) rows.push(o);
});
const noName = rows.filter((r) => !r.name).length;

/* ───────── 2~4. 정리 · 합치기 · 분류 ───────── */
// 직원이 지운 수신처: private/recipients_exclude.txt 에 이름을 한 줄에 하나씩 적으면 다시 가져오지 않는다 (띄어쓰기 무시, # 은 설명)
const EXCLUDE_FILE = path.join(PRIVATE, "recipients_exclude.txt");
const sq = (s) => s.replace(/\s+/g, "");
const exclude = new Set(
  existsSync(EXCLUDE_FILE)
    ? readFileSync(EXCLUDE_FILE, "utf8").split(/\r?\n/).map((l) => sq(l.replace(/#.*/, ""))).filter(Boolean)
    : [],
);
const mergedAll = mergeRows(rows);
const merged = mergedAll
  .filter((m) => !exclude.has(sq(m.name)))
  .map((m) => ({ ...m, id: importId(m.mergeKey), cls: classifyRecipient(m.name, [m.region.sido, m.region.sigungu, m.detailAddress].filter(Boolean).join(" ")) }));
const excluded = mergedAll.length - merged.length;

/* ───────── DB: 기존 값(수동 변경) 읽기 ───────── */
let db = null;
const existing = new Map();
try {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
} catch {
  /* .env.local 이 없으면 DB 없이 미리보기만 */
}
if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) {
  const { createClient } = req("@supabase/supabase-js");
  db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("weather_recipients").select("*").eq("is_sample", false).range(from, from + 999);
    if (error) {
      console.error("DB 읽기 실패:", error.message);
      process.exit(1);
    }
    for (const r of data) existing.set(r.merge_key ?? r.id, r);
    if (data.length < 1000) break;
  }
} else if (APPLY) {
  console.error(".env.local 에 NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SECRET_KEY 가 있어야 DB에 넣을 수 있습니다.");
  process.exit(1);
}

const now = new Date().toISOString();
let keptType = 0,
  keptRegion = 0,
  keptPick = 0;
const keepExtra = (fromExcel, before) => [...fromExcel, ...(before ?? []).filter((n) => !fromExcel.includes(n))];
const out = merged.map((m) => {
  const ex = existing.get(m.mergeKey);
  const manualType = ex?.type_source === "manual";
  const manualRegion = ex?.region_source === "manual";
  // 거래처 목록 '수정'으로 직원이 고친 칸은 엑셀 값으로 덮어쓰지 않는다
  const kept = new Set(ex?.manual_fields ?? []);
  if (manualType) keptType++;
  if (manualRegion) keptRegion++;
  if (ex?.fax_selected || ex?.office_selected) keptPick++;
  const reg = m.region;
  return {
    id: ex?.id ?? m.id,
    merge_key: m.mergeKey,
    is_sample: false,
    name: kept.has("name") ? ex.name : m.name,
    manual_fields: [...kept],
    kind: manualType ? ex.kind : m.cls.type,
    type_source: manualType ? "manual" : "auto",
    type_reason: manualType ? ex.type_reason : m.cls.reason,
    ...(manualRegion
      ? { region_key: ex.region_key, sido: ex.sido, sigungu: ex.sigungu, area_code: ex.area_code, nx: ex.nx, ny: ex.ny, region_status: ex.region_status, region_source: "manual", region_note: ex.region_note }
      : { region_key: reg.regionKey, sido: reg.sido, sigungu: reg.sigungu, area_code: reg.areaCode, nx: reg.nx, ny: reg.ny, region_status: reg.status, region_source: "auto", region_note: reg.note }),
    detail_address: kept.has("detail_address") ? ex.detail_address : m.detailAddress,
    prev_addresses: m.prevAddresses,
    fax: kept.has("fax") ? ex.fax : (m.faxCandidates[0] ?? null),
    // 직원이 더한 번호 후보(엑셀에 없는 번호)는 지우지 않고 뒤에 붙인다. 직원이 직접 고친 번호 칸은 그대로 둔다
    fax_candidates: kept.has("fax") ? (ex.fax_candidates ?? []) : keepExtra(m.faxCandidates, ex?.fax_candidates),
    fax_selected: ex?.fax_selected ?? null,
    office_candidates: kept.has("office") ? (ex.office_candidates ?? []) : keepExtra(m.officeCandidates, ex?.office_candidates),
    office_selected: ex?.office_selected ?? null,
    last_order_date: m.lastOrderDate,
    note: m.notes.join(" / ") || null,
    mobile: ex?.mobile ?? null, // 엑셀에는 휴대전화 칸이 없다: 직원이 넣은 번호를 지킨다
    email: ex?.email ?? null, // 엑셀에는 이메일 칸이 없다: 직원이 넣은 주소를 지킨다
    consent: true,
    updated_at: now,
    updated_by: "가져오기",
  };
});

/* ───────── 확인 필요 사유 ───────── */
const reasons = (r) => {
  const a = [];
  if (r.type_source === "auto" && /^규칙 7/.test(r.type_reason ?? "")) a.push("분류 확인");
  if ((r.fax_candidates.length > 1 && !r.fax_selected) || (r.office_candidates.length > 1 && !r.office_selected)) a.push("번호 확인");
  if (r.region_status === "check") a.push(`지역 확인 필요${r.region_note ? ` (${r.region_note})` : ""}`);
  if (r.region_status === "unknown") a.push("지역 미정");
  if (!r.fax_selected && !r.fax) a.push("팩스 없음");
  return a;
};

/* ───────── 직원 확인용 엑셀 ───────── */
const ymd = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()).replace(/-/g, "").slice(2);
const REVIEW = path.join(PRIVATE, `recipients_review_${ymd}.xlsx`);
const rv = new ExcelJS.Workbook();
const sh = rv.addWorksheet("수신처 확인");
sh.columns = [
  { header: "아파트명", key: "name", width: 34 },
  { header: "시·도", key: "sido", width: 8 },
  { header: "시·군·구", key: "sigungu", width: 16 },
  { header: "분류", key: "type", width: 14 },
  { header: "판단 근거", key: "reason", width: 30 },
  { header: "팩스 후보", key: "fax", width: 30 },
  { header: "사무실번호 후보", key: "office", width: 30 },
  { header: "최근 거래일", key: "last", width: 12 },
  { header: "확인 필요 사유", key: "why", width: 40 },
];
const review = out
  .map((r) => ({ r, why: reasons(r) }))
  .sort((a, b) => {
    const pri = (x) => (x.why.some((w) => /^(분류 확인|번호 확인|지역)/.test(w)) ? 0 : 1);
    return pri(a) - pri(b) || (b.r.last_order_date ?? "").localeCompare(a.r.last_order_date ?? "");
  });
for (const { r, why } of review)
  sh.addRow({
    name: r.name,
    sido: r.region_key ? SIDO_SHORT[r.region_key] : "",
    sigungu: r.sigungu ?? "",
    type: TYPE_NAME[r.kind] + (r.type_source === "manual" ? " (수동)" : ""),
    reason: r.type_reason ?? "",
    fax: r.fax_candidates.join(", "),
    office: r.office_candidates.join(", "),
    last: r.last_order_date ?? "",
    why: why.join(" · "),
  });
sh.getRow(1).font = { bold: true };
sh.views = [{ state: "frozen", ySplit: 1 }];
await rv.xlsx.writeFile(REVIEW);

/* ───────── 요약 (개수만) ───────── */
const cnt = (f) => out.filter(f).length;
const has = (w) => (r) => reasons(r).some((x) => x.startsWith(w));
console.log(`\n[수신처 가져오기] ${APPLY ? "DB 반영" : "미리보기 (DB에 쓰지 않음)"}`);
console.log(`  읽은 줄: ${rows.length} (이름 빈 줄 ${noName}줄은 뺌) → 합친 뒤 수신처: ${out.length}곳${excluded ? ` (지운 수신처 목록으로 ${excluded}곳 뺌)` : ""}`);
console.log(`  분류: 아파트 ${cnt((r) => r.kind === "apt")} · 관공서·공공기관 ${cnt((r) => r.kind === "gov")} · 기타 ${cnt((r) => r.kind === "etc")}`);
const byRule = {};
for (const m of merged) byRule[m.cls.rule] = (byRule[m.cls.rule] ?? 0) + 1;
console.log(`  규칙별(자동): ${Object.entries(byRule).map(([k, v]) => `규칙${k} ${v}`).join(" · ")}`);
console.log(`  확인 필요: 분류 확인 ${cnt(has("분류 확인"))} · 번호 확인 ${cnt(has("번호 확인"))} · 지역 확인 필요 ${cnt(has("지역 확인 필요"))} · 지역 미정 ${cnt(has("지역 미정"))} · 팩스 없음 ${cnt(has("팩스 없음"))}`);
console.log(`  여러 줄을 합친 곳: ${merged.filter((m) => m.rows > 1).length}곳 · 팩스 후보 2개 이상 ${cnt((r) => r.fax_candidates.length > 1)} · 사무실번호 후보 2개 이상 ${cnt((r) => r.office_candidates.length > 1)} · 이전 주소 있음 ${cnt((r) => r.prev_addresses.length > 0)}`);
console.log(`  DB 기존 실제 수신처: ${existing.size}곳 · 그대로 둔 수동 분류 ${keptType} · 수동 지역 ${keptRegion} · 직원이 고른 번호 ${keptPick}`);
console.log(`  직원 확인용 엑셀: private/${path.basename(REVIEW)}`);

if (!APPLY) {
  console.log("\n  DB에 넣으려면 --apply 를 붙여 다시 실행하세요.\n");
  process.exit(0);
}
for (let i = 0; i < out.length; i += 500) {
  const { error } = await db.from("weather_recipients").upsert(out.slice(i, i + 500), { onConflict: "id" });
  if (error) {
    console.error("DB 쓰기 실패:", error.message);
    process.exit(1);
  }
}
console.log(`\n  DB 반영 끝: ${out.length}곳 (새로 ${out.filter((r) => !existing.has(r.merge_key)).length} · 갱신 ${out.filter((r) => existing.has(r.merge_key)).length})\n`);
