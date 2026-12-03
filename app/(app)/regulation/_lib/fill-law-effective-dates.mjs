// 법령 판의 시행일 여러 개(effective_dates)와 법 전체 시행일(effective_on = 원문 기본정보 시행일자)을 한 번 채운다(2026-12-03, 22단계 2번).
// 매일 확인(law-check.ts fetchLawVersions → withEffectiveDates)과 같은 코드로 모으고, regulation_law_versions 의 두 칸만 고친다.
// 변경 내역(regulation_changes)은 쓰지 않는다(사이트 값이 바뀐 것이 아니라 읽는 기준을 바꾼 것). 판이 바뀐 법령은 건드리지 않는다(매일 확인이 알림과 함께 처리).
// 먼저 migration 20261203084022_regulation_law_versions_effective_dates.sql 이 그 DB 에 반영돼 있어야 한다.
//
// 실행(프로젝트 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/fill-law-effective-dates.mjs"          계획만
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/fill-law-effective-dates.mjs" --write  쓰기
// 필요한 설정: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY(그 DB), REGULATION_LAW_OC(국가법령정보 OC). OC 값은 출력하지 않는다.

import "./ts-hooks.mjs";

const write = process.argv.includes("--write");
const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
const { fetchLawVersions, loadLawRows, LAW_TABLE } = await import("./law-check.ts");

const db = createSupabaseAdminClient();
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const adapter = getLawAdapter();
if (adapter.source !== "real") {
  console.error("REGULATION_LAW_OC 가 없어 실제 API 를 부를 수 없습니다.");
  process.exit(2);
}
const fetched = await fetchLawVersions(adapter, today);
const rows = (await loadLawRows(db)) ?? [];
const byKey = new Map(rows.map((r) => [`${r.kind}|${r.lawKey}`, r]));
const plan = [];
for (const { version: v } of fetched.found) {
  if (v.kind !== "law") continue;
  const old = byKey.get(`law|${v.lawKey}`);
  if (!old || !old.isActive) continue;
  if (old.versionKey !== v.versionKey) {
    console.log(`판이 바뀜(건드리지 않음, 매일 확인이 처리): ${v.name}`);
    continue;
  }
  if (v.effectiveDates === undefined) {
    console.log(`시행일을 모으지 못함(건드리지 않음): ${v.name}`);
    continue;
  }
  const effAfter = v.baseMissing ? old.effectiveOn : v.effectiveOn;
  plan.push({ id: old.id, name: v.name, no: v.promulgationNo, dates: v.effectiveDates, effBefore: old.effectiveOn, effAfter, baseMissing: Boolean(v.baseMissing) });
}
console.log(`조회 실패 ${fetched.failures.length}건${fetched.failures.length ? `: ${fetched.failures.map((f) => f.name).join(", ")}` : ""}`);
console.log(
  `effective_dates 채울 줄 ${plan.length}, 시행일 여럿 ${plan.filter((p) => p.dates.length > 1).length}, effective_on 바뀜 ${plan.filter((p) => p.effBefore !== p.effAfter).length}, 원문 못 받음 ${plan.filter((p) => p.baseMissing).length}`,
);
for (const p of plan.filter((x) => x.dates.length > 1 || x.effBefore !== x.effAfter)) {
  console.log(`  ${p.name} 제${p.no}호 | 시행일 ${p.dates.join(", ")} | effective_on ${p.effBefore ?? "-"} → ${p.effAfter ?? "-"}${p.baseMissing ? " (원문 못 받음, 그대로)" : ""}`);
}
if (!write) {
  console.log("계획만 보여 주었습니다(--write 를 붙이면 씁니다).");
  process.exit(0);
}
for (const p of plan) {
  const { error } = await db.from(LAW_TABLE).update({ effective_dates: p.dates, effective_on: p.effAfter }).eq("id", p.id);
  if (error) {
    console.error(`${p.name} 저장 실패: ${error.message}`);
    process.exit(1);
  }
}
console.log(`썼습니다: ${plan.length}줄(effective_dates, effective_on). 변경 내역은 남기지 않았습니다.`);
