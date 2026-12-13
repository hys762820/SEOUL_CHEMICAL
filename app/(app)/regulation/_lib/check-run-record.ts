// 112단계(2026-12-11): 국내 확인(07:30) 묶음 기록과 메일 누락 막기. 서버에서만 쓴다(DB 는 부르는 쪽이 넘긴다 → 가짜 DB 로 시험).
// 1) 묶음 기록 regulation-check: 시작하자마자 collection_runs 에 "진행 중" 한 줄을 직접 넣고(공용 recordCollectionRun 은 줄 번호를 돌려주지 않아서),
//    끝나면 그 줄을 성공·실패·단계 시간·메일 결과로 고친다. 300초에 잘리면 "진행 중"이 남고, 다음 실행이 30분 넘은 "진행 중"을 "중단됨(시간 초과 추정)"으로 정리한다.
//    3일 연속 실패 세기(failure-streak.ts REGULATION_RUN_SOURCES)에는 넣지 않는다. 공용 표 구조는 그대로(우리가 넣은 줄만 고친다).
// 2) 메일 결과는 이 줄 note 에 남긴다("알림 모의 발송 …" 등 + "메일 줄 ~N": 메일에 넣은 변경 내역 줄 번호의 끝).
//    다음 메일은 그 번호 뒤에 저장됐지만 메일에 안 들어간 변경 내역(잘린 날 저장된 줄 등)을 같이 넣는다(같은 줄 두 번 X, 72시간 상한).
//    예전 기록(111단계 전)은 regulation-customs note 에 메일 결과가 있고 줄 번호가 없어, 그때는 끝 시각 뒤에 찾은 줄로 본다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { MAIL_RUN_NOTE_WORDS, isMailRunNote } from "./alert-outcome";
import type { AlertLawNotice } from "./alert";
import type { Change } from "./regulation-check";
import { GAZETTE_AD_FIELD, GAZETTE_SUPPLY_FIELD, isGazetteField } from "./gazette-view";
import { isBroadChangeField } from "./chem-broad";
import { withChangeItems } from "./change-items";
import { SUPPLY_NEW_FIELD } from "./supply-view";
import { TELL_AGAIN_DAYS, toldIdsOf, toldMark, type ToldFailure } from "./failure-mail";

export const CHECK_RUN_SOURCE = "regulation-check";
export const RUNNING_ERROR = "진행 중";
export const ABORTED_ERROR = "중단됨(시간 초과 추정)";
/** 이보다 오래된 "진행 중"은 중단된 것으로 본다(예약 실행 상한 300초보다 넉넉하게) */
export const STALE_RUNNING_MS = 30 * 60_000;
/** 국내 확인 시간 상한(112단계): 단계를 시작하기 전마다 보고, 넘었으면 남은 단계는 "시간 부족, 다음 날 이어서"(메일·기록에 30초를 남긴다) */
export const DOMESTIC_STEP_LIMIT_MS = 240_000;
/** 메일 단계에서 이 시각을 넘었으면 타법개정 원인 찾기(법령 API 추가 요청)를 건너뛴다 */
export const DOMESTIC_MAIL_LIMIT_MS = 270_000;
export const DOMESTIC_TIME_SKIP_NOTE = "시간 부족, 다음 날 이어서";
/** 메일 기간 상한(해외 OVERSEAS_MAIL_MAX_HOURS 와 같음) */
export const DOMESTIC_MAIL_MAX_HOURS = 72;

const MAIL_MARK = /메일 줄 ~(\d+)/;
const NOTICE_MARK = /메일 예고 줄 ~(\d+)/;

// ---------- 단계 시간 ----------

export type StepTime = { name: string; seconds: number | null; skipped?: boolean; failed?: boolean };

/** "단계 시간: 세관장확인 30초 · 화학 68초 · … · 기관 공지 건너뜀(시간 부족)" */
export function stepTimesText(steps: readonly StepTime[]): string {
  return (
    "단계 시간: " +
    steps.map((s) => `${s.name} ${s.skipped ? `건너뜀(${DOMESTIC_TIME_SKIP_NOTE})` : `${s.seconds ?? "-"}초${s.failed ? "(실패)" : ""}`}`).join(" · ")
  );
}

