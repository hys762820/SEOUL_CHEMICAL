// 감시 법령·세관장확인 고시의 실제 개정 이력을 공식 API(국가법령정보)에서 불러와 변경 내역(regulation_changes)에 넣는다.
// 업무에 쓰는 기능이다(가짜 줄 아님). 처음 설치할 때 한 번 실행하고(regulation.md "처음 설치할 때 할 일"), 필요하면 기간을 바꿔 다시 실행한다.
// 줄은 field 앞에 '[과거 이력] '을 붙여 매일 비교 줄과 안에서만 구분한다(지우기 명령이 이것으로 동작하고, 화면에는 보이지 않는다).
//   --list-law       감시 법령 33건의 --since 이후 실제 개정 건수·최근 5건만 보여 준다(DB에 쓰지 않음).
//   --add-law        그 개정들을 field = '[과거 이력] 개정' 으로 넣는다(150건 넘으면 멈춤). 같은 key + 같은 after_value(판 부분) 줄이
//                    source='law' 에 이미 있으면(개정 이력이든 매일 법령 비교 줄이든) 넣지 않는다.
//   --remove-law     source='law' 이고 field 가 '[과거 이력] ' 로 시작하는 줄만 지운다.
//   --list-customs   세관장확인 고시 별표(HSK 10자리별 수입요건 표)의 --since 이후 판끼리 비교한 결과만 보여 준다(DB에 쓰지 않음).
//   --add-customs    그 결과를 source='customs', field='[과거 이력] <매일 비교 칸 이름>' 으로 넣는다(같은 줄은 넣지 않음).
//   --remove-customs source='customs' 이고 field 가 '[과거 이력] ' 로 시작하는 줄만 지운다.
//   --since=YYYY-MM-DD  공포(발령)일이 이 날 이후인 판만(기본 2025-01-01). --list-*, --add-* 에 쓴다.
//   --law=이름,이름   --list-law·--add-law 를 감시 목록 중 그 이름(정식 이름, 쉼표로 여럿)만으로(2026-12-04, 감시 고시 3개를 더할 때).
//                    --list-law 는 법령마다 "넣을 줄"(이미 있는 같은 줄 뺀 수)과 넣을 줄 전부도 보여 준다(DB 읽기만).
//   --list-notices   --since(기본 2026-01-01) 이후 공고된 입법예고·행정예고 중 감시 법령에 걸린 것과, 첫 화면 카드·최근 7일 숫자에 주는 영향만
//                    보여 준다(DB 읽기만, 2026-12-04). --add-notices 는 상세(예고 내용·담당 부서)까지 받아 regulation_law_notices 에 넣는다.
//                    처음 본 날 = 공고일 09:00(서울). 키: REGULATION_LAWMAKING_OC(신청할 때 등록한 IP 의 PC 에서만 됨).
//   --list-antidumping  덤핑방지관세 규칙(부령)·잠정덤핑방지관세 고시의 지금 목록을 받아 본문을 읽고 우리 품목과 맞춘 결과만 보여 준다(DB 읽기만, 2026-12-04 28단계).
//   --add-antidumping   그 결과를 regulation_antidumping_rules 에 넣는다. 표가 비어 있으면 기준만(변경 내역·메일 없음). 매일 확인과 같은 함수(antidumping.ts).
//   --list-bills     국회 법률안(22대, 감시 법률 11개): 기준으로 넣을 줄 수·단계별 건수·올해(--since, 기본 2026-01-01) 본회의 가결 목록과
//                    "법령 변경" 카드에 주는 영향만 보여 준다(DB 읽기만, 2026-12-04 30단계). --add-bills 는 그대로 넣는다:
//                    법률안 표에 기준(처음 본 날 = 제안일 09:00), 가결 안 이송·공포일(ALLBILL, 전부), 올해 본회의 가결은 변경 내역 "법령" 줄(처음 본 날 = 의결일 09:00).
//   --antidumping-rates  우리 품목에 걸린(끝나지 않은) 잠정 덤핑방지관세 고시 중 관세율 칸이 빈 것의 첨부 HWPX 에서 공급국·공급자·관세율을 읽어
//                    보여 준다(2026-12-04 31단계). --write 를 붙이면 rate_rows·rate_values 에 넣는다. 옛 HWP 뿐이면 "원문 확인"으로 둔다.
//   --list-agency-notices  식약처·농진청·관세청 누리집 행정예고 중 --since(기본 2026-01-01) 이후 감시 고시에 걸린 것(식약처는 상세로 게시일·의견 마감)을
//                    보여 준다(2026-12-04 31단계, DB 읽기만). --add-agency-notices 는 regulation_law_notices(kind '기관')에 넣는다(처음 본 날 = 게시일 09:00).
//   --list-gazette   전자관보(관보 목록 정보) 중 --since(기본 2026-01-01) 이후 제목 검색 "덤핑"·"무역위원회"·"정정"에서 고른 공고(우리 품목 무역위원회·덤핑 공고,
//                    감시 법령 정정 공고)를 보여 준다(2026-12-05 37단계, DB 읽기만). --add-gazette 는 regulation_gazette_notices 와 변경 내역에 넣는다
//                    (처음 본 날·변경 내역 날 = 발행일 09:00, 메일 없음).
//   --list-gazette-notices  전자관보(관보 목록 정보) --since(기본 2026-01-01) 이후 제목 "예고" 중 감시 법령·고시·덤핑방지관세 품목에 걸린 입법·행정예고와
//                    이미 있는지(부처+공고번호)·정정(원래 예고에 붙임)을 보여 준다(2026-12-09 83단계, DB 읽기만). --add-gazette-notices 는 새 줄만
//                    regulation_law_notices 에 넣는다(notice_seq "관보:…", 마감일 빈칸, 처음 본 날 = 발행일 09:00, 메일 없음). --add-notices(법제처)와 겹치지 않는다.
//   --list-designation  유해화학물질 지정 고시 3개(인체등유해성물질·제한물질·금지물질·사고대비물질, 2026-12-07 50단계 3)의 --since(기본 2026-01-01)
//                    이후 공포된 판마다 바로 앞 판과 목록 파일을 비교해, 지금 품목 목록 CAS 의 지정·해제·기준(농도) 변경(73단계) 표와 고시별 합계를 보여 준다(DB 읽기만).
//                    목록이 불완전한 판(물질 줄이 적거나 첨부가 개정고시안뿐)은 비교하지 않고 기준으로만 둔다.
//   --add-designation 그 지정·해제·기준 변경을 변경 내역에 넣는다(source 'law', field '[과거 이력] 유해화학물질 지정…', 감지일 = 공포일 09:00, 메일 없음,
//                    같은 CAS·고시·발령일·종류 줄이 있으면 넣지 않음). 실행 기록 regulation-designation 에 지금 판을 적어 매일 확인이 거기서 이어간다.
//   --migrate-law-past-field, --backfill-past-dates  (한 번짜리 정리, 2026-12-01 실행함) 예전 줄의 field·개정일·시행일 고치기.
// 실행 전에 무엇을 넣고 지우는지 먼저 보여 준다. 알림 메일은 보내지 않고 지금 기준표(regulation_law_versions 등)는 건드리지 않는다.
//
// 실행 (한 줄, 저장소 폴더에서):
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-law --since=2026-01-01
//   node --env-file-if-exists=.env.local --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "app/(app)/regulation/_lib/load-history.mjs" --add-customs --since=2026-01-01

