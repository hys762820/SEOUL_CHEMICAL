// 화면 확인용 시험 바뀐 내역을 넣거나 지운다. (regulation_changes 표, field = '시험용' 인 줄만)
//   --add     시험용 3줄을 넣는다(추가 1·삭제 1·값 변경 1, 해당 여부: 확인 필요·용도에 따라·항상).
//             이미 시험용 줄이 있으면 넣지 않는다.
//   --add-law-history  국가법령정보에서 실제 과거 개정(바로 전 판 → 지금 판) 2~3건을 불러와 source='law' 로 넣는다.
//   --remove  field = '시험용' 인 줄만 지운다. 다른 줄은 건드리지 않는다.
//   --list-law-past    감시 법령 33건의 2025-01-01 이후 실제 개정 건수·최근 5건만 보여 준다(DB에 쓰지 않음).
//   --add-law-past     그 개정들을 field = '[과거 이력] 개정' 으로 넣는다(150건 넘으면 멈춤). 같은 key + 같은 after_value 줄이
//                      regulation_changes 에 이미 있으면(과거 이력이든 매일 법령 비교 줄이든) 넣지 않는다.
//   --remove-law-past  field = '과거 이력' 인 줄만 지운다.
//   --list-customs-past    세관장확인 고시 별표(HSK 10자리별 수입요건 표) 지난 판끼리 비교한 결과만 보여 준다(DB에 쓰지 않음).
//   --add-customs-past     그 결과를 source='customs', field='[과거 이력] <매일 비교 칸 이름>' 으로 넣는다(같은 줄은 넣지 않음).
//   --remove-customs-past  source='customs' 이고 field 가 '[과거 이력] ' 로 시작하는 줄만 지운다.
//   --migrate-law-past-field  (한 번짜리) 예전 법령 과거 이력 field '과거 이력' → '[과거 이력] 개정'. source='law' 줄만.
//   --backfill-past-dates     '[과거 이력] ' 줄의 개정일(revised_on)·시행일(effective_on) 채우기. detected_at 은 그대로.
// 실행 전에 무엇을 넣고 지우는지 먼저 보여 준다.
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add-law-history
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add-law-past
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove-law-past
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --list-customs-past
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add-customs-past
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove-customs-past

import "./ts-hooks.mjs";

const DEMO_FIELD = "시험용";
const DEMO_ROWS = [
  {
    source: "customs",
    change_type: "추가",
    item_no: 15,
    name_ko: "과망간산칼륨",
    key: "2841610000",
    field: DEMO_FIELD,
    before_value: null,
    after_value: "시험용 가짜 법령 / 시험 기관 / 시험 서류 (적용 20261130)",
    applies: "확인 필요",
  },
  {
    source: "customs",
    change_type: "삭제",
    item_no: 1,
    name_ko: "염화칼슘",
    key: "2827200000",
    field: DEMO_FIELD,
    before_value: "수입식품안전관리 특별법 / 식품의약품안전처 / 수입식품등 수입신고확인증 (적용 20200406)",
    after_value: null,
    applies: "용도에 따라",
  },
  {
    source: "A",
    change_type: "값 변경",
    item_no: 1,
    name_ko: "염화칼슘",
    key: "10043-52-4",
    field: DEMO_FIELD,
    before_value: "해당 · 고유번호 KE-04496",
    after_value: "해당 · 고유번호 KE-04496 (시험 변경)",
    applies: "항상",
  },
];

