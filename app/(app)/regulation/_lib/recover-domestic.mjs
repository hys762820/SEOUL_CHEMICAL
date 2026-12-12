// 승인 IP에서만 실행. 기본은 읽기 전용. --write 명시 시에도 메일은 발송하지 않는다.
import "./ts-hooks.mjs";
const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const { recordCollectionRun } = await import("@/lib/shared/collection-runs");
const { runNoticeStep, runBillsStep } = await import("./run-check.ts");
const { NOTICE_RUN_SOURCE } = await import("./notice-screen.ts");
const { BILL_RUN_SOURCE } = await import("./law-bills.ts");
const { checkDesignations, loadDesignationState, newDesignationChanges } = await import("./chem-designation.ts");
const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
const { loadItemList } = await import("./item-list.ts");
const db = createSupabaseAdminClient();
const dryRun = process.argv[2] !== "--write" || process.argv.length !== 3;
console.log(dryRun ? "읽기 전용" : "예고·국회 복구 저장 (발송 없음)");
for (const [source, run] of [[NOTICE_RUN_SOURCE, runNoticeStep], [BILL_RUN_SOURCE, runBillsStep]]) {
  const startedAt = new Date();
  const result = await run({db, startedAt, dryRun, log: () => {}});
  console.log(source, result.success ? result.note : "조회 실패", result.found);
  if (!result.success) process.exitCode = 1;
  if (!dryRun && result.record) {
    await recordCollectionRun({source, startedAt, success:result.success, itemCount:result.found, note:result.note, error:result.errorText});
  }
}
if (dryRun) {
  const law = getLawAdapter();
  if (law.source !== "real") throw new Error("법령 인증 설정 없음");
  const items = await loadItemList(db);
  const result = await checkDesignations(law, items, await loadDesignationState(db));
  const fresh = await newDesignationChanges(db,result.changes);
  console.log("지정고시·별표", result.keys.size, "비교 기준 / 변경", fresh.length, "건 / 실패", result.errors.length, "건");
  console.log("인산 CAS 일치", result.lines.some(l=>l.startsWith("별표 2") && l.includes("인산")));
  if (result.errors.length) {
    console.log(result.errors.map(x=>x.split(":")[0]));
    process.exitCode = 1;
  }
}