import "./ts-hooks.mjs";

const argv = process.argv.slice(2);
const args = new Set(argv);
const listLaw = args.has("--list-law");
const addLaw = args.has("--add-law");
const removeLaw = args.has("--remove-law");
const listCustoms = args.has("--list-customs");
const addCustoms = args.has("--add-customs");
const removeCustoms = args.has("--remove-customs");
const migrateLawPastField = args.has("--migrate-law-past-field");
const backfillPastDates = args.has("--backfill-past-dates");
const listNotices = args.has("--list-notices");
const addNotices = args.has("--add-notices");
const listAntidumping = args.has("--list-antidumping");
const addAntidumping = args.has("--add-antidumping");
const listBills = args.has("--list-bills");
const addBills = args.has("--add-bills");
const antidumpingRates = args.has("--antidumping-rates");
const listAgency = args.has("--list-agency-notices");
const addAgency = args.has("--add-agency-notices");
const listGazette = args.has("--list-gazette");
const addGazette = args.has("--add-gazette");
const listGazetteNotices = args.has("--list-gazette-notices");
const addGazetteNotices = args.has("--add-gazette-notices");
const listDesignation = args.has("--list-designation");
const addDesignation = args.has("--add-designation");
const modes = [listDesignation, addDesignation, listLaw, addLaw, removeLaw, listCustoms, addCustoms, removeCustoms, migrateLawPastField, backfillPastDates, listNotices, addNotices, listAntidumping, addAntidumping, listBills, addBills, antidumpingRates, listAgency, addAgency, listGazette, addGazette, listGazetteNotices, addGazetteNotices];
if (modes.filter(Boolean).length !== 1) {
  console.error(
    "--list-law, --add-law, --remove-law, --list-customs, --add-customs, --remove-customs, --list-notices, --add-notices, --list-antidumping, --add-antidumping, --list-bills, --add-bills, --antidumping-rates, --list-agency-notices, --add-agency-notices, --list-gazette, --add-gazette, --list-gazette-notices, --add-gazette-notices, " +
      "--migrate-law-past-field, --backfill-past-dates 중 하나를 붙여 실행하세요(--since=YYYY-MM-DD 는 같이 붙일 수 있음).",
  );
  process.exit(2);
}
const sinceArg = argv.find((a) => a.startsWith("--since="))?.slice("--since=".length);
if (sinceArg !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(sinceArg)) {
  console.error("--since 형식은 YYYY-MM-DD 입니다.");
  process.exit(2);
}
/** 공포(발령)일이 이 날 이후인 판만 */
const since = sinceArg ?? "2025-01-01";
const lawNames = (argv.find((a) => a.startsWith("--law="))?.slice("--law=".length) ?? "")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);

const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
const db = createSupabaseAdminClient();

