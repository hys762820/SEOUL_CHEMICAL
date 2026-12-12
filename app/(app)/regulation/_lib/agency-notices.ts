// 기관 누리집 행정예고(식약처·농진청·관세청)를 감시 고시에 맞춰 regulation_law_notices(kind '기관')에 저장한다(2026-12-04, 31단계). 서버에서만 쓴다.
//
// 매일: 목록 3번(식약처 첫 쪽, 관세청 첫 쪽, 농진청 공지사항 "행정예고" 검색 첫 쪽) 중 최근 30일 게시 글 + 우리 고시에 새로 걸린 식약처 글만 상세 1번(게시일·의견 마감).
// 올해 이력: 기관마다 감시 고시 검색어로 제목 검색(식약처는 기간 조건, 관세청·농진청은 게시일로 거름) + 식약처 상세.
// 맞추기: 27단계 행정예고와 같은 규칙(law-notices.ts matchNoticeLaw, 제목 안에 감시 고시 이름이 있으면). 품목 이름만 든 글은 넣지 않는다.
// 같은 줄 기준: kind '기관' + notice_seq "<기관>:<글 번호>". 처음 본 날 = 게시일 09:00(서울). 담당자 이름은 저장하지 않는다(담당 부서만).

import type { SupabaseClient } from "@supabase/supabase-js";
import { AGENCY_FULL_NAME, AgencyStopError } from "../_adapters/agency-notices";
import type { AgencyCode, AgencyNotice, AgencyNoticesAdapter } from "../_adapters/agency-notices";
import { trackedStatus } from "./notice-view";
import { noticeCorrection, matchNoticeLaw, NOTICES_TABLE } from "./law-notices";
import type { LawWatch } from "./law-watch";

export const AGENCY_RUN_SOURCE = "regulation-agency-notices";
export const AGENCIES: readonly AgencyCode[] = ["식약처", "관세청", "농진청"];
/** 올해 이력 검색어(감시 고시 이름의 앞부분, 2026-12-04 시험에서 확인한 제목 모양) */
const HISTORY_WORDS: Record<AgencyCode, string> = { 식약처: "식품첨가물", 관세청: "세관장확인", 농진청: "행정예고" };

export type AgencyHit = { notice: AgencyNotice; law: LawWatch; key: string };
export type AgencyFetch = { hits: AgencyHit[]; received: number; errors: string[] };

const keyOf = (n: AgencyNotice) => `${n.agency}:${n.seq}`;

function matchAll(list: AgencyNotice[]): AgencyHit[] {
  const out: AgencyHit[] = [];
  for (const n of list) {
    const law = matchNoticeLaw({ kind: "행정", title: n.title });
    if (law && law.kind === "admrul") out.push({ notice: n, law, key: keyOf(n) });
  }
  return out;
}