/** 묶음 기록의 마지막 note: 단계 시간 / 전체 / 메일 결과 / 메일 줄 번호 */
export function checkRunNote(r: {
  steps: readonly StepTime[];
  /** 113단계: 사이트별 묶음 시간(동시에 돌아 전체 시간은 가장 긴 묶음 + 메일) */
  lanes?: readonly { name: string; seconds: number }[];
  totalSeconds: number;
  mailNote: string;
  mailedUpTo: number | null;
  /** 메일에 넣은 입법·행정예고 줄(regulation_law_notices) 번호의 끝 */
  mailedNoticesUpTo?: number | null;
  /** 이번 메일로 알린 수집 장애(failure-mail.ts failureId) */
  toldFailures?: readonly string[];
  extra?: string;
}): string {
  return [
    stepTimesText(r.steps),
    r.lanes?.length ? `묶음 시간: ${r.lanes.map((l) => `${l.name} ${l.seconds}초`).join(" · ")}` : "",
    `전체 ${r.totalSeconds}초`,
    toldMark(r.toldFailures ?? []), // 끝 기록이 4000자에서 잘려도 남게 앞쪽에
    r.extra,
    r.mailNote,
    r.mailedUpTo != null ? `메일 줄 ~${r.mailedUpTo}` : "",
    r.mailedNoticesUpTo != null ? `메일 예고 줄 ~${r.mailedNoticesUpTo}` : "",
  ]
    .filter(Boolean)
    .join(" / ");
}

export const mailedUpToOf = (note: string | null | undefined): number | null => {
  const m = MAIL_MARK.exec(note ?? "");
  return m ? Number(m[1]) : null;
};

export const mailedNoticesUpToOf = (note: string | null | undefined): number | null => {
  const m = NOTICE_MARK.exec(note ?? "");
  return m ? Number(m[1]) : null;
};

// ---------- 묶음 기록(collection_runs 에 직접) ----------

/** 30분 넘은 "진행 중"을 "중단됨(시간 초과 추정)"으로. 고친 줄 수 */
export async function closeStaleRuns(db: SupabaseClient, now: Date): Promise<number> {
  const before = new Date(now.getTime() - STALE_RUNNING_MS).toISOString();
  const { data, error } = await db
    .from("collection_runs")
    .update({ error: ABORTED_ERROR, note: `${ABORTED_ERROR}: 예약 실행 상한(300초)에 잘린 것으로 봄. 끝나지 않은 단계의 기록이 없을 수 있음` })
    .eq("source", CHECK_RUN_SOURCE)
    .eq("error", RUNNING_ERROR)
    .lt("started_at", before)
    .select("id");
  if (error) throw new Error(`진행 중 기록 정리 실패: ${error.message}`);
  return (data ?? []).length;
}

/** 시작 기록("진행 중") 한 줄. 줄 번호(실패하면 null: 확인은 그대로 계속) */
export async function startCheckRun(db: SupabaseClient, startedAt: Date): Promise<number | null> {
  const at = startedAt.toISOString();
  const seoul = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(startedAt);
  const { data, error } = await db
    .from("collection_runs")
    .insert({ source: CHECK_RUN_SOURCE, started_at: at, finished_at: at, success: false, error: RUNNING_ERROR, item_count: null, note: `진행 중(시작 ${seoul})` })
    .select("id")
    .single();
  if (error) {
    console.error("[regulation-check] 시작 기록 실패:", error.message);
    return null;
  }
  return Number(data?.id ?? 0) || null;
}

/** 끝 기록: 그 줄을 고친다 */
export async function finishCheckRun(db: SupabaseClient, id: number, r: { success: boolean; error?: string | null; note: string; itemCount?: number }): Promise<void> {
  const { error } = await db
    .from("collection_runs")
    .update({ finished_at: new Date().toISOString(), success: r.success, error: r.error ?? null, note: r.note.slice(0, 4000), item_count: r.itemCount ?? null })
    .eq("id", id);
  if (error) console.error("[regulation-check] 끝 기록 실패:", error.message);
}

// ---------- 지난 메일 ----------

