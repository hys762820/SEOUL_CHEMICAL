// supabase/seeds/weather.sql 만들기. 사용(저장소 맨 위에서): node lib/weather/data/build/gen-seed.mjs .
// 가명 샘플만 만든다(아파트 A-0001 · 관공서 G-001 · 기타 E-001 · 가짜 번호). 실제 고객 자료는 쓰지 않는다.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2];
const imp = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { AREAS } = await imp("lib/weather/data/areas.ts");
const { makeSampleRecipients } = await imp("lib/weather/sample-recipients.ts");

const R = makeSampleRecipients(AREAS);
const q = (v) =>
  v === null || v === undefined
    ? "null"
    : Array.isArray(v)
      ? `array[${v.map(q).join(", ")}]::text[]`
      : typeof v === "number" || typeof v === "boolean"
        ? String(v)
        : `'${String(v).replace(/'/g, "''")}'`;
const orNull = (v) => (v === "" ? null : v);
const rows = R.map((r) => {
  const placed = r.regionStatus === "ok";
  const vals = [
    r.id, r.kind, r.name, orNull(r.regionKey), orNull(r.sido), orNull(r.sigungu), orNull(r.areaCode), placed ? r.nx : null, placed ? r.ny : null,
    r.fax, r.mobile, r.email, r.consent, r.optout, true, r.typeSource, r.typeReason, r.regionStatus, r.regionNote,
    r.detailAddress, r.prevAddresses, r.faxCandidates, r.officeCandidates, r.lastOrderDate, r.note,
  ];
  return `  (${vals.map(q).join(", ")})`;
});
const n = (f) => R.filter(f).length;

const sql = `-- 기상 알림 샘플 데이터 (가명·가짜 번호). 다시 실행해도 된다.
-- 만든 방법: node lib/weather/data/build/gen-seed.mjs . (lib/weather/sample-recipients.ts 의 makeSampleRecipients)
-- 아파트 ${n((r) => r.kind === "apt")}곳 · 관공서 ${n((r) => r.kind === "gov")}곳 · 기타 ${n((r) => r.kind === "etc")}곳 · 수신거부 ${n((r) => r.optout)}곳
-- 가져오기 화면 사례: 번호 후보 2개 ${n((r) => r.faxCandidates.length > 1)} · 팩스 없음 ${n((r) => !r.fax)} · 지역 확인 필요 ${n((r) => r.regionStatus === "check")} · 지역 미정 ${n((r) => r.regionStatus === "unknown")} · 분류 확인 ${n((r) => /^규칙 7/.test(r.typeReason ?? ""))}
-- 직원이 화면에서 고른 번호(fax_selected · office_selected)와 수동으로 바꾼 분류는 다시 실행해도 지우지 않는다.

insert into public.weather_recipients
  (id, kind, name, region_key, sido, sigungu, area_code, nx, ny, fax, mobile, email, consent, optout, is_sample, type_source, type_reason,
   region_status, region_note, detail_address, prev_addresses, fax_candidates, office_candidates, last_order_date, note)
values
${rows.join(",\n")}
on conflict (id) do update set
  kind = case when weather_recipients.type_source = 'manual' then weather_recipients.kind else excluded.kind end,
  type_source = case when weather_recipients.type_source = 'manual' then 'manual' else excluded.type_source end,
  type_reason = case when weather_recipients.type_source = 'manual' then weather_recipients.type_reason else excluded.type_reason end,
  name = excluded.name, region_key = excluded.region_key, sido = excluded.sido,
  sigungu = excluded.sigungu, area_code = excluded.area_code, nx = excluded.nx, ny = excluded.ny,
  fax = excluded.fax, mobile = excluded.mobile, email = excluded.email, consent = excluded.consent,
  optout = excluded.optout, optout_at = case when excluded.optout then coalesce(weather_recipients.optout_at, now()) else null end,
  is_sample = true, region_status = excluded.region_status, region_note = excluded.region_note,
  detail_address = excluded.detail_address, prev_addresses = excluded.prev_addresses,
  fax_candidates = excluded.fax_candidates, office_candidates = excluded.office_candidates,
  last_order_date = excluded.last_order_date, note = excluded.note,
  updated_at = now();
`;
writeFileSync(path.join(ROOT, "supabase/seeds/weather.sql"), sql);
console.log(`수신처 ${R.length}곳 (아파트 ${n((r) => r.kind === "apt")}, 관공서 ${n((r) => r.kind === "gov")}, 기타 ${n((r) => r.kind === "etc")}, 수신거부 ${n((r) => r.optout)})`);
