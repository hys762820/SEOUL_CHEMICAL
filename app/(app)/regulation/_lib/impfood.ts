// 식약처 수입식품정보마루 3개 목록 고르기·저장(2026-12-09, 78단계). 서버·실행 파일에서만 쓴다.
//
// 고르는 규칙(77단계 mfds-posts.ts 와 같은 맞추기·겹침·추가한 날 규칙, itemHitsIn = 70단계 kotraNameHit):
//   - 통관단계 검사지시·수입금지제품: 제목 + 상세의 "품목·대상제품·대상품목·검사대상·대상" 줄만 본다(본문 전체는 보지 않음:
//     시험 방법·검사 항목 속 "황산", "과망간산칼륨 소비량" 같은 말이 가짜로 걸린다). 상세는 새 글일 때만 연다.
//     새 글 = 지난 성공 실행 기록(note "마지막 번호 order=… ban=…")보다 큰 번호. 기록이 없으면 등록일이 최근 IMPFOOD_DAILY_DAYS 일 안.
//   - 수입식품 부적합: 식품첨가물(srchClassCd=5)만, 제품명·품목명이 우리 품목일 때만. 부적합일자가 최근 IMPFOOD_FAIL_DAYS 일 안
//     (목록에 늦게 오르는 일이 있어 넉넉히, 같은 줄은 저장된 열쇠로 거른다).
//   - 저장: 변경 내역 줄(mfds-view.ts): 제목(부적합은 제품명)·날짜·원문 주소·걸린 품목 + 제조국·해외 제조회사(+ 부적합 위반내역 한 줄). 본문은 저장하지 않는다.
//   - 겹침: 법령 감시·예고·식품첨가물공전·77단계 식약처 공지·공고와 제목이 띄어쓰기 없이 같고 날짜 3일 안이면 넣지 않음.
// 매일: 국내 확인(07:30) 때 검사지시 2쪽·수입금지 1쪽·부적합 1쪽(한 쪽 10건) + 새 글 상세. 요청 사이 2.2초.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImpfoodAdapter, ImpfoodBoard, ImpfoodPost } from "../_adapters/impfood";
import { findKnown, itemHitsIn, loadKnown, seoulDay, type MfdsHit, type MfdsItem } from "./mfds-posts";
import type { Change } from "./regulation-check";
import { IMPFOOD_BAN_FIELD, IMPFOOD_FAIL_FIELD, IMPFOOD_ORDER_FIELD, IMPFOOD_RUN_SOURCE, isImpfoodField } from "./mfds-view";

export const IMPFOOD_BOARDS: readonly ImpfoodBoard[] = ["order", "ban", "fail"];
export const IMPFOOD_BOARD_KO: Record<ImpfoodBoard, string> = { order: "통관단계 검사지시", ban: "수입금지제품", fail: "수입식품 부적합(식품첨가물)" };
const FIELD: Record<ImpfoodBoard, string> = { order: IMPFOOD_ORDER_FIELD, ban: IMPFOOD_BAN_FIELD, fail: IMPFOOD_FAIL_FIELD };
/** 매일 볼 쪽 수(한 쪽 10건) */
const DAILY_PAGES: Record<ImpfoodBoard, number> = { order: 2, ban: 1, fail: 1 };
export const IMPFOOD_DAILY_DAYS = 7;
export const IMPFOOD_FAIL_DAYS = 60;

/** 상세까지 읽은 글(검사지시·수입금지는 대상 줄, 부적합은 목록 칸 그대로) */
export type ImpfoodRead = ImpfoodPost & { targets: string[]; detailRead: boolean };
export type ImpfoodLine = { post: ImpfoodRead; hits: MfdsHit[]; tooEarly: string[]; duplicateOf: string | null; savedNos: number[] };
export type ImpfoodPlan = { seen: Record<ImpfoodBoard, number>; lines: ImpfoodLine[]; duplicates: ImpfoodLine[]; changes: Change[] };

const daysAgo = (now: Date, n: number) => seoulDay(new Date(now.getTime() - n * 86_400_000));

/** 지난 성공 실행이 적어 둔 마지막 글 번호(검사지시·수입금지). 없으면 null */
export async function loadLastSeen(db: SupabaseClient): Promise<{ order: number; ban: number } | null> {
  const { data, error } = await db.from("collection_runs").select("note").eq("source", IMPFOOD_RUN_SOURCE).eq("success", true).order("started_at", { ascending: false }).limit(1);
  if (error || !data?.length) return null;
  const note = String(data[0].note ?? "");
  const order = Number(note.match(/order=(\d+)/)?.[1] ?? NaN);
  const ban = Number(note.match(/ban=(\d+)/)?.[1] ?? NaN);
  return Number.isFinite(order) && Number.isFinite(ban) ? { order, ban } : null;
}

