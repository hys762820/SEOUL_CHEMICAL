// 베트남 정부 포털 법령 초안 의견수렴(www.chinhphu.vn) 수집 판단(2026-12-10, 11단계). 요청은 넘겨받은 어댑터로만, DB 는 읽기·(승인 뒤) 쓰기 함수만 둔다.
// 06:30 해외 확인(SITES)·예약 경로에는 연결하지 않았다(정기 수집은 별도 승인 뒤). 실행은 run-vn-drafts.mjs(기본 dry-run).
//
// 범위: 포털 공통 목록에 게시된 초안을 부처 제한 없이 모두(각 부처 자체 사이트에만 올린 초안은 포함 여부 미확인 → 모두라고 하지 않는다).
// 저장 줄(source vn-chinhphu-draft, 문서 종류 "의견수렴 초안"):
//   제목·원문 링크(상세)·담당 부처(issuer, 상세 소개 문장, 못 읽으면 빈 값 = 화면 "부처 미확인")·게시일(published_on, date_basis "게시일").
//   의견수렴 기간·포털 구분·첨부는 새 칸 comment_from·comment_to·comment_status·attachments(migration 초안). 시행일(effective_on)은 늘 비움.
//   시작일이 비면 비운 채(게시일로 채우지 않음). 마감일은 원문 값 그대로(7970 의 2027-12-11 처럼 이상하면 dry-run 에서 "날짜 확인").
// 초안 아닌 게시물: 제목이 "Bản tổng hợp …"(의견 종합본)·"Báo cáo tổng hợp …" 등 근거가 분명한 것만 뺀다. "Dự thảo …" 로 시작하지 않는 나머지는 저장하되 "확인 대상".
// 알림(기존 해외 알림 재사용): 우리 품목(베트남어·영어 이름·HS, congbaoItemHits) 또는 화학 규제 단어(broadJudgeVi)가 걸린 초안만.
//   - 새 초안 → 처음 본 날 = 찾은 시각(카드·메일 한 번). 관련 없는 초안은 걸린 말 "알림 대상 아님" → 목록에는 보이고 카드·메일·"새 문서"에는 안 넣는다.
//   - 마감일 변경(관련 초안만) → 처음 본 날을 찾은 시각으로, 걸린 말 "마감일 변경" → 한 번. 첨부만 바뀜·기간이 지나 마감(구분만 바뀜)은 값만 고치고 알림 없음.
//   - 처음 기준 등록(이력 수집, 또는 이 출처 줄이 하나도 없는 첫 실행)은 걸린 말 "기준 등록" → 알림 없음. 같은 값으로 다시 돌리면 바뀌는 것 없음.
// 상세 요청은 새 문서 ID 만(부처·게시일). 실패하면 목록 값으로 저장하고 걸린 말 "상세 미확인" → 다음 실행에서 다시(하루 상한 DETAIL_RETRY_PER_RUN).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { DraftAdapter, DraftAttachment, DraftDetail, DraftListItem, DraftListPage } from "../_adapters/overseas/vn-chinhphu/types";
import { broadJudgeVi } from "./chem-broad";
import type { ListItem } from "./item-list";
import { congbaoItemHits } from "./vn-congbao";

// 문자열 형식: 06:30 해외 확인 출처(OverseasSource)에 넣지 않아 화면의 source 와 비교할 수 있게
export const DRAFT_SOURCE: string = "vn-chinhphu-draft";
export const DRAFT_KIND = "의견수렴 초안";
const TABLE = "regulation_overseas_docs";
/** 걸린 말 표식 */
export const DRAFT_LABEL = {
  chem: "화학 규제 관련",
  baseline: "기준 등록",
  notRelevant: "알림 대상 아님",
  deadline: "마감일 변경",
  detailMissing: "상세 미확인",
  review: "초안 여부 확인",
} as const;
/** 한 번 실행에서 상세를 다시 묻는 옛 줄 수 상한 */
export const DETAIL_RETRY_PER_RUN = 5;

/** 제목으로 본 게시물 종류: 초안 / 초안 아님(근거 분명, 저장 안 함) / 확인 대상(저장하되 표시) */
export function classifyDraftTitle(title: string): "draft" | "summary" | "review" {
  if (/^\s*D[ựu]\s+th[ảa]o\b/i.test(title)) return "draft";
  if (/^\s*(Bản tổng hợp|Bảng tổng hợp|Báo cáo tổng hợp|Tổng hợp ý kiến|Báo cáo tiếp thu)/i.test(title)) return "summary";
  return "review";
}

