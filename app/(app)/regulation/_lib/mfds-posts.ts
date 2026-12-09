// 식약처 공지·공고·국외법령 RSS 고르기·저장(2026-12-09, 77단계). 서버·실행 파일에서만 쓴다.
//
// 고르는 규칙:
//   - 지금 품목 목록(DB, 추가 품목 포함)의 한글 이름(다른 이름 포함)·CAS·HS 6자리가 걸린 글만(item-mention.ts koItemMentions = 70단계 kotraNameHit 규칙,
//     "구성요소" 속 "요소", "스페인산" 속 "인산"은 걸리지 않음). 규제 단어만 걸린 글은 가져오지 않는다.
//   - 보는 곳: 제목 + RSS 요약(content:encoded, 본문 앞부분 글자. RSS 에 description 칸은 없다). 목록 화면(올해 이력)은 제목만.
//   - 추가 품목은 품목을 추가한 날(서울) 이후 글만 그 품목으로 건다. 기본 28종은 날짜 제한 없음.
//   - 겹침: 법령 감시(변경 내역 'law' 줄)·입법/행정예고(regulation_law_notices)·식품첨가물공전(변경 내역 'F' 줄)과 제목이 띄어쓰기 없이 같고
//     날짜가 3일 안이면 넣지 않는다(건수만 보고).
//   - 저장: 변경 내역 줄만(mfds-view.ts, 글 하나·품목 하나마다 한 줄, 제목·게시일·주소·품목). 본문은 저장하지 않는다.
//   - 국외법령(food0001)은 어느 탭에 둘지 정하기 전이라 고르기·보고만 하고 저장하지 않는다(MFDS_SAVE_BOARDS).
// 매일: 국내 확인(07:30) 때 RSS 3번, 게시일이 최근 MFDS_DAILY_DAYS 일 안인 글만. 올해 이력: 공고 게시판 목록 화면(run-mfds-check.mjs).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MfdsBoard, MfdsBoardAdapter, MfdsPost } from "../_adapters/mfds-board";
import { koItemMentions } from "./item-mention";
import type { ListItem } from "./item-list";
import type { Change } from "./regulation-check";
import { MFDS_ANNOUNCE_FIELD, MFDS_NOTICE_FIELD, MFDS_ORG, isMfdsBoardField, isMfdsField } from "./mfds-view";

export const MFDS_BOARDS: readonly MfdsBoard[] = ["ntc0003", "ntc0004", "food0001"];
export const MFDS_SAVE_BOARDS: readonly MfdsBoard[] = ["ntc0003", "ntc0004"];
export const MFDS_BOARD_KO: Record<MfdsBoard, string> = { ntc0003: "공지", ntc0004: "공고", food0001: "국외법령" };
/** 매일 확인에서 볼 게시일 범위(일). RSS 는 두 달쯤 주므로, 그대로 두면 처음 실행 때 옛 글이 새 글로 들어간다 */
export const MFDS_DAILY_DAYS = 7;
/** 겹침으로 볼 날짜 차이(일) */
const SAME_DAYS = 3;

export type MfdsItem = Pick<ListItem, "no" | "nameKo" | "hs6"> & { cas?: string; addedOn?: string | null };
export type MfdsHit = { no: number; nameKo: string; terms: string[]; where: string[] };
export type MfdsLine = {
  post: MfdsPost;
  hits: MfdsHit[];
  /** 추가한 날보다 앞선 글이라 뺀 품목 */
  tooEarly: string[];
  /** 겹친 기존 글(있으면 넣지 않음) */
  duplicateOf: string | null;
  /** 이미 변경 내역에 있는 품목 번호 */
  savedNos: number[];
};
export type MfdsPlan = { received: Record<MfdsBoard, number>; lines: MfdsLine[]; duplicates: MfdsLine[]; changes: Change[] };

const nospace = (s: string) => s.replace(/\s+/g, "");
const dayOf = (v: unknown) => (v == null ? null : String(v).slice(0, 10));
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;
export const seoulDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

export function mfdsDailySince(now: Date = new Date()): string {
  return seoulDay(new Date(now.getTime() - MFDS_DAILY_DAYS * 86_400_000));
}

/** 추가 품목의 추가한 날(서울) */
export function mfdsItems(items: readonly ListItem[], added: readonly { itemNo: number; createdAt: string }[]): MfdsItem[] {
  const on = new Map(added.map((a) => [a.itemNo, a.createdAt ? seoulDay(new Date(a.createdAt)) : null]));
  return items.map((it) => ({ no: it.no, nameKo: it.nameKo, hs6: it.hs6, cas: it.cas, addedOn: it.custom ? (on.get(it.no) ?? null) : null }));
}

