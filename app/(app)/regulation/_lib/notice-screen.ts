// /regulation 화면에 보여 줄 입법예고·행정예고(regulation_law_notices)를 읽는다(2026-12-04, 27단계). 서버에서만 쓴다(secret 키 클라이언트).
// - 관련 법령 탭: 모든 예고(예고 내용 원문 빼고) → 법령 묶음에 붙인다(law-groups.ts).
// - 변경 내역 탭 구분 "예고": 기간(처음 본 날 = 공고일 09:00)·적용 여부·품목(관련 품목 법령)으로 거르고 변경 내역과 같은 정렬·쪽 나눔.
//   첫 화면 카드 숫자에는 넣지 않는다(카드는 regulation_changes 만 센다).
// - 화면 마지막 확인 줄: 매일 확인의 예고 단계 기록(collection_runs source regulation-lawmaking).

import type { SupabaseClient } from "@supabase/supabase-js";
import { NOTICES_TABLE } from "./law-notices";
import type { RunRecord } from "./failure-streak";
import { isGazetteNoticeSeq } from "./gazette-notices";
import { DESIGNATION_OR } from "./designation-view";
import { noticeMentions, type DesignationRef } from "./item-mention";
import { loadItemList } from "./item-list";
import { LAW_WATCH, lawApplies } from "./law-watch";
import { noticeRole, noticeState } from "./notice-view";
import type { NoticeView } from "./notice-view";
import { compareForList, inPeriod, PAGE_SIZE, pageForSel } from "./screen-data";
import type { ListSort } from "../_components/view";
import type { ListQuery, PeriodRange } from "./screen-data";

export const NOTICE_RUN_SOURCE = "regulation-lawmaking";

import { lawVersionUrls } from "../_adapters/law-go-kr";
import { LAW_TABLE } from "./law-check";

type Version = { kind: string; name: string; promulgated_on: string; promulgation_no: string; effective_on: string | null };

export function nextPublication(n: NoticeView, versions: Version[], today: string) {
  const end = n.endsOn;
  if (!end || !n.noticedOn || end < n.noticedOn || noticeState(n, today).kind !== "closed") return;
  const kind = n.kind === "입법" ? "law" : "admrul";
  const v = versions.filter((v) => v.kind === kind && v.name === n.lawName && v.promulgation_no &&
    v.promulgated_on > end && v.promulgated_on <= today)
    .sort((a, b) => a.promulgated_on.localeCompare(b.promulgated_on))[0];
  if (!v) return;
  return { date: v.promulgated_on, no: v.promulgation_no, effective: v.effective_on,
    url: lawVersionUrls(kind, n.lawName, v.promulgation_no, v.promulgated_on).page };
}

const COLUMNS = "id, kind, notice_seq, title, url, law_name, ministry, department, noticed_on, starts_on, ends_on, status, first_seen_at, content_at, agency";

function day(v: unknown): string | null {
  return v == null ? null : String(v).slice(0, 10);
}

function toView(r: Record<string, unknown>): NoticeView {
  // 기관 누리집 행정예고(kind '기관')는 화면에서 행정예고와 같이 보이고, 구분 자리에 기관 이름이 붙는다
  const kind = r.kind === "행정" || r.kind === "기관" ? "행정" : "입법";
  const lawName = String(r.law_name);
  return {
    id: Number(r.id),
    kind,
    title: String(r.title),
    url: String(r.url),
    lawName,
    role: noticeRole(lawName, kind),
    // 시행령·시행규칙의 해당 여부는 상위 법률과 같다(law-watch.ts 가 이미 그렇게 정해 둠). 목록에 없는 이름이면 이름으로 다시 계산
    applies: LAW_WATCH.find((w) => w.name === lawName)?.applies ?? lawApplies(lawName),
    ministry: String(r.ministry ?? ""),
    department: r.department == null ? null : String(r.department),
    noticedOn: day(r.noticed_on),
    startsOn: day(r.starts_on),
    endsOn: day(r.ends_on),
    status: r.status === "수정" || r.status === "취소" ? r.status : "",
    agency: r.kind === "기관" ? String(r.agency ?? "") || null : null,
    fromGazette: isGazetteNoticeSeq(String(r.notice_seq ?? "")),
    firstSeenAt: String(r.first_seen_at),
    hasContent: r.content_at != null,
  };
}