// ---- 유해화학물질 지정 고시 올해 이력(2026-12-07, 50단계 3) ----
if (listDesignation || addDesignation) {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const D = await import("./chem-designation.ts");
  const { loadItemList } = await import("./item-list.ts");
  const { recordCollectionRun } = await import("@/lib/shared/collection-runs");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC 가 없어 샘플만 나옵니다. 이력은 실제 키로 넣으세요.");
    process.exit(1);
  }
  const items = await loadItemList(db);
  const dSince = sinceArg ?? "2026-01-01";
  const startedAt = new Date();
  const r = await D.designationHistory(adapter, items, dSince, (l) => console.log(`  ${l}`));
  const { DESIGNATION_BROAD_FIELD } = await import("./chem-broad.ts");
  const { DESIGNATION_OR, fieldLike } = await import("./designation-view.ts");
  const { data: existing, error: existingError } = await db
    .from("regulation_changes")
    .select("key, field, name_ko, revised_on, change_type")
    .eq("source", "law")
    .or(`${DESIGNATION_OR},${fieldLike(DESIGNATION_BROAD_FIELD)}`); // 73단계: 괄호가 든 값이라 큰따옴표(감싸지 않으면 오류로 빈 결과였다)
  // 73단계: 읽기가 실패하면 멈춘다(빈 결과로 보고 같은 줄을 또 넣지 않게)
  if (existingError) throw new Error(`지정 고시 변경 내역 읽기 실패: ${existingError.message}`);
  // 73단계: 같은 줄 열쇠에 줄 종류(이력 앞머리 뺀 field)도
  const kindOf = (f) => String(f ?? "").replace("[과거 이력] ", "");
  const has = (c) =>
    (existing ?? []).some(
      (e) => e.key === c.key && e.name_ko === c.name_ko && e.change_type === c.change_type && kindOf(e.field) === kindOf(c.field) && String(e.revised_on ?? "").slice(0, 10) === c.revised_on,
    );
  const sum = new Map(); // 고시마다 우리 품목 지정·해제·기준 변경 수와 다른 물질 기준 변경 수(73단계)
  const toInsert = [];
  console.log(`\n[지정 고시 이력] ${dSince} 이후 공포된 판, 품목 ${items.length}개(CAS), 요청 약 ${r.calls}번`);
  console.log("고시 | 판(번호·발령·시행) | 품목 | 지정·해제 | 시행일 | 저장 여부");
  for (const row of r.rows) {
    const n = D.DESIGNATION_NOTICES.find((x) => x.name === row.notice);
    const ver = `제${row.version.promulgationNo}호 ${row.version.promulgatedOn} 발령 / ${row.version.effectiveOn ?? "-"} 시행`;
    const s = sum.get(n.short) ?? { versions: 0, compared: 0, add: 0, remove: 0, basis: 0, otherBasis: 0 };
    s.versions++;
    if (row.otherBasis != null) s.compared++;
    s.otherBasis += row.otherBasis ?? 0;
    for (const d of row.diffs) s[d.kind === "지정" ? "add" : d.kind === "해제" ? "remove" : "basis"]++;
    sum.set(n.short, s);
    if (row.otherBasis) console.log(`${n.short} | ${ver} | (다른 물질) | 기준 변경 ${row.otherBasis}종(보기용, 저장하지 않음) | - | -`);
    // 화학 전반(58단계): 다른 물질 새로 지정·해제 수 한 줄
    const broad = D.designationBroadChange(n, row.version, row.broad, true);
    if (broad) {
      const dup = has(broad);
      if (!dup) toInsert.push({ ...broad, detected_at: `${row.version.promulgatedOn}T09:00:00+09:00` });
      console.log(`${n.short} | ${ver} | (화학 전반) | ${broad.after_value} | ${row.version.effectiveOn ?? "-"} | ${dup ? "이미 있음" : addDesignation ? "넣음" : "넣을 줄"}`);
    }
    if (!row.diffs.length) {
      console.log(`${n.short} | ${ver} | - | 없음(${row.note}) | - | -`);
      continue;
    }
    for (const d of row.diffs) {
      const c = D.designationChange(n, row.version, d, true);
      const dup = has(c);
      if (!dup) toInsert.push({ ...c, detected_at: `${row.version.promulgatedOn}T09:00:00+09:00` });
      const what = d.kind === "기준 변경" ? `기준 변경: ${d.prevText} → ${d.text}` : `${d.kind}: ${d.text}`;
      console.log(`${n.short} | ${ver} | ${d.no}. ${d.nameKo} | ${what} | ${row.version.effectiveOn ?? "-"} | ${dup ? "이미 있음" : addDesignation ? "넣음" : "넣을 줄"}`);
    }
  }
  console.log("\n고시별 합계(73단계): 판 수 / 비교한 판 / 우리 품목 지정·해제·기준 변경 / 다른 물질 기준 변경");
  for (const [k, s] of sum) console.log(`  ${k}: 판 ${s.versions} / 비교 ${s.compared} / 지정 ${s.add} · 해제 ${s.remove} · 기준 변경 ${s.basis} / 다른 물질 기준 변경 ${s.otherBasis}종`);
  console.log(`지금 판(매일 확인이 이어갈 판): ${[...r.keys].map(([k, v]) => `${k}=${v}`).join(", ")}`);
  if (!addDesignation) {
    console.log(`\n--list-designation: DB에 쓰지 않았습니다(넣을 줄 ${toInsert.length}).`);
    process.exit(0);
  }
  if (toInsert.length) {
    const { error } = await db.from("regulation_changes").insert(toInsert);
    if (error) throw new Error(`지정 고시 이력 저장 실패: ${error.message}`);
  }
  await recordCollectionRun({ source: D.DESIGNATION_RUN_SOURCE, startedAt, success: true, itemCount: toInsert.length, note: D.designationNote(r.keys, ["올해 이력", `넣음 ${toInsert.length}`]) });
  console.log(`\n변경 내역 ${toInsert.length}줄을 넣고 collection_runs ${D.DESIGNATION_RUN_SOURCE} 1줄을 기록했습니다(메일 없음).`);
  process.exit(0);
}