const args = new Set(process.argv.slice(2));
const add = args.has("--add");
const addLawHistory = args.has("--add-law-history");
const remove = args.has("--remove");
const listLawPast = args.has("--list-law-past");
const addLawPast = args.has("--add-law-past");
const removeLawPast = args.has("--remove-law-past");
const listCustomsPast = args.has("--list-customs-past");
const addCustomsPast = args.has("--add-customs-past");
const removeCustomsPast = args.has("--remove-customs-past");
const migrateLawPastField = args.has("--migrate-law-past-field");
const backfillPastDates = args.has("--backfill-past-dates");
const modes = [
  add, addLawHistory, remove, listLawPast, addLawPast, removeLawPast,
  listCustomsPast, addCustomsPast, removeCustomsPast, migrateLawPastField, backfillPastDates,
];
if (modes.filter(Boolean).length !== 1) {
  console.error(
    "--add, --add-law-history, --remove, --list-law-past, --add-law-past, --remove-law-past, " +
      "--list-customs-past, --add-customs-past, --remove-customs-past, --migrate-law-past-field, --backfill-past-dates 중 하나를 붙여 실행하세요.",
  );
  process.exit(2);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const db = createSupabaseAdminClient();

// ---- 세관장확인 과거 이력 (field = '[과거 이력] ' + 매일 비교 칸 이름) ----
// 세관장확인 고시 별표(HSK 10자리별 수입요건 표)의 2025-01-01 이후 판과 그 바로 앞 판을 차례로 비교해
// 우리 코드(items.ts 후보 + 품목 설정의 지금 코드)의 추가·삭제·값 변경을 regulation_changes 에 넣는다.
// regulation_customs_requirements(지금 기준)는 건드리지 않고, 알림 메일도 만들지 않는다.
const CUSTOMS_PAST_FROM = "2025-01-01";
if (listCustomsPast || addCustomsPast) {
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { REGULATION_ITEMS } = await import("./items.ts");
  const { activeCodes, itemsForLookup, loadItemSettings } = await import("./item-settings.ts");
  const { buildItemLookup } = await import("./regulation-check.ts");
  const { compareTables, listNoticeVersions, loadTable, PAST_PREFIX } = await import("./customs-history.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC가 없어 고시 지난 판을 불러올 수 없습니다.");
    process.exit(1);
  }
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  const cacheDir = path.resolve(repoRoot, "..", "regulation-output", "raw", "admrul_history");

  const settings = await loadItemSettings(db);
  const ourCodes = new Set(REGULATION_ITEMS.flatMap((it) => [...it.hsk10.map((h) => h.code), ...activeCodes(it, settings.get(it.no))]));
  const lookup = buildItemLookup(itemsForLookup(settings));

  const versions = await listNoticeVersions(adapter, CUSTOMS_PAST_FROM);
  console.log(`== 세관장확인 고시 판 (${CUSTOMS_PAST_FROM} 이후 판 + 바로 앞 판, 우리 코드 ${ourCodes.size}개)`);
  console.log("발령일 | 번호 | 일련번호 | 고른 표 위치 | 파일 형식 · 크기 | 받음/저장된 것 | 표 줄 수 | 우리 코드 줄 수 (코드 종류)");
  const tables = [];
  for (const v of versions) {
    const t = await loadTable(adapter, v, cacheDir, ourCodes);
    tables.push(t);
    const codes = new Set([...t.ours.values()].map((r) => r.hsCode)).size;
    console.log(
      `${t.version.promulgatedOn} | 제${t.version.promulgationNo}호 | ${t.version.serialNo} | ${t.version.location} (첨부 "${t.version.attachmentName}") | ` +
        `${t.file.format} ${(t.file.bytes / 1024).toFixed(0)}KB | ${t.file.cached ? "저장된 것" : "새로 받음"} | ${t.totalRows} | ${t.ours.size} (${codes}종)`,
    );
    await new Promise((r) => setTimeout(r, 300));
  }

  const changes = [];
  for (let i = 1; i < tables.length; i++) {
    const found = compareTables(tables[i - 1], tables[i], lookup);
    console.log(`\n== ${tables[i - 1].version.promulgatedOn} → ${tables[i].version.promulgatedOn}: ${found.length}건`);
    for (const c of found) {
      const who = c.item_no != null ? `${c.item_no}. ${c.name_ko}` : "-";
      console.log(`[${c.change_type}] ${c.key} | ${who} | ${c.field.slice(PAST_PREFIX.length)} | 해당: ${c.applies}`);
      if (c.change_type === "값 변경") {
        console.log(`  전: ${JSON.stringify(c.before_value)}`);
        console.log(`  후: ${JSON.stringify(c.after_value)}`);
      } else {
        console.log(`  ${c.change_type === "추가" ? "후" : "전"}: ${JSON.stringify(c.after_value ?? c.before_value)}`);
      }
    }
    changes.push(...found);
  }
  console.log(`\n전체 ${changes.length}건 (추가 ${changes.filter((c) => c.change_type === "추가").length}, 삭제 ${changes.filter((c) => c.change_type === "삭제").length}, 값 변경 ${changes.filter((c) => c.change_type === "값 변경").length})`);
  if (listCustomsPast) process.exit(0);

  // 같은 줄(같은 key + field + 전·후 값)이 이미 있으면 넣지 않는다.
  const { data: had, error: hadError } = await db
    .from("regulation_changes")
    .select("key, field, before_value, after_value")
    .eq("source", "customs")
    .like("field", `${PAST_PREFIX}%`);
  if (hadError) {
    console.error(`읽기 실패: ${hadError.message}`);
    process.exit(1);
  }
  const sig = (r) => JSON.stringify([r.key, r.field, r.before_value, r.after_value]);
  const seen = new Set((had ?? []).map(sig));
  const toInsert = changes.filter((c) => !seen.has(sig(c)));
  console.log(`\n== 넣을 줄 ${toInsert.length}개 (이미 있는 같은 줄 ${changes.length - toInsert.length}개는 뺌)`);
  for (const r of toInsert.slice(0, 10)) {
    const shorten = (s) => (s == null ? "-" : s.length > 80 ? `${s.slice(0, 80).replace(/\n/g, " ")}…(${s.length}자)` : s.replace(/\n/g, " "));
    console.log(`  ${r.detected_at} | ${r.key} ${r.item_no ?? "-"}. ${r.name_ko ?? ""} | [${r.change_type}] ${r.field} | ${shorten(r.before_value)} → ${shorten(r.after_value)} | 해당: ${r.applies}`);
  }
  if (toInsert.length > 10) console.log(`  … 외 ${toInsert.length - 10}줄`);
  if (toInsert.length > 0) {
    const { error } = await db.from("regulation_changes").insert(toInsert);
    if (error) {
      console.error(`넣기 실패: ${error.message}`);
      process.exit(1);
    }
  }
  console.log(`넣었습니다: ${toInsert.length}줄`);
  const { count } = await db.from("regulation_changes").select("*", { count: "exact", head: true });
  const { count: lawPast } = await db
    .from("regulation_changes")
    .select("*", { count: "exact", head: true })
    .eq("source", "law")
    .like("field", `${PAST_PREFIX}%`);
  const { count: customsPast } = await db.from("regulation_changes").select("*", { count: "exact", head: true }).eq("source", "customs").like("field", `${PAST_PREFIX}%`);
  console.log(`regulation_changes 전체: ${count}줄 (법령 과거 이력 ${lawPast} + 세관장확인 과거 이력 ${customsPast} + 그 밖 ${count - lawPast - customsPast})`);
  process.exit(0);
}