/** 기관마다 따로(한 기관이 막혀도 나머지는 계속). 403·429·503·사람 확인 화면이면 그 기관만 멈추고 errors 에 남긴다 */
async function eachAgency(fn: (a: AgencyCode) => Promise<AgencyNotice[]>): Promise<{ list: AgencyNotice[]; errors: string[] }> {
  const list: AgencyNotice[] = [];
  const errors: string[] = [];
  for (const a of AGENCIES) {
    try {
      list.push(...(await fn(a)));
    } catch (e) {
      errors.push(`${a}: ${e instanceof AgencyStopError ? `멈춤 — ${e.message}` : e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { list, errors };
}

/** 매일 확인에서 "새 예고"로 볼 게시일 범위(일). 농진청 검색 첫 쪽에는 2009년 글도 나와, 그대로 두면 옛 예고가 새 예고 메일로 나간다 */
export const AGENCY_DAILY_DAYS = 30;

/** 매일 확인의 게시일 하한(서울 날짜 YYYY-MM-DD) */
export function agencyDailySince(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000 - AGENCY_DAILY_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/** 매일: 목록 3번. 게시일이 최근 AGENCY_DAILY_DAYS 일 안인 글만(식약처 목록은 게시일이 없어 그대로 — 첫 쪽은 최신 글) */
export async function fetchAgencyDaily(adapter: AgencyNoticesAdapter, now: Date = new Date()): Promise<AgencyFetch> {
  const { list, errors } = await eachAgency((a) => adapter.list(a));
  const since = agencyDailySince(now);
  const kept = list.filter((n) => !n.postedOn || n.postedOn >= since);
  return { hits: matchAll(kept), received: list.length, errors };
}

/** 올해 이력: 기관마다 검색어로 제목 검색 1번(since 이후 게시) */
export async function fetchAgencyHistory(adapter: AgencyNoticesAdapter, since: string, today: string): Promise<AgencyFetch> {
  const { list, errors } = await eachAgency((a) =>
    adapter.list(a, a === "식약처" ? { titleWord: HISTORY_WORDS[a], from: since, to: today } : { titleWord: HISTORY_WORDS[a], size: 50 }),
  );
  const kept = list.filter((n) => n.agency === "식약처" || (n.postedOn ?? "") >= since);
  return { hits: matchAll(kept), received: kept.length, errors };
}

export type AgencyPlanLine = AgencyHit & { status?: string; correction?: string; action: "새로" | "고침" | "그대로"; id: number | null };

/** 표와 비교. 새로 걸린 식약처 글(또는 게시일·마감을 아직 모르는 글)만 상세 1번으로 채운다(dry-run 에서도 받아 보여 준다).
 *  postedSince 를 주면(매일 확인) 상세로 알게 된 게시일이 그보다 이른 식약처 글도 뺀다(농진청·관세청은 목록에서 이미 거름) */
export async function planAgencyNotices(
  db: SupabaseClient,
  adapter: AgencyNoticesAdapter,
  hits: AgencyHit[],
  postedSince?: string,
): Promise<{ lines: AgencyPlanLine[]; errors: string[] }> {
  const { data, error } = await db.from(NOTICES_TABLE).select("id, notice_seq, title, ends_on, noticed_on, department, status").eq("kind", "기관");
  if (error) throw new Error(`예고 표 읽기 실패: ${error.message}`);
  const existing = new Map((data ?? []).map((r) => [String(r.notice_seq), r]));
  const lines: AgencyPlanLine[] = [];
  const errors: string[] = [];
  for (const hit of hits) {
    const h = { ...hit, notice: { ...hit.notice } };
    const old = existing.get(h.key);
    if (h.notice.agency === "식약처" && (!old?.noticed_on || old.title !== h.notice.title || (postedSince && (!old.ends_on || old.ends_on >= postedSince) && old.noticed_on >= postedSince))) {
      try {
        const d = await adapter.mfdsDetail(h.notice.seq);
        h.notice = { ...h.notice, postedOn: d.postedOn, endsOn: d.endsOn, department: h.notice.department ?? d.department };
      } catch (e) {
        errors.push(`식약처 상세 ${h.notice.seq}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const n = h.notice;
    n.postedOn ??= old?.noticed_on ?? null;
    n.endsOn ??= old?.ends_on ?? null;
    n.department ??= old?.department ?? null;
    if (postedSince && n.postedOn && n.postedOn < postedSince && (!old || old.title === n.title) && (!n.endsOn || n.endsOn < postedSince)) continue;
    const status = trackedStatus(n.title, "", old?.status);
    const changed = old && (old.title !== n.title || old.ends_on !== n.endsOn || old.noticed_on !== n.postedOn || old.department !== n.department || old.status !== status);
    const correction = old ? noticeCorrection(old, { title: n.title, ends_on: n.endsOn, status }) : status === "취소" ? "취소됨" : undefined;
    lines.push({ ...h, status, correction, action: !old ? "새로" : changed ? "고침" : "그대로", id: old ? Number(old.id) : null });
  }
  return { lines, errors };
}

export async function applyAgencyNotices(db: SupabaseClient, lines: AgencyPlanLine[], now: Date): Promise<{ inserted: number; updated: number; touched: number }> {
  const ts = now.toISOString();
  let inserted = 0;
  let updated = 0;
  let touched = 0;
  for (const l of lines) {
    const n = l.notice;
    const cols = {
      status: l.status ?? "",
      title: n.title,
      law_name: l.law.name,
      law_class: "고시",
      ministry: AGENCY_FULL_NAME[n.agency],
      department: n.department,
      agency: n.agency,
      noticed_on: n.postedOn,
      starts_on: n.postedOn,
      ends_on: n.endsOn,
      url: n.url,
      last_seen_at: ts,
    };
    if (l.id == null) {
      const { error } = await db.from(NOTICES_TABLE).insert({
        ...cols,
        kind: "기관",
        notice_seq: l.key,
        mapping_id: "",
        announce_type: "",
        notice_no: "",
        content_text: null,
        content_at: null,
        first_seen_at: n.postedOn ? new Date(`${n.postedOn}T09:00:00+09:00`).toISOString() : ts,
      });
      if (error) throw new Error(`기관 예고 저장 실패(${l.key}): ${error.message}`);
      inserted++;
    } else {
      const { error } = await db.from(NOTICES_TABLE).update(l.action === "고침" ? cols : { last_seen_at: ts }).eq("id", l.id);
      if (error) throw new Error(`기관 예고 고치기 실패(${l.key}): ${error.message}`);
      if (l.action === "고침") updated++;
      else touched++;
    }
  }
  return { inserted, updated, touched };
}