/** 실행 기록 note 에 남길 마지막 번호 */
export function lastSeenNote(posts: readonly ImpfoodPost[], prev: { order: number; ban: number } | null): string {
  const max = (b: "order" | "ban") => Math.max(prev?.[b] ?? 0, ...posts.filter((p) => p.board === b).map((p) => Number(p.id) || 0));
  return `마지막 번호 order=${max("order")} ban=${max("ban")}`;
}

/** 이 글을 상세까지 열지(새 글만) */
export function isNewPost(p: ImpfoodPost, lastSeen: { order: number; ban: number } | null, now: Date): boolean {
  if (p.board === "fail") return false;
  if (lastSeen) return Number(p.id) > lastSeen[p.board];
  return p.postedOn >= daysAgo(now, IMPFOOD_DAILY_DAYS);
}

/** 매일: 목록 몇 쪽 + 새 글 상세. 목록 하나가 실패해도 나머지는 계속(ImpfoodStopError 면 그 뒤 요청은 하지 않는다) */
export async function fetchImpfoodDaily(
  adapter: ImpfoodAdapter,
  lastSeen: { order: number; ban: number } | null,
  now: Date,
): Promise<{ posts: ImpfoodRead[]; errors: string[]; listed: ImpfoodPost[] }> {
  const listed: ImpfoodPost[] = [];
  const errors: string[] = [];
  let stopped = false;
  for (const board of IMPFOOD_BOARDS) {
    for (let page = 1; page <= DAILY_PAGES[board] && !stopped; page++) {
      try {
        listed.push(...(await adapter.list(board, { page, limit: 10 })).posts);
      } catch (e) {
        errors.push(`${IMPFOOD_BOARD_KO[board]}: ${e instanceof Error ? e.message : String(e)}`);
        if (e instanceof Error && e.name === "ImpfoodStopError") stopped = true;
        break;
      }
    }
  }
  const posts = stopped ? [] : await readDetails(adapter, listed, (p) => isNewPost(p, lastSeen, now), errors);
  return { posts, errors, listed };
}

/** 고른 글만 상세를 열어 대상 줄·회사·국가를 붙인다. 열지 않은 글은 제목만으로 맞춘다 */
export async function readDetails(adapter: ImpfoodAdapter, posts: readonly ImpfoodPost[], open: (p: ImpfoodPost) => boolean, errors: string[]): Promise<ImpfoodRead[]> {
  const out: ImpfoodRead[] = [];
  let stopped = false;
  for (const p of posts) {
    if (p.board === "fail" || stopped || !open(p)) {
      out.push({ ...p, targets: [], detailRead: false });
      continue;
    }
    try {
      const d = await adapter.detail(p.board, p.id);
      out.push({ ...p, targets: d.targets, company: d.company ?? p.company, country: p.country ?? d.country, detailRead: true });
    } catch (e) {
      errors.push(`${IMPFOOD_BOARD_KO[p.board]} 상세 ${p.id}: ${e instanceof Error ? e.message : String(e)}`);
      if (e instanceof Error && e.name === "ImpfoodStopError") stopped = true;
      out.push({ ...p, targets: [], detailRead: false });
    }
  }
  return out;
}

/** 한 글에서 볼 칸 */
export function impfoodParts(p: ImpfoodRead): { where: string; text: string }[] {
  return p.board === "fail"
    ? [
        { where: "제품명", text: p.title },
        { where: "품목명", text: p.itemName ?? "" },
      ]
    : [
        { where: "제목", text: p.title },
        { where: "대상 줄", text: p.targets.join("\n") },
      ];
}

/** 저장할 한 줄: "통관단계 검사지시 · 등록 2024-03-19 · 제조국 프랑스 · 제조회사 NOVACARB"(부적합은 끝에 " · 위반 …") */
export function impfoodAfterValue(p: ImpfoodPost): string {
  const parts = [`${FIELD[p.board]} · ${p.board === "fail" ? "부적합" : "등록"} ${p.postedOn}`];
  if (p.country) parts.push(`제조국 ${p.country}`);
  if (p.company) parts.push(`제조회사 ${p.company.replace(/\s*·\s*/g, ", ")}`);
  if (p.board === "fail" && p.violation) parts.push(`위반 ${p.violation.replace(/\s*·\s*/g, ", ")}`);
  return parts.join(" · ");
}