if (removeCustomsPast) {
  const { PAST_PREFIX } = await import("./customs-history.ts");
  const { data: rows, error } = await db
    .from("regulation_changes")
    .select("id")
    .eq("source", "customs")
    .like("field", `${PAST_PREFIX}%`);
  if (error) {
    console.error(`읽기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`== 지울 줄 ${rows.length}개 (source = 'customs' 이고 field 가 '${PAST_PREFIX}' 로 시작하는 줄만)`);
  if (rows.length > 0) {
    const { error: delError } = await db
      .from("regulation_changes")
      .delete()
      .eq("source", "customs")
      .like("field", `${PAST_PREFIX}%`)
      .in("id", rows.map((r) => r.id));
    if (delError) {
      console.error(`지우기 실패: ${delError.message}`);
      process.exit(1);
    }
  }
  const { count } = await db.from("regulation_changes").select("*", { count: "exact", head: true });
  console.log(`지웠습니다: ${rows.length}줄 / regulation_changes 전체: ${count}줄`);
  process.exit(0);
}

// ---- 법령 과거 이력 (field = '[과거 이력] 개정') ----
// 감시 법령 33건의 실제 개정 이력(PAST_FROM 이후)을 regulation_changes에 넣는다/지운다/보여 준다.
// 세관장확인 과거 이력과 같은 방식: 매일 법령 비교의 칸 이름 "개정" 앞에 '[과거 이력] '을 붙인다.
// revised_on·effective_on = 그 판의 공포(발령)일·시행일. detected_at은 그 판의 공포(발령)일자 09:00 서울 시간(감지일로는 보이지 않는다).
// 알림 메일은 보내지 않는다. regulation_law_versions는 건드리지 않는다.
const PAST_PREFIX_ALL = "[과거 이력] ";
const PAST_FIELD = `${PAST_PREFIX_ALL}개정`;
const OLD_PAST_FIELD = "과거 이력"; // 예전 법령 과거 이력 field (--migrate-law-past-field 로 바꾼다)
const PAST_FROM = "2025-01-01";

// --migrate-law-past-field: 예전 법령 과거 이력의 field '과거 이력' → '[과거 이력] 개정' (한 번짜리)
if (migrateLawPastField) {
  const { data: rows, error } = await db.from("regulation_changes").select("id").eq("source", "law").eq("field", OLD_PAST_FIELD);
  if (error) {
    console.error(`읽기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`== 바꿀 줄 ${rows.length}개 (source = 'law' 이고 field = '${OLD_PAST_FIELD}' 인 줄만, field 만 '${PAST_FIELD}' 로)`);
  let changed = 0;
  const ids = rows.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error: upError } = await db
      .from("regulation_changes")
      .update({ field: PAST_FIELD })
      .eq("source", "law")
      .eq("field", OLD_PAST_FIELD)
      .in("id", ids.slice(i, i + 200))
      .select("id");
    if (upError) {
      console.error(`바꾸기 실패: ${upError.message}`);
      process.exit(1);
    }
    changed += data.length;
  }
  console.log(`바꿨습니다: ${changed}줄`);
  process.exit(0);
}