/** 목록 줄의 게시물 종류: 제목이 의견 종합본이어도 첨부에 초안 파일(du-thao…·duthao…)이 있으면 근거가 분명하지 않아 "확인 대상"(예: 7969) */
export function draftKindOf(it: Pick<DraftListItem, "title" | "attachments">): "draft" | "summary" | "review" {
  const k = classifyDraftTitle(it.title);
  return k === "summary" && it.attachments.some((a) => /(^|[^a-z])du-?thao/i.test(a.name)) ? "review" : k;
}

/** 마감일이 이상한지(시작일보다 앞, 또는 시작일보다 180일 넘게 뒤) */
export function oddCommentDates(from: string | null, to: string | null): string | null {
  if (!from || !to) return null;
  const d = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  if (d < 0) return `마감일이 시작일보다 앞(${from} ~ ${to})`;
  if (d > 180) return `의견수렴 기간이 ${Math.round(d)}일(${from} ~ ${to}, 원문 값 그대로)`;
  return null;
}

/** 저장된 초안 줄(읽기) */
export type DraftRow = {
  id: number;
  doc_key: string;
  title: string;
  issuer: string | null;
  published_on: string | null;
  item_nos: number[];
  matched_terms: string[];
  first_seen_at: string;
  is_active: boolean;
  comment_from: string | null;
  comment_to: string | null;
  comment_status: "open" | "closed" | null;
  attachments: DraftAttachment[];
};

/** 저장할 새 줄 */
export type DraftInsert = {
  source: string;
  country: "VN";
  doc_key: string;
  title: string;
  doc_type: string;
  issuer: string;
  published_on: string | null;
  date_basis: "게시일";
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  first_seen_at: string;
  last_seen_at: string;
  comment_from: string | null;
  comment_to: string | null;
  comment_status: "open" | "closed";
  attachments: DraftAttachment[];
};
export type DraftUpdate = { id: number; docKey: string; patch: Record<string, unknown>; why: string[] };
export type DraftAlert = { docKey: string; why: "새 초안" | "마감일 변경"; title: string };
export type DraftPlan = {
  inserts: DraftInsert[];
  updates: DraftUpdate[];
  alerts: DraftAlert[];
  excluded: { id: string; title: string; why: string }[];
  review: { id: string; title: string; why: string }[];
  detailMissing: string[];
};

/** 우리 품목·화학 관련 판단(걸린 말) */
export function draftRelevance(title: string, items: readonly ListItem[]): { itemNos: number[]; terms: string[]; relevant: boolean } {
  const hits = congbaoItemHits(title, "", items);
  const itemNos = hits.map((h) => h.no);
  const terms = [...new Set(hits.flatMap((h) => h.terms))];
  const b = broadJudgeVi(title);
  if (b.keep) terms.push(DRAFT_LABEL.chem, ...b.words);
  return { itemNos, terms, relevant: itemNos.length > 0 || b.keep };
}

/** 알림 대상 초안인지(목록·카드·메일의 참고 판단과 같은 규칙, overseas-screen.ts isReferenceDoc) */
export function draftAlertable(itemCount: number, terms: readonly string[] | null | undefined): boolean {
  const t = terms ?? [];
  if (t.includes(DRAFT_LABEL.baseline) || t.includes(DRAFT_LABEL.notRelevant)) return false;
  return itemCount > 0 || t.includes(DRAFT_LABEL.chem);
}

const at9 = (day: string | null, fallback: string) => (day ? new Date(`${day}T09:00:00+09:00`).toISOString() : fallback);
const sameAttachments = (a: DraftAttachment[], b: DraftAttachment[]) => JSON.stringify(a.map((x) => x.url).sort()) === JSON.stringify(b.map((x) => x.url).sort());

/**
 * 목록 줄 + 상세 결과 + 저장된 줄 → 저장 계획(순수). baseline = 처음 기준 등록(알림 없음).
 * 같은 ID 는 한 줄(목록에 두 번 나오면 앞의 것). 같은 제목·다른 ID 는 별도 줄(재게시라고 정하지 않는다).
 */