/**
 * 예고 전부(예고 내용 원문은 화면에 넘기지 않는다). 표가 아직 없으면 빈 목록(화면은 예고 칸 없이 그린다).
 * 70단계: 저장된 예고 내용(content_text)에서 우리 품목을 찾아 mentionNote("품목 언급: ○○" / "품목 언급 없음")만 붙인다(요청 없음).
 */
export async function loadNotices(db: SupabaseClient): Promise<NoticeView[]> {
  const out: NoticeView[] = [];
  const items = await loadItemList(db);
  const refs: DesignationRef[] = [];
  const { data: records, error: refError } = await db.from("regulation_changes")
    .select("item_no,key,name_ko,after_value").eq("source", "law").or(DESIGNATION_OR)
    .not("item_no", "is", null).like("after_value", "%고유번호%");
  if (refError) console.warn("예고 고유번호 대조 불가", refError.code);
  for (const r of records ?? []) {
    const id = String(r.after_value).match(/고유번호\s*(\d{4}-\d{1,2}-\d{1,6})\)/)?.[1];
    if (id) refs.push({ no: Number(r.item_no), law: r.name_ko, cas: r.key, id });
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(NOTICES_TABLE).select(`${COLUMNS}, content_text`).order("id").range(from, from + 999);
    if (error) {
      if (error.code === "PGRST205" || error.code === "42P01") return [];
      throw new Error(`예고 읽기 실패: ${error.message}`);
    }
    out.push(
      ...(data ?? []).map((r) => ({
        ...toView(r),
        ...noticeMentions(r.content_text, String(r.title), String(r.law_name), items, refs),
      })),
    );
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** outside = 검색(?q=)이 있을 때만: 검색에는 걸리지만 기간 밖이라 빠진 예고 수(61단계) */
export type NoticesPage = { rows: NoticeView[]; total: number; page: number; pageCount: number; pageSize: number; attention?: { due: number; unknown: number; dueId?: number; unknownId?: number }; outside?: number };

/**
 * 예고 목록 정렬(2026-12-05: 정렬 기준 = 날짜 칸 "의견 마감"). new = 마감 가까운 순(기본), old = 마감 먼 순(예전 ?sort=old).
 * 진행 중(마감이 오늘 이후)인 예고가 먼저, 마감이 지났거나 취소된 예고는 방향과 상관없이 그 뒤, 마감일이 없는 줄은 맨 뒤.
 * 가까운 순은 진행 중은 마감 이른 것부터·지난 것은 최근에 마감된 것부터(오늘에서 가까운 것부터), 먼 순은 그 반대. 같으면 공고일 최신 → id.
 */
export function compareByDeadline(a: NoticeView, b: NoticeView, sort: ListSort, today: string): number {
  const group = (n: NoticeView) => (!n.endsOn ? 2 : noticeState(n, today).kind === "open" ? 0 : 1);
  const ga = group(a);
  const gb = group(b);
  if (ga !== gb) return ga - gb;
  if (ga < 2 && a.endsOn !== b.endsOn) {
    const asc = (a.endsOn ?? "").localeCompare(b.endsOn ?? "");
    const near = ga === 0 ? asc : -asc; // 진행 중은 이른 마감이, 지난 것은 늦은 마감이 오늘에서 가깝다
    return sort === "old" ? -near : near;
  }
  return compareForList({ ...a, detectedAt: a.firstSeenAt }, { ...b, detectedAt: b.firstSeenAt }, "new");
}

/** 변경 내역 탭 구분 "예고" 한 쪽. 변경 내용(type) 거르기는 예고에 없어서 쓰지 않는다. */
export async function loadNoticesPage(
  db: SupabaseClient,
  opts: {
    query: Pick<ListQuery, "applies" | "sort" | "items" | "itemLawNames">;
    range: PeriodRange;
    page: number;
    pageSize?: number;
    match?: (n: NoticeView) => boolean; // 검색창(61단계, ?q=): true 인 예고만
    sel?: string | null; // 고른 줄(?sel=, 75단계): 있으면 그 줄이 있는 쪽
  },
): Promise<NoticesPage> {
  const size = opts.pageSize ?? PAGE_SIZE;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const laws = new Set(opts.query.itemLawNames);
  const hits = (await loadNotices(db))
    .filter((n) => !opts.query.applies || n.applies === opts.query.applies)
    .filter((n) => opts.query.items.length === 0 || laws.has(n.lawName) || n.mentionNos?.some(no => opts.query.items.includes(no)))
    .filter((n) => !opts.match || opts.match(n));
  // 기간은 시각 값으로 비교한다(DB 글자 "+00:00" 과 기간 글자 "Z" 가 달라서, 61단계에 고침)
  const rows = hits.filter((n) => inPeriod(n.firstSeenAt, opts.range)).sort((a, b) => compareByDeadline(a, b, opts.query.sort, today));
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  // 75단계: 고른 줄(?sel=)이 있으면 그 줄이 있는 쪽(메일 [자세히 보기])
  const page = pageForSel(rows.map((n) => String(n.id)), opts.sel, size) ?? Math.min(Math.max(1, opts.page), pageCount);
  const visible = rows.slice((page - 1) * size, page * size);
  const closed = visible.filter((n) => noticeState(n, today).kind === "closed");
  if (closed.length) {
    const { data, error } = await db.from(LAW_TABLE).select("kind,name,promulgated_on,promulgation_no,effective_on")
      .in("name", [...new Set(closed.map((n) => n.lawName))])
      .gt("promulgated_on", closed.map((n) => n.endsOn!).sort()[0]).lte("promulgated_on", today).order("promulgated_on");
    if (error) console.warn("후속 공포·발령 조회 실패", error.code);
    else for (const n of closed) n.followUp = nextPublication(n, data ?? [], today);
  }
  const due = rows.filter((n) => {
    const state = noticeState(n, today);
    return state.kind === "open" && state.dDay <= 7;
  }).sort((a, b) => compareByDeadline(a, b, "new", today));
  const unknown = rows.filter((n) => noticeState(n, today).kind === "check");
  return {
    rows: visible,
    attention: { due: due.length, unknown: unknown.length, dueId: due[0]?.id, unknownId: unknown[0]?.id },
    total,
    page,
    pageCount,
    pageSize: size,
    ...(opts.match ? { outside: hits.length - rows.length } : {}),
  };
}

/** 최신순 실행 기록에서 출처별로 확인한다. 관보가 입법센터의 마감일을 대신하지 않는다. */
export function noticeGaps(runs: RunRecord[], domestic: string | null, now = Date.now()) {
  return [
    [NOTICE_RUN_SOURCE, "국민참여입법센터"],
    ["regulation-assembly", "국회 법률안"],
    ["regulation-gazette", "전자관보"],
  ].flatMap(([source, label]) => {
    const history = runs.filter((r) => r.source === source);
    const latest = history[0];
    const last = history.find((r) => r.success)?.startedAt;
    const day = (iso: string) => Math.floor((Date.parse(iso) + 9 * 3600000) / 86400000);
    if (latest?.success && last && (!domestic || day(last) >= day(domestic)) && now - Date.parse(last) <= 26 * 3600000) return [];
    return [{ source, label, last, reason: !latest ? "최근 기록 없음" : latest.success ? "수집 지연" : "수집 실패 또는 건너뜀" }];
  });
}