function changeOf(p: ImpfoodPost, h: MfdsHit): Change {
  return {
    source: "law",
    change_type: "추가",
    item_no: h.no,
    name_ko: p.title,
    key: p.url,
    field: FIELD[p.board],
    before_value: null,
    after_value: impfoodAfterValue(p),
    applies: "확인 필요",
    revised_on: p.postedOn,
    effective_on: null,
  };
}

/** 받은 글을 고르고 표와 비교한다(읽기만). since: 게시판마다 이 날짜 이후 글만 */
export async function planImpfood(db: SupabaseClient, posts: readonly ImpfoodRead[], items: readonly MfdsItem[], since: Record<ImpfoodBoard, string>): Promise<ImpfoodPlan> {
  const seen = { order: 0, ban: 0, fail: 0 } as Record<ImpfoodBoard, number>;
  const picked: ImpfoodLine[] = [];
  for (const post of posts) {
    if (post.postedOn < since[post.board]) continue;
    seen[post.board]++;
    const { hits, tooEarly } = itemHitsIn(impfoodParts(post), items, post.postedOn);
    if (hits.length || tooEarly.length) picked.push({ post, hits, tooEarly, duplicateOf: null, savedNos: [] });
  }
  const withHits = picked.filter((l) => l.hits.length);
  if (withHits.length) {
    const earliest = Object.values(since).sort()[0];
    const known = await loadKnown(db, earliest, isImpfoodField);
    for (const l of withHits) {
      const k = findKnown(known, l.post.title, l.post.postedOn);
      if (k) l.duplicateOf = `${k.what} · ${k.title} (${k.day})`;
    }
    const urls = [...new Set(withHits.map((l) => l.post.url))];
    for (let i = 0; i < urls.length; i += 200) {
      const { data, error } = await db.from("regulation_changes").select("key, item_no, field").eq("source", "law").in("key", urls.slice(i, i + 200));
      if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
      for (const r of data ?? []) {
        if (!isImpfoodField(String(r.field)) || r.item_no == null) continue;
        for (const l of withHits) if (l.post.url === r.key) l.savedNos.push(Number(r.item_no));
      }
    }
  }
  const lines = picked.sort((a, b) => b.post.postedOn.localeCompare(a.post.postedOn));
  const changes = lines.filter((l) => !l.duplicateOf).flatMap((l) => l.hits.filter((h) => !l.savedNos.includes(h.no)).map((h) => changeOf(l.post, h)));
  return { seen, lines, duplicates: lines.filter((l) => l.duplicateOf), changes };
}

/** 매일 볼 날짜(게시판마다) */
export function impfoodDailySince(now: Date): Record<ImpfoodBoard, string> {
  // 검사지시·수입금지는 "새 글"(번호)로 이미 거르므로 날짜는 넉넉히(상세를 못 연 글도 제목으로는 본다)
  return { order: daysAgo(now, IMPFOOD_DAILY_DAYS), ban: daysAgo(now, IMPFOOD_DAILY_DAYS), fail: daysAgo(now, IMPFOOD_FAIL_DAYS) };
}

/** 새 줄을 넣는다. history = 감지일을 등록(부적합)일 09:00(서울)으로 */
export async function applyImpfood(db: SupabaseClient, plan: ImpfoodPlan, now: Date, history = false): Promise<number> {
  if (!plan.changes.length) return 0;
  const ts = now.toISOString();
  const rows = plan.changes.map((c) => ({ ...c, detected_at: history ? new Date(`${c.revised_on}T09:00:00+09:00`).toISOString() : ts }));
  const { error } = await db.from("regulation_changes").insert(rows);
  if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  return rows.length;
}

/** 목록을 since 까지 쪽마다(검사지시·수입금지 최신 순). 제목 검색어가 있으면 그 검색 결과 전부 */
export async function fetchImpfoodList(adapter: ImpfoodAdapter, board: ImpfoodBoard, opts: { since?: string; titleWord?: string; limit?: number; maxPages?: number }): Promise<ImpfoodPost[]> {
  const out = new Map<string, ImpfoodPost>();
  const limit = opts.limit ?? 50;
  for (let page = 1; page <= (opts.maxPages ?? 40); page++) {
    const { total, posts } = await adapter.list(board, { page, limit, titleWord: opts.titleWord });
    const fresh = opts.since ? posts.filter((p) => p.postedOn >= opts.since!) : posts;
    for (const p of fresh) out.set(p.id, p);
    if (posts.length === 0 || fresh.length < posts.length || page * limit >= total) break;
  }
  return [...out.values()];
}