// ---- 입법예고·행정예고 이력 (regulation_law_notices, 2026-12-04 27단계) ----
// --since 이후 공고된 예고 중 감시 법령에 걸린 것. --list-notices 는 넣을 줄과 첫 화면 카드·최근 7일 숫자에 주는 영향만 보여 준다
// (DB 읽기만, 상세 요청 없음). --add-notices 는 상세(예고 내용·담당 부서)까지 받아 넣는다. 알림 메일은 만들지 않는다.
if (listNotices || addNotices) {
  const { getLawmakingAdapter, LawmakingAccessError } = await import("../_adapters/lawmaking/index.ts");
  const { fetchNoticesSince, noticeFirstSeenAt, planNotices, saveNotices } = await import("./law-notices.ts");
  const { adNoticeMatcher, loadAdItemIndex } = await import("./antidumping.ts");
  const adMatch = adNoticeMatcher(await loadAdItemIndex(db)); // 덤핑방지관세 예고는 품목 이름으로(28단계)
  const { periodStart, SUMMARY_DAYS } = await import("./screen-data.ts");
  const adapter = getLawmakingAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAWMAKING_OC 가 없어 샘플만 나옵니다. 이력은 실제 키로 넣으세요.");
    process.exit(1);
  }
  const noticeSince = sinceArg ?? "2026-01-01";
  let plan;
  try {
    plan = await planNotices(db, await fetchNoticesSince(adapter, noticeSince), adMatch);
  } catch (e) {
    if (e instanceof LawmakingAccessError) {
      console.error(`멈춤: ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const pad = (s, n) => String(s ?? "").padEnd(n);
  console.log(`[예고 이력] ${noticeSince} 이후 공고, 받은 예고 ${plan.received}건(목록 요청 ${adapter.calls()}번) → 감시 법령에 걸림 ${plan.lines.length}건`);
  const count = (a) => plan.lines.filter((l) => l.action === a).length;
  console.log(`  새로 ${count("새로")} · 고침 ${count("고침")} · 그대로 ${count("그대로")} · 상세 받을 것 ${plan.lines.filter((l) => l.needDetail).length}건`);
  console.log("");
  console.log(["할 일", "종류", "공고일", "예고 기간            ", "상태", "법령", "예고명"].join(" | "));
  for (const l of plan.lines) {
    const n = l.notice;
    const st = n.status === "취소" ? "예고 취소" : n.status === "수정" ? "수정" : n.open ? "진행 중" : "종료";
    console.log(
      [pad(l.action + (l.changed.length ? `(${l.changed.join(",")})` : ""), 4), n.kind, n.noticedOn, `${n.startsOn}~${n.endsOn}`, pad(st, 5), l.law.name, n.title].join(" | "),
    );
  }
  // 첫 화면 카드·최근 7일: 카드와 변경 내역 숫자는 regulation_changes 만 센다(screen-data.ts loadSummary). 예고 표는 읽지 않는다.
  const since7 = periodStart(SUMMARY_DAYS, today);
  const lawCard = await db.from("regulation_changes").select("id").eq("source", "law").gte("detected_at", since7);
  const all7 = await db.from("regulation_changes").select("id").gte("detected_at", since7);
  if (lawCard.error || all7.error) throw new Error(`카드 숫자 읽기 실패: ${(lawCard.error ?? all7.error).message}`);
  const recent = plan.lines.filter((l) => noticeFirstSeenAt(l.notice.noticedOn, now) >= since7);
  const since7Day = new Date(new Date(since7).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  console.log("");
  console.log(`[첫 화면 카드·최근 7일] 기간 ${since7Day}~${today}`);
  console.log(`  "법령 변경" 카드 지금 ${lawCard.data.length}건 → 저장 뒤 ${lawCard.data.length}건(같음) / 최근 7일 변경 내역 전체 지금 ${all7.data.length}건 → ${all7.data.length}건(같음)`);
  console.log(`  예고는 따로 된 표(regulation_law_notices)에 들어가 카드·변경 내역 숫자를 바꾸지 않는다.`);
  console.log(`  처음 본 날(공고일 09:00)이 이 7일 안인 예고 ${recent.length}건: ${recent.map((l) => `${l.law.name}(${l.notice.noticedOn})`).join(", ") || "없음"}`);
  console.log(`    → 나중에 카드나 변경 내역에 예고를 넣기로 하면 이 건수만큼 늘어난다.`);
  if (listNotices) process.exit(0);

  const before = adapter.calls();
  try {
    const r = await saveNotices(db, adapter, plan, now);
    console.log(`\n저장: 새로 ${r.inserted} · 고침 ${r.updated} · 확인만 ${r.touched} · 상세 ${r.details}건(요청 ${adapter.calls() - before}번)`);
    for (const f of r.detailFailures) console.log(`  상세 실패(다음에 다시 받음): ${f}`);
  } catch (e) {
    if (e instanceof LawmakingAccessError) {
      console.error(`멈춤: ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
  process.exit(0);
}

// ---- 전자관보 공고 (2026-12-05 37단계) ----
if (listGazette || addGazette) {
  const { getGazetteAdapter } = await import("../_adapters/gazette/index.ts");
  const { applyGazette, decideGazette, fetchGazetteHistory, planGazette } = await import("./gazette.ts");
  const { loadItemList } = await import("./item-list.ts");
  const { kotraItemNames } = await import("./kotra-match.ts");
  const adapter = getGazetteAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_DATA_GO_KR_KEY 가 없어 샘플만 나옵니다.");
    process.exit(1);
  }
  const since = sinceArg ?? "2026-01-01";
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const got = await fetchGazetteHistory(adapter, since, today);
  const items = await loadItemList(db);
  const plan = await planGazette(db, got, items);
  console.log(`[관보] ${since} ~ ${today} 제목 검색으로 받은 관보 ${got.length}건(요청 ${adapter.calls()}번) → 고른 공고 ${plan.lines.length}건(새로 ${plan.changes.length})`);
  console.log("  새로 | 종류 | 발행일 | 발행기관 | 제목 | 걸린 까닭 | 관보");
  for (const l of plan.lines) {
    const kind = l.decision.keep === "ad" ? "가 무역위원회·덤핑(메일)" : l.decision.keep === "broad" ? "화학 전반(DB 에만)" : l.decision.keep === "supply" ? "다 매점매석·긴급수급조정(메일)" : "나 정정(변경 내역만)";
    console.log(`  ${l.isNew ? "새로" : "있음"} | ${kind} | ${l.item.publishedOn} | ${l.item.institution} | ${l.item.title} | ${l.decision.terms.join(", ")} | ${l.item.pdfUrl.slice(0, 60)}…`);
  }
  // 덤핑·무역위원회 공고 중 품목 이름이 없어 빠진 것(건수만)
  const names = kotraItemNames(items);
  const adOther = got.filter((g) => /덤핑|무역위원회/.test(g.title) && decideGazette(g, names).keep === null).length;
  console.log(`  (덤핑·무역위원회 공고 중 우리 품목 이름이 없어 뺀 것 ${adOther}건)`);
  if (listGazette) process.exit(0);
  const r = await applyGazette(db, plan, now, true);
  console.log(`\n저장: 새로 ${r.inserted} · 확인만 ${r.touched} · 변경 내역 ${plan.changes.length}줄`);
  process.exit(0);
}

// ---- 전자관보 입법·행정예고 (2026-12-09 83단계) ----
if (listGazetteNotices || addGazetteNotices) {
  const { getGazetteAdapter } = await import("../_adapters/gazette/index.ts");
  const { applyGazetteNotices, planGazetteNotices } = await import("./gazette-notices.ts");
  const { adNoticeMatcher, loadAdItemIndex } = await import("./antidumping.ts");
  const adapter = getGazetteAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_DATA_GO_KR_KEY 가 없어 샘플만 나옵니다.");
    process.exit(1);
  }
  const since = sinceArg ?? "2026-01-01";
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  // 제목 검색 "예고"(1000건씩, 요청 사이 1.1초 — 어댑터가 지킴)
  const got = (await adapter.list({ from: since, to: today, search: "예고" }, 20)).items;
  const plan = await planGazetteNotices(db, got, adNoticeMatcher(await loadAdItemIndex(db)));
  const n = (a) => plan.lines.filter((l) => l.action === a).length;
  console.log(`[관보 예고] ${since} ~ ${today} 제목 "예고" 관보 ${got.length}건(요청 ${adapter.calls()}번) → 감시 법령·고시·덤핑 걸림 ${plan.lines.length}건`);
  console.log(`  넣을 줄(새로) ${n("새로")} · 이미 있음(같은 부처·공고번호) ${n("있음")} · 정정(원래 예고에 붙임, 새 줄 없음) ${n("정정")}`);
  console.log("  상태 | 관보 발행일 | 종류 | 법령 | 부처 공고번호 | 예고명 | 붙은 예고");
  for (const l of plan.lines) console.log(`  ${l.action} | ${l.item.publishedOn} | ${l.t.kind} | ${l.law.name} | ${l.t.ministry} 제${l.t.no}호 | ${l.t.inner.slice(0, 70)}${l.attachedTo ? ` | → ${l.attachedTo.slice(0, 60)}` : ""}`);
  if (listGazetteNotices) {
    console.log("--list-gazette-notices 라 DB 에 쓰지 않았습니다.");
    process.exit(0);
  }
  const k = await applyGazetteNotices(db, plan, now, true);
  console.log(`\n저장: 관보 예고 ${k}줄(처음 본 날 = 관보 발행일 09:00, 메일 없음)`);
  process.exit(0);
}