/** 한 글에 걸린 품목(제목·요약 따로 맞춰 어디서 걸렸는지 남김) */
export function mfdsHits(post: Pick<MfdsPost, "title" | "summary" | "postedOn">, items: readonly MfdsItem[]): { hits: MfdsHit[]; tooEarly: string[] } {
  return itemHitsIn(
    [
      { where: "제목", text: post.title },
      { where: "요약", text: post.summary ?? "" },
    ],
    items,
    post.postedOn,
  );
}

/**
 * 정해 둔 칸들(제목·요약·대상 줄·제품명 등)에서만 품목을 맞춘다(78단계 수입식품정보마루도 같이 씀).
 * 추가 품목은 추가한 날(서울)보다 앞선 글이면 tooEarly 로 뺀다.
 */
export function itemHitsIn(parts: readonly { where: string; text: string }[], items: readonly MfdsItem[], postedOn: string): { hits: MfdsHit[]; tooEarly: string[] } {
  const byNo = new Map<number, MfdsHit>();
  for (const { where, text } of parts) {
    if (!text.trim()) continue;
    for (const m of koItemMentions(text, items)) {
      const h = byNo.get(m.no) ?? { no: m.no, nameKo: m.nameKo, terms: [], where: [] };
      h.terms = [...new Set([...h.terms, ...m.terms])];
      if (!h.where.includes(where)) h.where.push(where);
      byNo.set(m.no, h);
    }
  }
  const hits: MfdsHit[] = [];
  const tooEarly: string[] = [];
  for (const h of [...byNo.values()].sort((a, b) => a.no - b.no)) {
    const added = items.find((it) => it.no === h.no)?.addedOn;
    if (added && postedOn < added) tooEarly.push(`${h.no}. ${h.nameKo}(추가 ${added})`);
    else hits.push(h);
  }
  return { hits, tooEarly };
}

export type Known = { title: string; day: string; what: string };

/** 띄어쓰기 없이 같은 제목이고 날짜가 3일 안인 기존 글 */
export function findKnown(known: readonly Known[], title: string, day: string): Known | null {
  const t = nospace(title);
  return known.find((x) => nospace(x.title) === t && dayDiff(x.day, day) <= SAME_DAYS) ?? null;
}

/**
 * 겹침을 볼 기존 글: 법령 감시·식품첨가물공전 변경 내역 줄, 입법/행정예고.
 * isOwnField 가 참인 줄(자기 출처 줄)은 뺀다. 78단계는 77단계 식약처 공지·공고 줄도 기존 글로 본다.
 */
export async function loadKnown(db: SupabaseClient, since: string, isOwnField: (field: string) => boolean = isMfdsField): Promise<Known[]> {
  const from = seoulDay(new Date(Date.parse(`${since}T00:00:00Z`) - SAME_DAYS * 86_400_000));
  const out: Known[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await db
      .from("regulation_changes")
      .select("source, field, name_ko, revised_on, detected_at")
      .in("source", ["law", "F"])
      .gte("detected_at", `${from}T00:00:00+09:00`)
      .order("id")
      .range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
    for (const r of data ?? []) {
      if (isOwnField(String(r.field)) || !r.name_ko) continue;
      out.push({ title: String(r.name_ko), day: dayOf(r.revised_on) ?? dayOf(r.detected_at)!, what: r.source === "F" ? "식품첨가물공전" : isMfdsField(String(r.field)) ? "식약처 공지·공고" : "법령 감시" });
    }
    if ((data ?? []).length < 1000) break;
  }
  const { data: notices, error: ne } = await db.from("regulation_law_notices").select("title, noticed_on, starts_on, first_seen_at").gte("first_seen_at", `${from}T00:00:00+09:00`);
  if (ne) throw new Error(`예고 표 읽기 실패: ${ne.message}`);
  for (const r of notices ?? []) out.push({ title: String(r.title), day: dayOf(r.noticed_on) ?? dayOf(r.starts_on) ?? dayOf(r.first_seen_at)!, what: "입법·행정예고" });
  return out;
}

function changeOf(post: MfdsPost, h: MfdsHit): Change {
  const field = post.board === "ntc0003" ? MFDS_NOTICE_FIELD : MFDS_ANNOUNCE_FIELD;
  return {
    source: "law",
    change_type: "추가",
    item_no: h.no,
    name_ko: post.title,
    key: post.url,
    field,
    before_value: null,
    after_value: `${MFDS_ORG} ${post.board === "ntc0003" ? "공지" : "공고"} · 게시 ${post.postedOn}`,
    applies: "확인 필요",
    revised_on: post.postedOn,
    effective_on: null,
  };
}