export function planDrafts(opts: {
  list: readonly DraftListItem[];
  details: ReadonlyMap<string, DraftDetail | null | Error>;
  existing: ReadonlyMap<string, DraftRow>;
  items: readonly ListItem[];
  now: string;
  baseline: boolean;
}): DraftPlan {
  const { list, details, existing, items, now, baseline } = opts;
  const plan: DraftPlan = { inserts: [], updates: [], alerts: [], excluded: [], review: [], detailMissing: [] };
  const seen = new Set<string>();
  for (const it of list) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const kind = draftKindOf(it);
    const odd = oddCommentDates(it.commentFrom, it.commentTo);
    if (odd) plan.review.push({ id: it.id, title: it.title, why: `날짜 확인: ${odd}` });
    const row = existing.get(it.id);
    if (!row) {
      if (kind === "summary") {
        plan.excluded.push({ id: it.id, title: it.title, why: "의견 종합본(초안 아님)" });
        continue;
      }
      if (kind === "review")
        plan.review.push({
          id: it.id,
          title: it.title,
          why: classifyDraftTitle(it.title) === "summary" ? "제목은 의견 종합본이나 첨부에 초안 파일이 있음(초안 여부 확인)" : "제목이 'Dự thảo'로 시작하지 않음(초안 여부 확인)",
        });
      const d = details.get(it.id);
      const detail = d && !(d instanceof Error) ? d : null;
      if (!detail) plan.detailMissing.push(it.id);
      const rel = draftRelevance(it.title, items);
      const terms = [...rel.terms];
      if (!rel.relevant) terms.push(DRAFT_LABEL.notRelevant);
      if (baseline) terms.push(DRAFT_LABEL.baseline);
      if (!detail) terms.push(DRAFT_LABEL.detailMissing);
      if (kind === "review") terms.push(DRAFT_LABEL.review);
      plan.inserts.push({
        source: DRAFT_SOURCE,
        country: "VN",
        doc_key: it.id,
        title: it.title,
        doc_type: DRAFT_KIND,
        issuer: detail?.agency ?? "",
        published_on: detail?.postedOn ?? null,
        date_basis: "게시일",
        effective_on: null,
        url: it.url,
        item_nos: rel.itemNos,
        matched_terms: [...new Set(terms)],
        // 기준 등록은 게시일(없으면 시작일) 09:00, 매일 새 초안은 찾은 시각
        first_seen_at: baseline ? at9(detail?.postedOn ?? it.commentFrom, now) : now,
        last_seen_at: now,
        comment_from: it.commentFrom,
        comment_to: it.commentTo,
        comment_status: it.status,
        attachments: it.attachments,
      });
      if (!baseline && rel.relevant) plan.alerts.push({ docKey: it.id, why: "새 초안", title: it.title });
      continue;
    }
    // 같은 ID: 바뀐 값만 고친다
    const patch: Record<string, unknown> = {};
    const why: string[] = [];
    if ((row.comment_to ?? null) !== it.commentTo && it.commentTo) {
      patch.comment_to = it.commentTo;
      why.push(`마감일 ${row.comment_to ?? "-"} → ${it.commentTo}`);
      if (draftAlertable(row.item_nos.length, row.matched_terms.filter((t) => t !== DRAFT_LABEL.baseline)) && !baseline) {
        patch.first_seen_at = now;
        patch.matched_terms = [...new Set([...row.matched_terms.filter((t) => t !== DRAFT_LABEL.baseline), DRAFT_LABEL.deadline])];
        plan.alerts.push({ docKey: it.id, why: "마감일 변경", title: it.title });
      }
    }
    if ((row.comment_from ?? null) !== it.commentFrom && it.commentFrom) {
      patch.comment_from = it.commentFrom;
      why.push(`시작일 ${row.comment_from ?? "-"} → ${it.commentFrom}`);
    }
    if (row.comment_status !== it.status) {
      patch.comment_status = it.status;
      why.push(`구분 ${row.comment_status ?? "-"} → ${it.status === "open" ? "의견수렴 중" : "마감"}`);
    }
    if (!sameAttachments(row.attachments ?? [], it.attachments)) {
      patch.attachments = it.attachments;
      why.push(`첨부 ${row.attachments?.length ?? 0} → ${it.attachments.length}개`);
    }
    const d = details.get(it.id);
    if (d && !(d instanceof Error) && row.matched_terms.includes(DRAFT_LABEL.detailMissing)) {
      patch.issuer = d.agency ?? "";
      patch.published_on = d.postedOn;
      const base = (patch.matched_terms as string[] | undefined) ?? row.matched_terms;
      patch.matched_terms = base.filter((t) => t !== DRAFT_LABEL.detailMissing);
      why.push("상세 다시 읽음(부처·게시일)");
    }
    if (why.length) plan.updates.push({ id: row.id, docKey: it.id, patch: { ...patch, last_seen_at: now }, why });
  }
  return plan;
}