// ---- 기관 누리집 행정예고 (2026-12-04 31단계) ----
if (listAgency || addAgency) {
  const { getAgencyNoticesAdapter } = await import("../_adapters/agency-notices/index.ts");
  const { applyAgencyNotices, fetchAgencyHistory, planAgencyNotices } = await import("./agency-notices.ts");
  const adapter = getAgencyNoticesAdapter();
  const since = sinceArg ?? "2026-01-01";
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const f = await fetchAgencyHistory(adapter, since, today);
  const plan = await planAgencyNotices(db, adapter, f.hits);
  console.log(`[기관 행정예고] ${since} 이후 검색으로 받은 글 ${f.received}건(요청 ${adapter.calls()}번) → 감시 고시에 걸림 ${plan.lines.length}건`);
  for (const e of [...f.errors, ...plan.errors]) console.log(`  실패: ${e}`);
  console.log("  할 일 | 기관 | 게시일 | 의견 마감 | 담당 부서 | 고시 | 제목 | 원문");
  for (const l of plan.lines) console.log(`  ${l.action} | ${l.notice.agency} | ${l.notice.postedOn ?? "-"} | ${l.notice.endsOn ?? "-"} | ${l.notice.department ?? "-"} | ${l.law.name} | ${l.notice.title} | ${l.notice.url}`);
  if (listAgency) process.exit(0);
  const r = await applyAgencyNotices(db, plan.lines, now);
  console.log(`\n저장: 새로 ${r.inserted} · 고침 ${r.updated} · 확인만 ${r.touched}`);
  process.exit(0);
}

