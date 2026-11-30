// 화면 확인용 시험 바뀐 내역을 넣거나 지운다. (regulation_changes 표, field = '시험용' 인 줄만)
//   --add     시험용 3줄을 넣는다(추가 1·삭제 1·값 변경 1, 해당 여부: 확인 필요·용도에 따라·항상).
//             이미 시험용 줄이 있으면 넣지 않는다.
//   --remove  field = '시험용' 인 줄만 지운다. 다른 줄은 건드리지 않는다.
// 실행 전에 무엇을 넣고 지우는지 먼저 보여 준다.
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/demo-changes.mjs" --add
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
const add = args.has("--add");
const remove = args.has("--remove");
if (add === remove) {
  console.error("--add 또는 --remove 중 하나를 붙여 실행하세요.");
  process.exit(2);
}

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const db = createSupabaseAdminClient();

const { data: existing, error: readError } = await db
  .from("regulation_changes")
  .select("id, source, change_type, item_no, name_ko, applies")
  .eq("field", DEMO_FIELD)
  .order("id");
if (readError) {
  console.error(`읽기 실패: ${readError.message}`);
  process.exit(1);
}

if (add) {
  console.log(`== 넣을 시험용 줄 ${DEMO_ROWS.length}개 (regulation_changes, field = '${DEMO_FIELD}')`);
  for (const r of DEMO_ROWS) console.log(`  [${r.change_type}] ${r.source} | ${r.item_no}. ${r.name_ko} | ${r.key} | 해당: ${r.applies}`);
  if (existing.length > 0) {
    console.log(`이미 시험용 줄이 ${existing.length}개 있어서 넣지 않습니다. 먼저 --remove 하세요.`);
    process.exit(1);
  }
  const { data, error } = await db.from("regulation_changes").insert(DEMO_ROWS).select("id");
  if (error) {
    console.error(`넣기 실패: ${error.message}`);
    process.exit(1);
  }
  console.log(`넣었습니다: id ${data.map((r) => r.id).join(", ")}`);
} else {
  console.log(`== 지울 시험용 줄 ${existing.length}개 (regulation_changes, field = '${DEMO_FIELD}' 인 줄만)`);
  for (const r of existing) console.log(`  id ${r.id} [${r.change_type}] ${r.source} | ${r.item_no}. ${r.name_ko} | 해당: ${r.applies}`);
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