// --backfill-past-dates: '[과거 이력] ' 줄의 개정일·시행일 채우기 (detected_at 은 그대로)
//   법령: after 판의 공포(발령)일·시행일 = after_value "공포|발령 YYYY-MM-DD … / 시행 YYYY-MM-DD" 에서 읽는다(그 판의 값 그대로).
//   세관장확인: 그 고시 판(발령일 = detected_at 날짜)의 발령일·시행일 = 행정규칙 목록(국가법령정보)에서 찾는다.
if (backfillPastDates) {
  const { data: rows, error } = await db
    .from("regulation_changes")
    .select("id, source, key, after_value, detected_at, revised_on, effective_on")
    .like("field", `${PAST_PREFIX_ALL}%`);
  if (error) {
    console.error(`읽기 실패: ${error.message}`);
    process.exit(1);
  }
  const seoulDay = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso));
  // 세관장확인: 고시 판 발령일 → 시행일
  let noticeByDate = new Map();
  if (rows.some((r) => r.source === "customs")) {
    const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
    const { listNoticeVersions } = await import("./customs-history.ts");
    const adapter = getLawAdapter();
    if (adapter.source !== "real") {
      console.error("REGULATION_LAW_OC가 없어 고시 판의 시행일을 찾을 수 없습니다.");
      process.exit(1);
    }
    const versions = await listNoticeVersions(adapter, "1900-01-01");
    noticeByDate = new Map(versions.map((v) => [v.promulgatedOn, v]));
  }
  const plan = [];
  const unknown = [];
  for (const r of rows) {
    let revised = null;
    let effective = null;
    if (r.source === "law") {
      const t = r.after_value ?? "";
      revised = t.match(/^(?:공포|발령) (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
      effective = t.match(/\/ 시행 (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    } else if (r.source === "customs") {
      const v = noticeByDate.get(seoulDay(r.detected_at));
      revised = v?.promulgatedOn ?? null;
      effective = v?.effectiveOn ?? null;
    }
    if (!revised && !effective) {
      unknown.push(r);
      continue;
    }
    const cur = [r.revised_on ? String(r.revised_on).slice(0, 10) : null, r.effective_on ? String(r.effective_on).slice(0, 10) : null];
    if (cur[0] !== revised || cur[1] !== effective) plan.push({ id: r.id, source: r.source, key: r.key, revised, effective, cur });
  }
  const bySource = (s) => plan.filter((p) => p.source === s).length;
  console.log(
    `== '${PAST_PREFIX_ALL}' 줄 ${rows.length}개 중 바꿀 줄 ${plan.length}개 (법령 ${bySource("law")}, 세관장확인 ${bySource("customs")}), ` +
      `이미 맞음 ${rows.length - plan.length - unknown.length}개, 날짜를 찾지 못함 ${unknown.length}개`,
  );
  for (const p of plan.slice(0, 5)) {
    console.log(`  id ${p.id} ${p.source} ${p.key} | 개정 ${p.cur[0] ?? "-"} → ${p.revised ?? "-"} | 시행 ${p.cur[1] ?? "-"} → ${p.effective ?? "-"}`);
  }
  if (plan.length > 5) console.log(`  … 외 ${plan.length - 5}줄`);
  for (const u of unknown) console.log(`  날짜 못 찾음: id ${u.id} ${u.source} ${u.key}`);
  let changed = 0;
  for (const p of plan) {
    const { data, error: upError } = await db
      .from("regulation_changes")
      .update({ revised_on: p.revised, effective_on: p.effective })
      .eq("id", p.id)
      .like("field", `${PAST_PREFIX_ALL}%`)
      .select("id");
    if (upError) {
      console.error(`바꾸기 실패(id ${p.id}): ${upError.message}`);
      process.exit(1);
    }
    changed += data.length;
  }
  console.log(`바꿨습니다: ${changed}줄`);
  process.exit(0);
}
const PAST_LIMIT = 150; // 이보다 많으면 넣지 않고 멈춘다(기간을 정해야 함)

if (listLawPast || addLawPast) {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { versionText } = await import("./law-check.ts");
  const { buildPastHistory } = await import("./law-history.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC가 없어 실제 개정 이력을 불러올 수 없습니다.");
    process.exit(1);
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const { perWatch, failures } = await buildPastHistory(adapter, {
    from: PAST_FROM,
    to: today,
    onProgress: (t) => process.stderr.write(`\r${t}`.padEnd(60)),
  });
  process.stderr.write("\r" + " ".repeat(60) + "\r");

  const all = perWatch.flatMap((p) => p.revisions);
  console.log(`== ${PAST_FROM} 이후 개정 (감시 ${perWatch.length + failures.length}건)`);
  console.log("번호 | 법령 | 종류 | 개정 건수");
  perWatch.forEach((p, i) => console.log(`${i + 1} | ${p.watch.name} | ${p.watch.kind === "law" ? "법령" : "행정규칙"} | ${p.revisions.length}`));
  for (const f of failures) console.log(`실패 | ${f.name} | ${f.error}`);
  console.log(`전체 ${all.length}건 (개정 있는 법령 ${perWatch.filter((p) => p.revisions.length).length}건, 없는 법령 ${perWatch.filter((p) => !p.revisions.length).length}건)`);

  const rows = all
    .map((r) => ({
      source: "law",
      change_type: "값 변경",
      item_no: null,
      name_ko: r.after.name,
      key: r.after.lawKey,
      field: PAST_FIELD,
      before_value: r.before ? versionText(r.before, today) : "없음 (제정)",
      after_value: versionText(r.after, today),
      applies: r.watch.applies,
      reviewed: false,
      detected_at: `${r.after.promulgatedOn}T09:00:00+09:00`,
      revised_on: r.after.promulgatedOn,
      effective_on: r.after.effectiveOn,
    }))
    .sort((a, b) => b.detected_at.localeCompare(a.detected_at));
  console.log("\n최근 5건:");
  for (const r of rows.slice(0, 5)) console.log(`  ${r.detected_at.slice(0, 10)} | ${r.name_ko} | ${r.before_value} → ${r.after_value} | 해당: ${r.applies}`);

  if (listLawPast) process.exit(failures.length ? 1 : 0);
  if (all.length > PAST_LIMIT) {
    console.log(`\n전체 ${all.length}건이 ${PAST_LIMIT}건을 넘어서 넣지 않았습니다. 기간을 정해 주세요.`);
    process.exit(1);
  }

  // 같은 줄은 다시 넣지 않는다: source='law' 의 모든 줄(과거 이력 + 매일 법령 비교 "개정")에서 같은 key + 같은 after_value.
  // after_value 는 판 부분("공포 YYYY-MM-DD 제N호 (구분)")만 비교한다. 뒤의 " / 시행 … (시행 예정)" 은 만든 날에 따라
  // 달라지기 때문이다(시행 예정 판을 매일 비교가 먼저 넣은 뒤 시행일이 지나면 "(시행 예정)" 이 빠진다).
  const { data: had, error: hadError } = await db
    .from("regulation_changes")
    .select("key, after_value")
    .eq("source", "law");
  if (hadError) {
    console.error(`읽기 실패: ${hadError.message}`);
    process.exit(1);
  }
  const versionPart = (t) => String(t ?? "").split(" / 시행 ")[0].trim();
  const seen = new Set((had ?? []).map((r) => `${r.key}|${versionPart(r.after_value)}`));
  const toInsert = rows.filter((r) => !seen.has(`${r.key}|${versionPart(r.after_value)}`));
  console.log(`\n== 넣을 줄 ${toInsert.length}개 (이미 있는 같은 줄 ${rows.length - toInsert.length}개는 뺌, field = '${PAST_FIELD}')`);
  for (const r of toInsert.slice(0, 5)) {
    console.log(`  ${r.detected_at} | ${r.name_ko} | key ${r.key} | ${r.before_value} → ${r.after_value} | 해당: ${r.applies}`);
  }
  if (toInsert.length > 0) {
    for (let i = 0; i < toInsert.length; i += 200) {
      const { error } = await db.from("regulation_changes").insert(toInsert.slice(i, i + 200));
      if (error) {
        console.error(`넣기 실패: ${error.message}`);
        process.exit(1);
      }
    }
  }
  console.log(`넣었습니다: ${toInsert.length}줄`);
  const { count } = await db.from("regulation_changes").select("*", { count: "exact", head: true });
  const { count: pastCount } = await db
    .from("regulation_changes")
    .select("*", { count: "exact", head: true })
    .eq("source", "law")
    .like("field", `${PAST_PREFIX_ALL}%`);
  console.log(`regulation_changes 전체: ${count}줄 (그중 법령 과거 이력 ${pastCount}줄)`);
  process.exit(0);
}

if (removeLawPast) {
  const { data: rows, error } = await db
    .from("regulation_changes")
    .select("id")
    .eq("source", "law")
    .like("field", `${PAST_PREFIX_ALL}%`);
  if (error) {
    console.error(`읽기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`== 지울 줄 ${rows.length}개 (source = 'law' 이고 field 가 '${PAST_PREFIX_ALL}' 로 시작하는 줄만)`);
  if (rows.length > 0) {
    const ids = rows.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 200) {
      const { error: delError } = await db
        .from("regulation_changes")
        .delete()
        .eq("source", "law")
        .like("field", `${PAST_PREFIX_ALL}%`)
        .in("id", ids.slice(i, i + 200));
      if (delError) {
        console.error(`지우기 실패: ${delError.message}`);
        process.exit(1);
      }
    }
  }
  const { count } = await db.from("regulation_changes").select("*", { count: "exact", head: true });
  console.log(`지웠습니다: ${rows.length}줄 / regulation_changes 전체: ${count}줄`);
  process.exit(0);
}

// --add-law-history: 실제 과거 개정(바로 전 판 → 지금 판)을 국가법령정보에서 불러와 시험용 줄로 넣는다.
// 바로 전 판: 법령은 현행법령(시행일) 목록 nw=1,2,3(연혁+예정+현행), 행정규칙은 연혁 nw=2 에서
// 지금 판보다 공포(발령)일자가 앞선 판 중 가장 늦은 것.
async function buildLawHistoryRows() {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { LAW_WATCH } = await import("./law-watch.ts");
  const { latestVersion, versionText } = await import("./law-check.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC가 없어 실제 과거 개정을 불러올 수 없습니다.");
    process.exit(1);
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const names = ["화학물질관리법", "산업안전보건법", "관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시"];
  const rows = [];
  for (const name of names) {
    const watch = LAW_WATCH.find((w) => w.name === name);
    const current = latestVersion(await adapter.searchCurrent(watch.kind, watch.query), name, today); // 매일 비교와 같은 "지금 판"
    const history = (await adapter.searchHistory(watch.kind, watch.query)).filter((v) => v.name === name);
    const prev = history
      .filter((v) => v.versionKey !== current.versionKey && (v.promulgatedOn ?? "") < (current.promulgatedOn ?? ""))
      .sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? ""))[0];
    console.log(`\n${name} (${watch.kind === "law" ? "법령" : "행정규칙"}, 지난 판까지 ${history.length}건 받음)`);
    console.log(`  지금 판:    일련번호 ${current.versionKey} | ${versionText(current, today)} | ${current.status}`);
    console.log(`  바로 전 판: ${prev ? `일련번호 ${prev.versionKey} | ${versionText(prev, today)} | ${prev.status}` : "없음"}`);
    if (!prev) continue;
    rows.push({
      source: "law",
      change_type: "값 변경",
      item_no: null,
      name_ko: name,
      key: current.lawKey,
      field: DEMO_FIELD,
      before_value: versionText(prev, today),
      after_value: versionText(current, today),
      applies: watch.applies,
    });
    await new Promise((r) => setTimeout(r, 300));
  }
  return rows;
}

const { data: existing, error: readError } = await db
  .from("regulation_changes")
  .select("id, source, change_type, item_no, name_ko, applies")
  .eq("field", DEMO_FIELD)
  .order("id");
if (readError) {
  console.error(`읽기 실패: ${readError.message}`);
  process.exit(1);
}

if (add || addLawHistory) {
  const rowsToAdd = add ? DEMO_ROWS : await buildLawHistoryRows();
  console.log(`\n== 넣을 시험용 줄 ${rowsToAdd.length}개 (regulation_changes, field = '${DEMO_FIELD}')`);
  for (const r of rowsToAdd) {
    console.log(
      r.source === "law"
        ? `  [${r.change_type}] law | ${r.name_ko} | ${r.key} | ${r.before_value} → ${r.after_value} | 해당: ${r.applies}`
        : `  [${r.change_type}] ${r.source} | ${r.item_no}. ${r.name_ko} | ${r.key} | 해당: ${r.applies}`,
    );
  }
  if (existing.length > 0) {
    console.log(`이미 시험용 줄이 ${existing.length}개 있어서 넣지 않습니다. 먼저 --remove 하세요.`);
    process.exit(1);
  }
  if (rowsToAdd.length === 0) {
    console.log("넣을 줄이 없습니다.");
    process.exit(0);
  }
  const { data, error } = await db.from("regulation_changes").insert(rowsToAdd).select("id");
  if (error) {
    console.error(`넣기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`넣었습니다: id ${data.map((r) => r.id).join(", ")}`);
} else {
  console.log(`== 지울 시험용 줄 ${existing.length}개 (regulation_changes, field = '${DEMO_FIELD}' 인 줄만)`);
  for (const r of existing) {
    console.log(`  id ${r.id} [${r.change_type}] ${r.source} | ${r.item_no != null ? `${r.item_no}. ` : ""}${r.name_ko} | 해당: ${r.applies}`);
  }
  if (existing.length === 0) {
    console.log("지울 줄이 없습니다.");
    process.exit(0);
  }
  const ids = existing.map((r) => r.id);
  // field 조건과 위에서 보여 준 id를 함께 걸어서, 그 사이에 생긴 다른 줄은 지우지 않는다.
  const { data, error } = await db.from("regulation_changes").delete().eq("field", DEMO_FIELD).in("id", ids).select("id");
  if (error) {
    console.error(`지우기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`지웠습니다: ${data.length}줄`);
}

const { count } = await db.from("regulation_changes").select("*", { count: "exact", head: true });
console.log(`regulation_changes 전체: ${count}줄`);
