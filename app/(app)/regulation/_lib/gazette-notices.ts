// 입법예고·행정예고를 전자관보에서도 받기(2026-12-09, 83단계). 서버·실행 파일에서만 쓴다.
// 법제처 국민참여입법센터 API 는 신청한 IP 에서만 응답해 운영 서버(Vercel)에서 받지 못한다. 관보 목록(공공데이터포털 15109157, IP 제한 없음)에
// 입법예고(행정절차법 제42조)·행정예고(제46조)가 "공고"로 실리므로, 매일 받는 관보 목록(gazette.ts, 추가 요청 0)에서 예고 줄을 고른다.
// - 제목 모양: "재정경제부공고제2026-280호(「관세법 제71조에 따른 할당관세의 적용에 관한 규정」 일부개정령안 입법예고)". 꺾쇠는 반각 ｢｣(U+FF62·FF63)도 온다.
//   괄호 안 예고명으로 감시 법령에 맞춘다(law-notices.ts matchNoticeLaw). 덤핑방지관세 예고는 품목 이름 규칙(antidumping.ts adNoticeMatcher).
// - 관보 목록에는 의견 마감일·예고 기간이 없다(rvsnRsnMainCn 2026년 3,296줄 모두 빈칸) → 마감일 빈칸, 화면 "원문 확인".
// - 저장: regulation_law_notices 에 notice_seq = "관보:<관보 번호>", announce_type "관보", url = 관보 화면, 마감일 빈칸(migration 없음).
// - 같은 예고 한 줄: 부처 + 공고번호(제목의 "○○부공고 제YYYY-N호" ↔ 법제처 줄 ministry + notice_no)가 같은 줄이 이미 있으면 넣지 않는다.
//   뒤에 법제처 API 가 같은 예고를 주면 이 줄을 법제처 값으로 채운다(law-notices.ts planNotices, 새 예고로 보지 않아 메일이 다시 나가지 않음).
// - 정정 공고(제목에 "정정" 또는 관보 정정 표시): 제목에 원래 공고번호가 있으면 그 예고에, 없으면 같은 법령 30일 안 가장 최근 예고에 붙인다
//   (새 줄을 만들지 않음). 붙일 예고가 없으면 한 줄로 넣는다(놓치지 않게).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { GazetteItem } from "../_adapters/gazette";
import type { AlertLawNotice } from "./alert";
import { matchNoticeLaw, noticeFirstSeenAt, NOTICES_TABLE, type NoticeRow } from "./law-notices";
import type { LawWatch } from "./law-watch";

export const GAZETTE_NOTICE_PREFIX = "관보:";
export const isGazetteNoticeSeq = (seq: string | null | undefined) => String(seq ?? "").startsWith(GAZETTE_NOTICE_PREFIX);
const CORRECTION_DAYS = 30;

/** 반각 꺾쇠 ｢｣ → 「」, 빈칸 정리 */
export const fixBrackets = (s: string) => s.replace(/｢/g, "「").replace(/｣/g, "」").replace(/\s+/g, " ").trim();

export type GazetteNoticeTitle = { kind: "입법" | "행정"; ministry: string; no: string; inner: string; correction: boolean; originalNo: string | null };

/** 관보 제목 → 예고(입법·행정)·부처·공고번호·괄호 안 예고명. 예고가 아니면 null */
export function parseGazetteNotice(g: Pick<GazetteItem, "title" | "isCorrection">): GazetteNoticeTitle | null {
  const title = fixBrackets(g.title);
  const kind = /입법예고/.test(title) ? "입법" : /행정예고/.test(title) ? "행정" : null;
  if (!kind) return null;
  const m = title.match(/^(.+?)(?:공고|고시)\s*제?\s*(\d{4}-\d+)\s*호\s*[(（](.*)[)）]\s*$/);
  const ministry = m?.[1].trim() ?? "";
  const no = m?.[2] ?? "";
  const inner = (m?.[3] ?? title).trim();
  const correction = g.isCorrection || /정정/.test(inner);
  // 원래 공고번호: 괄호 안의 다른 "제YYYY-N호"
  const originalNo = [...inner.matchAll(/제\s*(\d{4}-\d+)\s*호/g)].map((x) => x[1]).find((x) => x !== no) ?? null;
  return { kind, ministry, no, inner, correction, originalNo };
}