export type LastMail = { startedAt: string; finishedAt: string; upToId: number | null; noticeUpToId?: number | null; basis: string };

/**
 * 마지막으로 메일 단계를 마친 국내 확인(regulation-check 묶음 note, 예전 기록은 regulation-customs note 에 MAIL_RUN_NOTE_WORDS).
 * 72시간 안에 없으면 null(부르는 쪽이 72시간 전부터로).
 */
export async function loadLastMail(db: SupabaseClient, now: Date): Promise<LastMail | null> {
  const floor = new Date(now.getTime() - DOMESTIC_MAIL_MAX_HOURS * 3600_000).toISOString();
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, finished_at, note")
    .in("source", [CHECK_RUN_SOURCE, "regulation-customs"])
    .gte("started_at", floor)
    .lt("started_at", now.toISOString())
    .or(MAIL_RUN_NOTE_WORDS.map((w) => `note.like."*${w}*"`).join(","))
    .order("started_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`지난 메일 실행 읽기 실패: ${error.message}`);
  // 같은 실행의 묶음 줄과 예전 customs 줄이 같이 있으면 묶음 줄(줄 번호가 있음)
  const rows = (data ?? []).filter((r) => isMailRunNote(String(r.note ?? "")));
  const top = rows[0];
  if (!top) return null;
  const r = rows.find((x) => x.started_at === top.started_at && x.source === CHECK_RUN_SOURCE) ?? top;
  return { startedAt: String(r.started_at), finishedAt: String(r.finished_at), upToId: mailedUpToOf(String(r.note ?? "")), noticeUpToId: mailedNoticesUpToOf(String(r.note ?? "")), basis: r.source === CHECK_RUN_SOURCE ? "지난 메일 줄 번호 뒤" : "지난 메일 실행이 끝난 뒤" };
}

/** 최근 메일로 알린 수집 장애(묶음 기록 note). 다시 알리는 간격(TELL_AGAIN_DAYS)보다 하루 넉넉히 읽는다 */
export async function loadToldFailures(db: SupabaseClient, now: Date): Promise<ToldFailure[]> {
  const { data, error } = await db
    .from("collection_runs")
    .select("started_at, note")
    .eq("source", CHECK_RUN_SOURCE)
    .gte("started_at", new Date(now.getTime() - (TELL_AGAIN_DAYS + 1) * 86_400_000).toISOString())
    .lt("started_at", now.toISOString())
    .like("note", "%알린 장애%")
    .order("started_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`알린 장애 기록 읽기 실패: ${error.message}`);
  const seoulDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" });
  return (data ?? []).flatMap((r) => toldIdsOf(String(r.note ?? "")).map((id) => ({ id, day: seoulDay.format(new Date(String(r.started_at))) })));
}

// ---------- 메일에 안 들어간 변경 내역 ----------

/** 메일에 넣는 변경 내역 줄인지(이번 실행 메일과 같은 규칙: 과거 이력·화학 전반·관보 정정/화학 원료 줄은 메일 X) */
export function isMailableChangeRow(r: { field: string | null }): boolean {
  const f = String(r.field ?? "");
  if (f.startsWith("[과거 이력]")) return false;
  if (isBroadChangeField(f)) return false;
  if (isGazetteField(f) && f !== GAZETTE_AD_FIELD && f !== GAZETTE_SUPPLY_FIELD) return false;
  return true;
}

/** 매점매석 고시 줄 after_value 의 "제목에 우리 품목: 3. 인산, 7. 황산암모늄 · 적용대상에 우리 품목: …" 에서 품목 번호 */
export function supplyItemNosFromText(after: string | null | undefined): number[] {
  const out: number[] = [];
  for (const seg of String(after ?? "").split(" · ")) {
    if (!/우리 품목:/.test(seg)) continue;
    for (const m of seg.matchAll(/(?:^|[:,]\s*)(\d+)\.\s/g)) out.push(Number(m[1]));
  }
  return [...new Set(out)];
}

export type MissedRow = Change & { dbId: number; detectedAt: string };

/**
 * 지난 메일 뒤 저장됐지만 메일에 안 들어간 변경 내역(이번 실행이 넣은 줄은 뺀다: id <= floorId).
 * - 기준: 지난 메일 줄 번호(upToId) 뒤. 예전 기록(번호 없음)이면 그 실행이 끝난 뒤 찾은 줄(detected_at). 지난 메일이 없으면 72시간.
 * - 여러 품목: 관보 반덤핑·매점매석 공고는 관보 공고 표(regulation_gazette_notices.item_nos, pdf_path = key), 매점매석 고시는 after_value 글에서 되찾아
 *   change-items.ts 짝표에 적는다. 반덤핑(국가법령정보) 줄은 되찾을 칸이 없어 첫 품목(item_no)만 본다.
 */
export async function loadMissedChanges(
  db: SupabaseClient,
  opts: { now: Date; floorId: number; last: LastMail | null },
): Promise<{ rows: MissedRow[]; basis: string }> {
  const capIso = new Date(opts.now.getTime() - DOMESTIC_MAIL_MAX_HOURS * 3600_000).toISOString();
  let q = db
    .from("regulation_changes")
    .select("id, source, change_type, item_no, name_ko, key, field, before_value, after_value, applies, revised_on, effective_on, detected_at")
    .lte("id", opts.floorId)
    .order("id", { ascending: true })
    .limit(500);
  let basis: string;
  if (opts.last?.upToId != null) {
    q = q.gt("id", opts.last.upToId);
    basis = `지난 메일 줄 번호 ${opts.last.upToId} 뒤`;
  } else if (opts.last) {
    q = q.gt("detected_at", opts.last.finishedAt);
    basis = "지난 메일 실행이 끝난 뒤";
  } else {
    q = q.gte("detected_at", capIso);
    basis = `지난 메일 실행이 ${DOMESTIC_MAIL_MAX_HOURS}시간 안에 없어 ${DOMESTIC_MAIL_MAX_HOURS}시간`;
  }
  const { data, error } = await q;
  if (error) throw new Error(`메일에 안 들어간 변경 내역 읽기 실패: ${error.message}`);
  const raw = (data ?? []).filter((r) => isMailableChangeRow(r));
  // 72시간 상한: 번호로 찾은 경우에도 지난 메일이 72시간보다 오래면(실행 기록이 없던 날들) 72시간 안에 찾은 줄만
  const capped = opts.last ? raw : raw.filter((r) => String(r.detected_at) >= capIso);
  const rows: MissedRow[] = capped.map((r) => ({
    source: r.source,
    change_type: r.change_type,
    item_no: r.item_no == null ? null : Number(r.item_no),
    name_ko: r.name_ko,
    key: r.key,
    field: r.field,
    before_value: r.before_value,
    after_value: r.after_value,
    applies: r.applies,
    revised_on: r.revised_on ?? null,
    effective_on: r.effective_on ?? null,
    dbId: Number(r.id),
    detectedAt: String(r.detected_at),
  }));
  await recoverItemNos(db, rows);
  return { rows, basis };
}

/** 여러 품목 되찾기(위 설명). 실패해도 첫 품목 기준으로 둔다 */
async function recoverItemNos(db: SupabaseClient, rows: MissedRow[]): Promise<void> {
  for (const r of rows) if (r.field === SUPPLY_NEW_FIELD) withChangeItems(r, supplyItemNosFromText(r.after_value));
  const gz = rows.filter((r) => r.field === GAZETTE_AD_FIELD || r.field === GAZETTE_SUPPLY_FIELD);
  if (!gz.length) return;
  const { data, error } = await db.from("regulation_gazette_notices").select("pdf_path, item_nos").in("pdf_path", [...new Set(gz.map((r) => r.key))]);
  if (error) return;
  const byPath = new Map((data ?? []).map((d) => [String(d.pdf_path), ((d.item_nos ?? []) as unknown[]).map(Number)]));
  for (const r of gz) withChangeItems(r, byPath.get(r.key) ?? []);
}

// ---------- 메일에 안 들어간 입법·행정예고 ----------

/** 서울 날짜 YYYY-MM-DD */
const seoulDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);

export type MissedNotice = AlertLawNotice & { id: number; day: string };

/**
 * 놓친 예고 중 메일에 넣을 줄: 취소된 예고는 빼고, 의견 마감일이 있으면 마감이 아직 안 지난 것(오늘 마감 포함)만,
 * 마감일이 없으면(관보로만 받은 예고 등) 처음 찾은 지 72시간 안인 것만.
 */
export function isMailableNoticeRow(r: { status?: string | null; ends_on?: string | null; first_seen_at: string }, now: Date): boolean {
  if (r.status === "취소") return false;
  if (r.ends_on) return String(r.ends_on).slice(0, 10) >= seoulDay(now);
  return Date.parse(r.first_seen_at) >= now.getTime() - DOMESTIC_MAIL_MAX_HOURS * 3600_000;
}

/** 예고 표 한 줄을 메일 예고 모양으로(기관 공지 줄은 이번 실행 메일과 같게 "행정" + "제목 (기관)") */
export function noticeRowToAlert(r: { id: number; kind: string; title: string; ends_on: string | null; url: string; law_name: string; agency?: string | null; first_seen_at: string }): MissedNotice {
  const agency = r.kind === "기관";
  return {
    kind: r.kind === "입법" ? "입법" : "행정",
    title: agency && r.agency ? `${r.title} (${r.agency})` : r.title,
    endsOn: r.ends_on ? String(r.ends_on).slice(0, 10) : null,
    url: r.url,
    lawName: r.law_name,
    id: Number(r.id),
    day: seoulDay(new Date(r.first_seen_at)),
  };
}

/**
 * 지난 메일 뒤 예고 표(regulation_law_notices)에 처음 들어왔지만 메일에 안 들어간 예고(잘린 날 관보·기관 공지·입법예고가 저장한 줄).
 * - 기준: 묶음 기록의 "메일 예고 줄 ~N" 뒤. 예전 기록(번호 없음)은 그 실행이 끝난 시각 뒤 처음 찾은 줄. 지난 메일이 없으면 72시간.
 * - 이번 실행이 넣은 줄(번호 > 시작 때 번호 floorId)은 빼서 이번 실행 새 예고와 두 번 들어가지 않는다.
 * - 72시간 상한 대신 마감 기준(isMailableNoticeRow): 마감이 안 지난 예고는 늦게라도 넣는다.
 */
export async function loadMissedNotices(
  db: SupabaseClient,
  opts: { now: Date; floorId: number; last: LastMail | null },
): Promise<{ notices: MissedNotice[]; basis: string }> {
  let q = db
    .from("regulation_law_notices")
    .select("id, kind, title, ends_on, url, law_name, agency, status, first_seen_at")
    .lte("id", opts.floorId)
    .order("id", { ascending: true })
    .limit(500);
  let basis: string;
  if (opts.last?.noticeUpToId != null) {
    q = q.gt("id", opts.last.noticeUpToId);
    basis = `지난 메일 예고 줄 번호 ${opts.last.noticeUpToId} 뒤`;
  } else if (opts.last) {
    q = q.gt("first_seen_at", opts.last.finishedAt);
    basis = "지난 메일 실행이 끝난 뒤 처음 찾은 예고";
  } else {
    q = q.gte("first_seen_at", new Date(opts.now.getTime() - DOMESTIC_MAIL_MAX_HOURS * 3600_000).toISOString());
    basis = `지난 메일 실행이 ${DOMESTIC_MAIL_MAX_HOURS}시간 안에 없어 ${DOMESTIC_MAIL_MAX_HOURS}시간`;
  }
  const { data, error } = await q;
  if (error) throw new Error(`메일에 안 들어간 예고 읽기 실패: ${error.message}`);
  const notices = (data ?? [])
    .filter((r) => isMailableNoticeRow({ status: r.status, ends_on: r.ends_on, first_seen_at: String(r.first_seen_at) }, opts.now))
    .map((r) =>
      noticeRowToAlert({ id: Number(r.id), kind: String(r.kind), title: String(r.title), ends_on: r.ends_on ?? null, url: String(r.url), law_name: String(r.law_name ?? ""), agency: r.agency ?? null, first_seen_at: String(r.first_seen_at) }),
    );
  return { notices, basis };
}