/** 받은 글을 고르고 표와 비교한다(읽기만). 새로 고른 줄(저장 게시판만)이 변경 내역·메일 대상 */
export async function planMfds(db: SupabaseClient, posts: readonly MfdsPost[], items: readonly MfdsItem[], since: string): Promise<MfdsPlan> {
  const received = { ntc0003: 0, ntc0004: 0, food0001: 0 } as Record<MfdsBoard, number>;
  for (const p of posts) received[p.board]++;
  const picked: MfdsLine[] = [];
  for (const post of posts) {
    if (post.postedOn < since) continue;
    const { hits, tooEarly } = mfdsHits(post, items);
    if (hits.length || tooEarly.length) picked.push({ post, hits, tooEarly, duplicateOf: null, savedNos: [] });
  }
  const withHits = picked.filter((l) => l.hits.length);
  if (withHits.length) {
    const known = await loadKnown(db, since, isMfdsBoardField);
    for (const l of withHits) {
      const k = findKnown(known, l.post.title, l.post.postedOn);
      if (k) l.duplicateOf = `${k.what} · ${k.title} (${k.day})`;
    }
    const urls = [...new Set(withHits.map((l) => l.post.url))];
    for (let i = 0; i < urls.length; i += 200) {
      const { data, error } = await db.from("regulation_changes").select("key, item_no, field").eq("source", "law").in("key", urls.slice(i, i + 200));
      if (error) throw new Error(`변경 내역 읽기 실패: ${error.message}`);
      for (const r of data ?? []) {
        if (!isMfdsBoardField(String(r.field))) continue;
        for (const l of withHits) if (l.post.url === r.key && r.item_no != null) l.savedNos.push(Number(r.item_no));
      }
    }
  }
  const lines = picked.sort((a, b) => b.post.postedOn.localeCompare(a.post.postedOn));
  const changes = lines
    .filter((l) => !l.duplicateOf && MFDS_SAVE_BOARDS.includes(l.post.board))
    .flatMap((l) => l.hits.filter((h) => !l.savedNos.includes(h.no)).map((h) => changeOf(l.post, h)));
  return { received, lines, duplicates: lines.filter((l) => l.duplicateOf), changes };
}

/** 새 줄을 넣는다. history = 감지일을 게시일 09:00(서울)으로 */
export async function applyMfds(db: SupabaseClient, plan: MfdsPlan, now: Date, history = false): Promise<number> {
  if (!plan.changes.length) return 0;
  const ts = now.toISOString();
  const rows = plan.changes.map((c) => ({ ...c, detected_at: history ? new Date(`${c.revised_on}T09:00:00+09:00`).toISOString() : ts }));
  const { error } = await db.from("regulation_changes").insert(rows);
  if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  return rows.length;
}

/** 매일: RSS 3번. 한 게시판이 실패해도 나머지는 계속(MfdsStopError 면 그 뒤 요청은 하지 않는다) */
export async function fetchMfdsRss(adapter: MfdsBoardAdapter): Promise<{ posts: MfdsPost[]; errors: string[] }> {
  const posts: MfdsPost[] = [];
  const errors: string[] = [];
  for (const board of MFDS_BOARDS) {
    try {
      posts.push(...(await adapter.rss(board)));
    } catch (e) {
      errors.push(`${MFDS_BOARD_KO[board]}: ${e instanceof Error ? e.message : String(e)}`);
      if (e instanceof Error && e.name === "MfdsStopError") break;
    }
  }
  return { posts, errors };
}

/** 올해 이력: 게시판 목록 화면을 since~to 기간 검색으로 쪽마다(빈 쪽이 나오거나 maxPages 에서 멈춤) */
export async function fetchMfdsList(adapter: MfdsBoardAdapter, board: MfdsBoard, since: string, to: string, maxPages = 100): Promise<MfdsPost[]> {
  const out = new Map<string, MfdsPost>();
  for (let page = 1; page <= maxPages; page++) {
    const got = await adapter.list(board, { from: since, to, page });
    const fresh = got.filter((p) => p.postedOn >= since && p.postedOn <= to);
    for (const p of fresh) out.set(p.seq, p);
    if (got.length === 0 || fresh.length === 0) break;
  }
  return [...out.values()];
}