export type GazetteNoticeLine = {
  item: GazetteItem;
  t: GazetteNoticeTitle;
  law: LawWatch;
  /** 새로 = 넣을 줄, 있음 = 같은 부처·공고번호 줄이 이미 있음, 정정 = 원래 예고에 붙임(새 줄 없음) */
  action: "새로" | "있음" | "정정";
  attachedTo: string | null; // 정정이 붙은 예고("부처 제YYYY-N호 · 예고명")
};
export type GazetteNoticePlan = { lines: GazetteNoticeLine[]; picked: number };

type ExistingRow = { id: number; kind: string; notice_seq: string; ministry: string; notice_no: string; law_name: string; title: string; noticed_on: string | null };

const noNorm = (s: string | null | undefined) => String(s ?? "").replace(/\s+/g, "").replace(/^.*?(\d{4}-\d+).*$/, "$1");
const sameMinistry = (a: string, b: string) => a.replace(/\s+/g, "") === b.replace(/\s+/g, "");
const dayDiff = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;

/**
 * 관보 목록에서 감시 법령·고시(또는 덤핑방지관세 품목)에 걸린 예고를 고르고 표와 비교한다(읽기만).
 * extra = 덤핑방지관세 예고 맞추기(antidumping.ts adNoticeMatcher).
 */
export async function planGazetteNotices(db: SupabaseClient, items: readonly GazetteItem[], extra?: (n: { title: string }) => LawWatch | null): Promise<GazetteNoticePlan> {
  const picked: { item: GazetteItem; t: GazetteNoticeTitle; law: LawWatch }[] = [];
  for (const item of items) {
    const t = parseGazetteNotice(item);
    if (!t) continue;
    const law = matchNoticeLaw({ kind: t.kind, title: t.inner }) ?? extra?.({ title: t.inner }) ?? null;
    if (law) picked.push({ item, t, law });
  }
  if (!picked.length) return { lines: [], picked: 0 };
  // 견줄 줄: 같은 공고번호(원래 공고번호 포함) 또는 같은 법령의 예고
  const nos = [...new Set(picked.flatMap((p) => [p.t.no, p.t.originalNo].filter((x): x is string => Boolean(x))))];
  const laws = [...new Set(picked.map((p) => p.law.name))];
  const rows = new Map<number, ExistingRow>();
  const cols = "id, kind, notice_seq, ministry, notice_no, law_name, title, noticed_on";
  for (let i = 0; i < nos.length; i += 200) {
    const { data, error } = await db.from(NOTICES_TABLE).select(cols).in("notice_no", nos.slice(i, i + 200));
    if (error) throw new Error(`예고 표 읽기 실패: ${error.message}`);
    for (const r of (data ?? []) as unknown as ExistingRow[]) rows.set(r.id, r);
  }
  const { data: byLaw, error: le } = await db.from(NOTICES_TABLE).select(cols).in("law_name", laws);
  if (le) throw new Error(`예고 표 읽기 실패: ${le.message}`);
  for (const r of (byLaw ?? []) as unknown as ExistingRow[]) rows.set(r.id, r);
  const all = [...rows.values()];
  const seqs = new Set(all.map((r) => r.notice_seq));

  const findByNo = (ministry: string, no: string, kind: string, lawName: string) =>
    all.find((r) => noNorm(r.notice_no) === no && (sameMinistry(r.ministry, ministry) || r.law_name === lawName) && (r.kind === kind || r.kind === "기관"));
  // 이번 실행에서 먼저 고른 예고(정정이 같은 날 원래 예고와 함께 올 때)
  const fresh: { ministry: string; no: string; law: string; on: string; label: string }[] = [];

  const lines: GazetteNoticeLine[] = [];
  // 오래된 것부터(정정이 원래 예고 뒤에 오게)
  for (const p of [...picked].sort((a, b) => a.item.publishedOn.localeCompare(b.item.publishedOn))) {
    const label = `${p.t.ministry} 제${p.t.no}호 · ${p.t.inner}`;
    if (seqs.has(`${GAZETTE_NOTICE_PREFIX}${p.item.seqNo}`) || findByNo(p.t.ministry, p.t.no, p.t.kind, p.law.name)) {
      lines.push({ ...p, action: "있음", attachedTo: null });
      continue;
    }
    if (p.t.correction) {
      // 1) 제목의 원래 공고번호 2) 같은 법령 30일 안 가장 최근 예고
      const byNo = p.t.originalNo
        ? (findByNo(p.t.ministry, p.t.originalNo, p.t.kind, p.law.name) ?? fresh.find((f) => f.no === p.t.originalNo && sameMinistry(f.ministry, p.t.ministry)))
        : undefined;
      const recent = byNo
        ? null
        : [...all.filter((r) => r.law_name === p.law.name && r.noticed_on && dayDiff(String(r.noticed_on).slice(0, 10), p.item.publishedOn) <= CORRECTION_DAYS && String(r.noticed_on).slice(0, 10) <= p.item.publishedOn)]
            .sort((a, b) => String(b.noticed_on).localeCompare(String(a.noticed_on)))[0] ??
          [...fresh.filter((f) => f.law === p.law.name && dayDiff(f.on, p.item.publishedOn) <= CORRECTION_DAYS)].at(-1) ??
          null;
      const target = byNo ?? recent;
      if (target) {
        const t = target as Partial<ExistingRow> & { label?: string };
        lines.push({ ...p, action: "정정", attachedTo: t.label ?? `${t.ministry ?? ""} 제${noNorm(t.notice_no)}호 · ${t.title ?? ""}` });
        continue;
      }
    }
    lines.push({ ...p, action: "새로", attachedTo: null });
    fresh.push({ ministry: p.t.ministry, no: p.t.no, law: p.law.name, on: p.item.publishedOn, label });
  }
  lines.sort((a, b) => b.item.publishedOn.localeCompare(a.item.publishedOn));
  return { lines, picked: picked.length };
}