/** 목록 모으기: 매일 = 첫 화면 1번, 이력 = 마감 표를 since 까지 쪽 넘김(maxPages 상한) */
export async function collectDraftList(adapter: DraftAdapter, opts: { history: boolean; since?: string; maxPages?: number }): Promise<{ list: DraftListItem[]; pages: number; stopReason: string }> {
  let page: DraftListPage = await adapter.firstPage();
  const list: DraftListItem[] = [...page.open, ...page.closed];
  let pages = 1;
  let stopReason = "매일: 첫 화면만";
  if (opts.history) {
    const since = opts.since ?? "2026-01-01";
    const max = opts.maxPages ?? 40;
    stopReason = `쪽 상한 ${max}`;
    while (pages < max) {
      const oldest = page.closed.map((x) => x.commentFrom ?? x.commentTo ?? "").filter(Boolean).sort()[0];
      if (oldest && oldest < since) {
        stopReason = `마감 표의 시작일이 ${since} 앞에 닿음`;
        break;
      }
      if (!page.hasNextPage) {
        stopReason = "마감 표 끝";
        break;
      }
      page = await adapter.nextClosedPage(page);
      pages += 1;
      list.push(...page.closed);
    }
  }
  return { list, pages, stopReason };
}

/** 상세 요청: 새 ID 전부 + "상세 미확인" 옛 줄(상한). 실패는 Error 로 담아 목록 값으로 저장하게 한다 */
export async function collectDraftDetails(
  adapter: DraftAdapter,
  list: readonly DraftListItem[],
  existing: ReadonlyMap<string, DraftRow>,
  opts: { skip?: boolean } = {},
): Promise<Map<string, DraftDetail | null | Error>> {
  const out = new Map<string, DraftDetail | null | Error>();
  if (opts.skip) return out;
  let retries = 0;
  for (const it of list) {
    if (out.has(it.id) || draftKindOf(it) === "summary") continue;
    const row = existing.get(it.id);
    const retry = row?.matched_terms.includes(DRAFT_LABEL.detailMissing);
    if (row && !retry) continue;
    if (retry && retries >= DETAIL_RETRY_PER_RUN) continue;
    if (retry) retries += 1;
    try {
      out.set(it.id, await adapter.detail(it.id, it.url));
    } catch (e) {
      out.set(it.id, e instanceof Error ? e : new Error(String(e)));
    }
  }
  return out;
}

/** 저장된 초안 줄 읽기. migration 전이라 새 칸이 없으면 빈 목록과 알림(이 출처 줄은 아직 저장할 수 없음) */
export async function loadDraftRows(db: SupabaseClient): Promise<{ rows: Map<string, DraftRow>; note: string | null }> {
  const { data, error } = await db
    .from(TABLE)
    .select("id, doc_key, title, issuer, published_on, item_nos, matched_terms, first_seen_at, is_active, comment_from, comment_to, comment_status, attachments")
    .eq("source", DRAFT_SOURCE)
    .limit(10_000);
  if (error) return { rows: new Map(), note: `표에 의견수렴 칸이 없음(migration 전): ${error.message}` };
  return {
    rows: new Map(
      (data ?? []).map((r) => [
        String(r.doc_key),
        {
          ...(r as unknown as DraftRow),
          item_nos: Array.isArray(r.item_nos) ? (r.item_nos as number[]) : [],
          matched_terms: Array.isArray(r.matched_terms) ? (r.matched_terms as string[]) : [],
          attachments: Array.isArray(r.attachments) ? (r.attachments as DraftAttachment[]) : [],
        },
      ]),
    ),
    note: null,
  };
}

/** 계획 저장(migration 과 별도 승인 뒤에만 run-vn-drafts.mjs --write 로). 실행 기록은 부르는 쪽이 남긴다 */
export async function saveDraftPlan(db: SupabaseClient, plan: DraftPlan): Promise<void> {
  for (let i = 0; i < plan.inserts.length; i += 200) {
    const { error } = await db.from(TABLE).insert(plan.inserts.slice(i, i + 200));
    if (error) throw new Error(`초안 저장 실패: ${error.message}`);
  }
  for (const u of plan.updates) {
    const { error } = await db.from(TABLE).update(u.patch).eq("id", u.id);
    if (error) throw new Error(`초안 고치기 실패: ${error.message}`);
  }
}
