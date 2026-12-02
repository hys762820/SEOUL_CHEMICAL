// 화면 확인용 시험(가상) 바뀐 내역을 넣거나 지운다. (regulation_changes 표, field = '시험용' 인 줄만)
//   --add     시험용 3줄을 넣는다(추가 1·삭제 1·값 변경 1, 해당 여부: 확인 필요·용도에 따라·항상).
//             이미 시험용 줄이 있으면 넣지 않는다.
//   --add-law-history  국가법령정보에서 실제 과거 개정(바로 전 판 → 지금 판) 2~3건을 불러와 시험용 줄로 넣는다.
//   --remove  field = '시험용' 인 줄만 지운다. 다른 줄은 건드리지 않는다.
// 실제 개정 이력(법령·세관장확인) 불러오기는 load-history.mjs 로 옮겼다.
// 실행 전에 무엇을 넣고 지우는지 먼저 보여 준다.
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add-law-history
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --remove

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
// 옮긴 명령(실제 개정 이력)을 옛 이름으로 부르면 새 실행 파일을 알려 준다.
const MOVED = [
  "--list-law-past",
  "--add-law-past",
  "--remove-law-past",
  "--list-customs-past",
  "--add-customs-past",
  "--remove-customs-past",
  "--migrate-law-past-field",
  "--backfill-past-dates",
];
if (MOVED.some((m) => args.has(m))) {
  console.error("실제 개정 이력은 load-history.mjs 를 쓰세요(--list-law, --add-law, --remove-law, --list-customs, --add-customs, --remove-customs).");
  process.exit(2);
}
const add = args.has("--add");
const addLawHistory = args.has("--add-law-history");
const remove = args.has("--remove");
if ([add, addLawHistory, remove].filter(Boolean).length !== 1) {
  console.error("--add, --add-law-history, --remove 중 하나를 붙여 실행하세요.");
  process.exit(2);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const db = createSupabaseAdminClient();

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