// ---- 잠정 덤핑방지관세 고시 관세율 채우기 (2026-12-04 31단계) ----
if (antidumpingRates) {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { readAdRates, rateValuesOf } = await import("./antidumping.ts");
  const { AD_TABLE, adEnded } = await import("./antidumping-view.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC 가 없어 샘플만 나옵니다.");
    process.exit(1);
  }
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const { data, error } = await db.from(AD_TABLE).select("id, kind, name, version_key, period_end, matched_items, rate_rows").eq("kind", "고시").eq("is_active", true);
  if (error) throw new Error(error.message);
  const targets = data.filter((r) => (r.matched_items ?? []).length > 0 && !adEnded({ kind: r.kind, periodEnd: r.period_end }, today) && !(r.rate_rows ?? []).length);
  console.log(`[잠정 고시 관세율] 대상(우리 품목에 걸리고 끝나지 않았고 관세율 칸이 빈 고시) ${targets.length}건`);
  const results = [];
  for (const r of targets) {
    const { rows, files } = await readAdRates(adapter, r.version_key);
    console.log(`\n  ${r.name}\n  첨부: ${files.join(", ") || "없음"}`);
    if (!rows) console.log("  관세율 표 없음(HWPX 없음 또는 표 없음) → 원문 확인");
    else {
      console.log("  공급국 | 공급자 | 관세율(%)");
      for (const x of rows) console.log(`  ${x.country} | ${x.supplier} | ${x.rate}`);
      console.log(`  rate_values: ${JSON.stringify(rateValuesOf(rows))}`);
    }
    results.push({ id: r.id, rows });
  }
  if (!args.has("--write")) {
    console.log("\n보기만 했습니다(--write 없음, DB 쓰기 없음).");
    process.exit(0);
  }
  for (const x of results.filter((x) => x.rows)) {
    const { error: e2 } = await db.from(AD_TABLE).update({ rate_rows: x.rows, rate_values: rateValuesOf(x.rows) }).eq("id", x.id);
    if (e2) throw new Error(e2.message);
  }
  console.log(`\n저장했습니다: ${results.filter((x) => x.rows).length}건`);
  process.exit(0);
}

// ---- 국회 법률안 (regulation_law_bills, 2026-12-04 30단계) ----
if (listBills || addBills) {
  const fs = await import("node:fs");
  const { getAssemblyAdapter, AssemblyStopError } = await import("../_adapters/assembly/index.ts");
  const { applyBills, fetchBills, planBills } = await import("./law-bills.ts");
  const { periodStart, SUMMARY_DAYS } = await import("./screen-data.ts");
  const adapter = getAssemblyAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_ASSEMBLY_KEY 가 없어 샘플만 나옵니다. 실제 키로 실행하세요.");
    process.exit(1);
  }
  const billSince = sinceArg ?? "2026-01-01";
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  let found, received, plan;
  try {
    ({ found, received } = await fetchBills(adapter));
    plan = await planBills(db, found, { historySince: billSince, afterLimit: 1000 });
  } catch (e) {
    if (e instanceof AssemblyStopError) {
      console.error(`멈춤: ${e.message}`);
      process.exit(1);
    }
    throw e;
  }
  const n = (a) => plan.lines.filter((l) => l.action === a).length;
  console.log(`[국회 법률안] 22대, 감시 법률 ${11}개 이름으로 받은 의안 ${received}건(요청 ${adapter.calls()}번) → 우리 법률에 맞음 ${found.length}건(확인 필요 ${found.filter((b) => b.level !== "걸림").length})`);
  console.log(`  ${plan.firstRun ? "표가 비어 있음 → 기준으로 넣음(변경 내역·메일 없음)" : "기준 있음"} · 새로 ${n("새로")} · 단계 바뀜 ${n("단계 바뀜")} · 그대로 ${n("그대로")}`);
  const st = {};
  for (const l of plan.lines) st[l.bill.status] = (st[l.bill.status] ?? 0) + 1;
  console.log("  상태별:", JSON.stringify(st));
  console.log(`  이송·공포일을 물을 가결 안(ALLBILL): ${plan.afterTargets.length}건(요청 ${plan.afterTargets.length}번)`);
  console.log(`\n  변경 내역 "법령" 줄로 넣을 ${billSince} 이후 본회의 가결: ${plan.changes.length}건`);
  for (const c of plan.changes) console.log(`    ${c.revised_on} | ${c.name_ko} | ${c.after_value}`);
  const since7 = periodStart(SUMMARY_DAYS, today);
  const lawCard = await db.from("regulation_changes").select("id").eq("source", "law").gte("detected_at", since7);
  if (lawCard.error) throw new Error(lawCard.error.message);
  const add7 = plan.changes.filter((c) => new Date(`${c.revised_on}T09:00:00+09:00`).toISOString() >= since7);
  console.log(`\n  [첫 화면 "법령 변경" 카드] 지금 ${lawCard.data.length}건 → 넣은 뒤 ${lawCard.data.length + add7.length}건 (+${add7.length}: ${add7.map((c) => `${c.name_ko} ${c.revised_on}`).join(", ") || "없음"})`);
  const listFile = argv.find((a) => a.startsWith("--out="))?.slice("--out=".length);
  if (listFile) {
    const lines = ["의안번호\t의안명\t걸린 법률\t구분\t제안자\t제안일\t소관위\t지금 단계\t단계 날짜\t상태\t상세 링크", ...plan.lines.map((l) => [l.bill.billNo, l.bill.billName, l.bill.law, l.bill.level, l.bill.proposer, l.bill.proposeDt, l.bill.committee, l.bill.stage, l.bill.stageOn ?? "", l.bill.status, l.bill.linkUrl].join("\t"))];
    fs.writeFileSync(listFile, "\uFEFF" + lines.join("\n"));
    console.log(`  넣을 줄 전부: ${listFile}`);
  }
  if (listBills) process.exit(0);
  const before = adapter.calls();
  const r = await applyBills(db, adapter, plan, now, { history: true });
  console.log(`\n저장: 새로 ${r.inserted} · 고침 ${r.updated} · 확인만 ${r.touched} · 이송·공포일 ${r.after}건(요청 ${adapter.calls() - before}번) · 변경 내역 ${r.changes}건`);
  process.exit(0);
}