/** 새 줄 넣기. history = 처음 본 날을 관보 발행일 09:00(서울)으로(올해 이력이 카드·최근 7일에 몰리지 않게) */
export async function applyGazetteNotices(db: SupabaseClient, plan: GazetteNoticePlan, now: Date, history = false): Promise<number> {
  const fresh = plan.lines.filter((l) => l.action === "새로");
  if (!fresh.length) return 0;
  const nowIso = now.toISOString();
  const rows: NoticeRow[] = fresh.map((l) => ({
    kind: l.t.kind,
    notice_seq: `${GAZETTE_NOTICE_PREFIX}${l.item.seqNo}`,
    mapping_id: "",
    announce_type: "관보",
    title: l.t.inner,
    law_name: l.law.name,
    law_class: "",
    ministry: l.t.ministry || l.item.institution,
    department: null,
    notice_no: l.t.no,
    noticed_on: l.item.publishedOn,
    starts_on: null,
    ends_on: null,
    modified_on: null,
    status: "",
    url: l.item.pdfUrl,
    content_text: null,
    content_at: null,
    first_seen_at: history ? noticeFirstSeenAt(l.item.publishedOn, now) : nowIso,
    last_seen_at: nowIso,
  }));
  const { error } = await db.from(NOTICES_TABLE).insert(rows);
  if (error) throw new Error(`관보 예고 저장 실패: ${error.message}`);
  return rows.length;
}

/** 메일에 넣을 새 예고(마감일 모름 → 메일에 "(의견 마감 원문 확인)") */
export function gazetteNoticeAlerts(plan: GazetteNoticePlan): AlertLawNotice[] {
  return plan.lines.filter((l) => l.action === "새로").map((l) => ({ kind: l.t.kind, title: l.t.inner, endsOn: null, url: l.item.pdfUrl, lawName: l.law.name }));
}