// ---- 덤핑방지관세 (regulation_antidumping_rules, 2026-12-04 28단계) ----
if (listAntidumping || addAntidumping) {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { applyAntidumping, fetchAdList, loadAdItemIndex, loadAdRows, planAntidumping, readAdRates } = await import("./antidumping.ts");
  const { adEnded, adPeriod, adRateText } = await import("./antidumping-view.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC 가 없어 샘플만 나옵니다. 실제 키로 실행하세요.");
    process.exit(1);
  }
  const now = new Date();
  const today = new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  const existing = await loadAdRows(db);
  if (existing === null) {
    console.error("regulation_antidumping_rules 표가 아직 없습니다(migration 먼저).");
    process.exit(1);
  }
  const found = await fetchAdList(adapter);
  const plan = await planAntidumping({
    existing,
    found,
    index: await loadAdItemIndex(db),
    today,
    readBody: (f) => adapter.getBodyText(f.kind === "부령" ? "law" : "admrul", f.version.versionKey),
    readRates: async (f) => (await readAdRates(adapter, f.version.versionKey)).rows,
    progress: (t) => process.stderr.write(`\r${t}`.padEnd(40)),
  });
  process.stderr.write("\n");
  const n = (a) => plan.lines.filter((l) => l.action === a).length;
  console.log(`[덤핑방지관세] 부령 ${found.filter((f) => f.kind === "부령").length} + 잠정 고시 ${found.filter((f) => f.kind === "고시").length} = ${found.length}건, 본문 읽음 ${plan.bodyReads}번(실패 ${plan.bodyFailures.length})`);
  console.log(`  ${plan.firstRun ? "표가 비어 있음 → 기준만 저장(변경 내역·메일 없음)" : "기준 있음"} · 새로 ${n("새로")} · 개정 ${n("개정")} · 그대로 ${n("그대로")} · 목록에서 빠짐 ${plan.gone.length} · 변경 내역 ${plan.changes.length}건`);
  for (const f of plan.bodyFailures) console.log(`  본문 실패: ${f}`);
  const hit = plan.lines.filter((l) => l.matched.length > 0);
  console.log(`  우리 품목에 걸림 ${hit.length}건, 없음 ${plan.lines.length - hit.length}건`);
  for (const l of hit) {
    const p = l.parsed;
    const r = { kind: l.found.kind, periodEnd: p?.periodEnd ?? null, periodStart: p?.periodStart ?? null, periodText: p?.periodText ?? null, effectiveOn: l.found.version.effectiveOn };
    const per = adPeriod(r);
    console.log(
      `   - ${l.found.kind} | ${l.found.version.name} | 물품 ${p?.goods || "원문 확인"} | 공급국 ${p?.countries || "원문 확인"} | 관세율 ${adRateText(p?.rateValues ?? [])}` +
        ` | 기간 ${per.kind === "unknown" ? "원문 확인" : `${per.start ?? "?"}~${per.end}`}${adEnded(r, today) ? " (끝남)" : ""}` +
        ` | ${l.matched.map((m) => `${m.level} ${m.no}번(HS ${m.hs.join(",") || "-"}, 이름 ${m.names.join(",") || "-"})`).join(" / ")}`,
    );
  }
  for (const c of plan.changes) console.log(`  [변경 내역] ${c.field} | ${c.name_ko} | 품목 ${c.item_no}번`);
  if (listAntidumping) process.exit(0);
  await applyAntidumping(db, plan, now);
  console.log(`\n저장했습니다: 표 ${plan.lines.length}줄(끔 ${plan.gone.length}), 변경 내역 ${plan.changes.length}건.`);
  process.exit(0);
}

// ---- 세관장확인 개정 이력 (field = '[과거 이력] ' + 매일 비교 칸 이름) ----
// 세관장확인 고시 별표(HSK 10자리별 수입요건 표)의 --since 이후 판과 그 바로 앞 판을 차례로 비교해
// 우리 코드(items.ts 후보 + 품목 설정의 지금 코드)의 추가·삭제·값 변경을 regulation_changes 에 넣는다.
// regulation_customs_requirements(지금 기준)는 건드리지 않고, 알림 메일도 만들지 않는다.
if (listCustoms || addCustoms) {
  const path = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { loadItemList } = await import("./item-list.ts");
  const ITEMS = await loadItemList(db); // 지금 품목 목록(기본 28종 + 추가 품목)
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
  const ourCodes = new Set(ITEMS.flatMap((it) => [...it.hsk10.map((h) => h.code), ...activeCodes(it, settings.get(it.no))]));
  const lookup = buildItemLookup(itemsForLookup(settings, ITEMS), ITEMS);

  const versions = await listNoticeVersions(adapter, since);
  console.log(`== 세관장확인 고시 판 (${since} 이후 판 + 바로 앞 판, 우리 코드 ${ourCodes.size}개)`);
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
  if (listCustoms) process.exit(0);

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
  console.log(`regulation_changes 전체: ${count}줄 (법령 개정 이력 ${lawPast} + 세관장확인 개정 이력 ${customsPast} + 그 밖 ${count - lawPast - customsPast})`);
  process.exit(0);
}

if (removeCustoms) {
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

// ---- 법령 개정 이력 (field = '[과거 이력] 개정') ----
// 감시 법령 33건의 실제 개정 이력(--since 이후)을 regulation_changes에 넣는다/지운다/보여 준다.
// 세관장확인 과거 이력과 같은 방식: 매일 법령 비교의 칸 이름 "개정" 앞에 '[과거 이력] '을 붙인다.
// revised_on·effective_on = 그 판의 공포(발령)일·시행일. detected_at은 그 판의 공포(발령)일자 09:00 서울 시간(감지일로는 보이지 않는다).
// 알림 메일은 보내지 않는다. regulation_law_versions는 건드리지 않는다.
const PAST_PREFIX_ALL = "[과거 이력] ";
const PAST_FIELD = `${PAST_PREFIX_ALL}개정`;
const OLD_PAST_FIELD = "과거 이력"; // 예전 법령 과거 이력 field (--migrate-law-past-field 로 바꾼다)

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

if (listLaw || addLaw) {
  const { getLawAdapter } = await import("../_adapters/law-go-kr/index.ts");
  const { versionText } = await import("./law-check.ts");
  const { buildPastHistory } = await import("./law-history.ts");
  const adapter = getLawAdapter();
  if (adapter.source !== "real") {
    console.error("REGULATION_LAW_OC가 없어 실제 개정 이력을 불러올 수 없습니다.");
    process.exit(1);
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const { LAW_WATCH } = await import("./law-watch.ts");
  const unknown = lawNames.filter((n) => !LAW_WATCH.some((w) => w.name === n));
  if (unknown.length) {
    console.error(`감시 목록에 없는 이름: ${unknown.join(", ")}`);
    process.exit(2);
  }
  // 할당관세 규정(54단계): 개정이 잦고 대부분 다른 품목이라, 매일 확인처럼 우리 품목 대상·세율이 바뀐 개정만 남긴다(run-check.ts).
  // 이력 불러오기는 그 비교를 하지 않으므로 할당관세 규정은 건너뛴다(--list-law 도 넣을 줄로 보이지 않게).
  const { TARIFF_QUOTA_LAW } = await import("./tariff-quota.ts");
  const picked = lawNames.length ? LAW_WATCH.filter((w) => lawNames.includes(w.name)) : LAW_WATCH;
  const watch = picked.filter((w) => w.name !== TARIFF_QUOTA_LAW);
  if (watch.length < picked.length) {
    console.log(`건너뜀: ${TARIFF_QUOTA_LAW} — 이력은 우리 품목(대상·세율)이 바뀐 판만 넣어야 해서 이 명령으로 넣지 않습니다. 매일 확인이 같은 규칙으로 남깁니다.`);
  }
  if (watch.length === 0) process.exit(0);
  if (lawNames.length) console.log(`대상: ${watch.map((w) => w.name).join(", ")} (--law)`);
  const { perWatch, failures } = await buildPastHistory(adapter, {
    from: since,
    to: today,
    watch,
    onProgress: (t) => process.stderr.write(`\r${t}`.padEnd(60)),
  });
  process.stderr.write("\r" + " ".repeat(60) + "\r");

  const all = perWatch.flatMap((p) => p.revisions);
  console.log(`== ${since} 이후 개정 (감시 ${perWatch.length + failures.length}건)`);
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
  if (listLaw) {
    // 읽기만: 법령마다 넣을 줄 수와 넣을 줄 전부(오래된 순)
    const per = new Map();
    for (const r of toInsert) per.set(r.name_ko, [...(per.get(r.name_ko) ?? []), r]);
    for (const [name, list] of per) {
      console.log(`  [${name}] ${list.length}줄`);
      for (const r of [...list].reverse()) console.log(`    ${r.detected_at.slice(0, 10)} | ${r.before_value} → ${r.after_value}`);
    }
    console.log("--list-law 라 DB 에 쓰지 않았습니다.");
    process.exit(failures.length ? 1 : 0);
  }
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
  console.log(`regulation_changes 전체: ${count}줄 (그중 법령 개정 이력 ${pastCount}줄)`);
  process.exit(0);
}

if (removeLaw) {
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
