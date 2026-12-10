// 인도 표준국(in-bis, 86단계) 줄을 화면에 보일 때의 규칙(2026-12-09 담당자 결정). 읽기만(요청·쓰기 없음). 새 칸 없이 읽을 때 계산한다.
//
// 1. 화학부 QCO 목록(in-dcpc, 25단계)과 같은 명령이면 한 줄(pairIndiaRows):
//    ① 같은 종류(품질관리명령·개정·철회·시행일 연기, overseas-doc-kinds.ts) + 관련 품목 하나 이상 같음 + 화학부 공포일이 BIS 관보 날짜보다 0~21일 뒤,
//       날짜 차이가 작은 것부터 1:1.
//    ② ①에서 남은 품질관리명령끼리 BIS 명령 이름(연도 있는 것)이 화학부 제목 안에 그대로 있으면 1:1. 단 그 화학부 줄 날짜가 같은 품목의
//       다른 BIS 명령과 0~21일 안이면 묶지 않는다(2026-12-09 시험: STPP 2022-03-14 화학부 줄이 2020 제정과 잘못 묶이던 것).
//    시행 예정 줄(docKey "upcoming|")은 짝 짓지 않는다. 짝이 된 BIS 줄은 숨기고 화학부 줄 상세에 BIS 정보·링크를 같이 보인다.
//    날짜·품목만 가까운 STPP 6쌍(BIS 개정 ↔ 화학부 시행일 연기·품질관리명령)은 같은 명령인지 확인되지 않아 따로 둔다(담당자 결정).
// 2. 철회(bisWithdrawals): 같은 IS 번호 + 같은 명령 이름 바탕(종류 말·연도 포함, in-bis/parse.ts orderBase)의 철회 명령이 있으면
//    그 앞 날짜의 품질관리명령·개정·시행일 연기 줄은 "철회됨 (철회 날짜)". IS 번호만으로는 정하지 않는다(같은 표준에 뒤에 새 QCO 가 나올 수 있다).
//    예: "Rescind Sodium Tripolyphosphate (Quality Control) Order, 2020" → "Sodium Tripolyphosphate (Quality Control) Order, 2020" 의 제정·개정 8줄.
//    철회 문단이 없는 명령(가성소다 Order 2018 등)은 아무것도 붙이지 않는다(효력은 표만으로 알 수 없어 "시행 중"이라고 하지 않음).
// 3. 시행 예정 줄 ↔ 같은 QCO 의 Scheme-I 명령 줄(mergeUpcoming): 같은 IS 번호 + 명령 줄이 품질관리명령 + 두 줄의 공포일이 같음
//    (어댑터가 시행 예정 줄의 공포일을 그 IS 번호의 가장 늦은 품질관리명령 날짜로 넣는다) → 화면에는 한 줄.
//    보이는 줄 = 처음 본 날이 더 늦은 줄(같으면 명령 줄). 기준을 넣은 날은 둘 다 공포일이라 명령 줄이 보이고,
//    시행일이 바뀌면 시행 예정 줄의 처음 본 날이 그 시각이 되어 시행 예정 줄(시행일 연기·변경)이 보인다 → 카드·메일에 한 번.
//    숨긴 줄도 DB 에 남아 매일 시행일을 비교한다. 상세에 두 표 링크·공포일·지금 시행일.
// 숨긴 줄은 해외 규제 목록·"새 해외 문서" 카드·품목 상세 해외 건수·메일에서 모두 뺀다. 메일은 짝 중 한 줄이 이미 지난 메일 기간 앞에 보였으면 다른 줄을 넣지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { orderBase } from "../_adapters/overseas/in-bis/parse";
import { docKindInfo } from "./overseas-doc-kinds";
import { OVERSEAS_TABLE } from "./overseas-check";

/** 짝 짓기에 쓰는 줄 */
export type IndiaRow = {
  id: number;
  source: "in-bis" | "in-dcpc";
  doc_key: string;
  title: string;
  doc_type: string;
  published_on: string | null;
  effective_on: string | null;
  effective_source: string | null;
  item_nos: number[];
  url: string;
  summary: string | null;
  first_seen_at: string;
};

/** 화학부 줄과 같은 명령인 BIS 줄 */
export type IndiaPair = { bis: IndiaRow; dcpc: IndiaRow; days: number; rule: "date" | "name" };

/** 시행 예정 줄과 같은 QCO 의 명령 줄. shown = 화면에 보이는 줄 */
export type UpcomingMerge = { qco: IndiaRow; upcoming: IndiaRow; shown: "qco" | "upcoming" };

/** 상세에 함께 보이는 다른 BIS 줄의 사실 */
export type BisTwin = {
  url: string;
  title: string;
  soNo: string | null;
  date: string | null;
  isProduct: string | null;
  withdrawnOn: string | null; // 이 명령이 철회된 날(같은 명령의 철회 줄이 있을 때만)
};

/** 시행 예정 줄과 합친 줄의 상세 정보 */
export type BisMate = {
  qco: { title: string; soNo: string | null; date: string | null; url: string };
  upcoming: { effectiveOn: string | null; previous: string | null; url: string; kind: string | null };
};

/** 날짜 짝의 최대 일수(화학부 공포일 - BIS 관보 날짜) */
export const PAIR_MAX_DAYS = 21;

const kindKo = (r: Pick<IndiaRow, "source" | "doc_type" | "title">) => docKindInfo(r.source, r.doc_type, r.title).ko;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
const shareItem = (a: number[], b: number[]) => a.some((n) => b.includes(n));
const norm = (s: string) => s.toLowerCase().replace(/\bthe\b/g, "").replace(/[^a-z0-9]/g, "");
export const isUpcomingRow = (r: Pick<IndiaRow, "doc_key">) => r.doc_key.startsWith("upcoming|");
/** docKey 의 IS 번호 열쇠("scheme1|IS6100|SO5309E" → "IS6100") */
const isKeyOf = (r: Pick<IndiaRow, "doc_key">) => r.doc_key.split("|")[1] ?? "";

/** 화학부 줄과 짝 짓기(순수 함수). 짝이 없는 줄은 결과에 없다 */
export function pairIndiaRows(bisRows: readonly IndiaRow[], dcpcRows: readonly IndiaRow[]): IndiaPair[] {
  const out: IndiaPair[] = [];
  const usedB = new Set<number>();
  const usedD = new Set<number>();
  const bis = bisRows.filter((b) => !isUpcomingRow(b));
  // ① 날짜
  const cands: IndiaPair[] = [];
  for (const b of bis) {
    if (!b.published_on) continue;
    const kb = kindKo(b);
    for (const d of dcpcRows) {
      if (!d.published_on || kindKo(d) !== kb || !shareItem(b.item_nos, d.item_nos)) continue;
      const days = dayDiff(d.published_on, b.published_on);
      if (days >= 0 && days <= PAIR_MAX_DAYS) cands.push({ bis: b, dcpc: d, days, rule: "date" });
    }
  }
  cands.sort((x, y) => x.days - y.days || x.bis.id - y.bis.id || x.dcpc.id - y.dcpc.id);
  for (const c of cands) {
    if (usedB.has(c.bis.id) || usedD.has(c.dcpc.id)) continue;
    usedB.add(c.bis.id);
    usedD.add(c.dcpc.id);
    out.push(c);
  }
  // ② QCO 이름·연도
  const nearOtherBis = (d: IndiaRow) =>
    bis.some((x) => x.published_on && d.published_on && shareItem(x.item_nos, d.item_nos) && dayDiff(d.published_on, x.published_on) >= 0 && dayDiff(d.published_on, x.published_on) <= PAIR_MAX_DAYS);
  for (const b of bis) {
    if (usedB.has(b.id) || kindKo(b) !== "품질관리명령") continue;
    const base = orderBase(b.title);
    if (!/(?:19|20)\d{2}$/.test(base) || base.length < 12) continue;
    const d = dcpcRows
      .filter((x) => !usedD.has(x.id) && kindKo(x) === "품질관리명령" && shareItem(b.item_nos, x.item_nos) && norm(x.title).includes(base) && !nearOtherBis(x))
      .sort((x, y) => (x.published_on ?? "").localeCompare(y.published_on ?? "") || x.id - y.id)[0];
    if (!d) continue;
    usedB.add(b.id);
    usedD.add(d.id);
    out.push({ bis: b, dcpc: d, days: b.published_on && d.published_on ? dayDiff(d.published_on, b.published_on) : 0, rule: "name" });
  }
  return out;
}

/** 철회된 BIS 명령 줄 id → 철회 날짜(순수 함수) */
export function bisWithdrawals(bisRows: readonly IndiaRow[]): Map<number, string> {
  const out = new Map<number, string>();
  const rows = bisRows.filter((r) => !isUpcomingRow(r));
  for (const w of rows) {
    if (kindKo(w) !== "철회" || !w.published_on) continue;
    const base = orderBase(w.title);
    if (!base) continue;
    for (const r of rows) {
      if (r.id === w.id || kindKo(r) === "철회" || isKeyOf(r) !== isKeyOf(w) || orderBase(r.title) !== base) continue;
      if (r.published_on && r.published_on > w.published_on) continue; // 철회 뒤에 나온 명령은 철회 대상이 아니다
      const cur = out.get(r.id);
      if (!cur || w.published_on < cur) out.set(r.id, w.published_on);
    }
  }
  return out;
}

/** 시행 예정 줄 ↔ 같은 QCO 의 명령 줄(순수 함수). dcpcPaired: 화학부 줄과 짝이 되어 이미 숨는 BIS 줄(그 명령 줄과는 합치지 않는다) */
export function mergeUpcoming(bisRows: readonly IndiaRow[], dcpcPaired: ReadonlySet<number> = new Set()): UpcomingMerge[] {
  const out: UpcomingMerge[] = [];
  const used = new Set<number>();
  for (const u of bisRows.filter(isUpcomingRow)) {
    if (!u.published_on) continue;
    const q = bisRows.find(
      (r) => !isUpcomingRow(r) && !used.has(r.id) && !dcpcPaired.has(r.id) && isKeyOf(r) === isKeyOf(u) && kindKo(r) === "품질관리명령" && r.published_on === u.published_on,
    );
    if (!q) continue;
    used.add(q.id);
    out.push({ qco: q, upcoming: u, shown: Date.parse(u.first_seen_at) > Date.parse(q.first_seen_at) ? "upcoming" : "qco" });
  }
  return out;
}

/** BIS 줄 → 상세에 보일 사실 */
export function bisTwinOf(b: IndiaRow, withdrawnOn: string | null = null): BisTwin {
  const no = docKindInfo(b.source, b.doc_type, b.title).number;
  return { url: b.url, title: b.title, soNo: no, date: b.published_on, isProduct: b.summary, withdrawnOn };
}

/** 합친 시행 예정·명령 줄의 상세 정보 */
export function bisMateOf(m: UpcomingMerge): BisMate {
  const u = m.upcoming;
  const k = docKindInfo(u.source, u.doc_type, u.title);
  return {
    qco: { title: m.qco.title, soNo: docKindInfo(m.qco.source, m.qco.doc_type, m.qco.title).number, date: m.qco.published_on, url: m.qco.url },
    upcoming: { effectiveOn: u.effective_on, previous: /이전 시행일 (\d{4}-\d{2}-\d{2})/.exec(u.effective_source ?? "")?.[1] ?? null, url: u.url, kind: k.ko },
  };
}

/** 화면 계산 결과: 숨길 줄, 화학부 줄의 BIS 정보, 합친 줄의 상세, 철회 날짜 */
export type IndiaView = {
  pairs: IndiaPair[];
  merges: UpcomingMerge[];
  hidden: Set<number>;
  twinOfDcpc: Map<number, BisTwin>;
  mateOf: Map<number, BisMate>;
  withdrawnOf: Map<number, string>;
};

/** 줄 목록 → 화면 계산(순수 함수) */
export function indiaView(rows: readonly IndiaRow[]): IndiaView {
  const bis = rows.filter((r) => r.source === "in-bis");
  const dcpc = rows.filter((r) => r.source === "in-dcpc");
  const pairs = bis.length ? pairIndiaRows(bis, dcpc) : [];
  const withdrawnOf = bisWithdrawals(bis);
  const paired = new Set(pairs.map((p) => p.bis.id));
  const merges = mergeUpcoming(bis, paired);
  const hidden = new Set<number>(paired);
  const mateOf = new Map<number, BisMate>();
  for (const m of merges) {
    hidden.add(m.shown === "qco" ? m.upcoming.id : m.qco.id);
    mateOf.set(m.shown === "qco" ? m.qco.id : m.upcoming.id, bisMateOf(m));
  }
  const twinOfDcpc = new Map(pairs.map((p) => [p.dcpc.id, bisTwinOf(p.bis, withdrawnOf.get(p.bis.id) ?? null)]));
  return { pairs, merges, hidden, twinOfDcpc, mateOf, withdrawnOf };
}

/** DB 의 켜진 인도 줄(BIS·화학부, 품목 있는 것)을 읽어 화면 계산. 줄이 적어(수십~백여 줄) 한 번에 읽는다 */
export async function loadIndiaView(db: SupabaseClient): Promise<IndiaView> {
  const { data, error } = await db
    .from(OVERSEAS_TABLE)
    .select("id, source, doc_key, title, doc_type, published_on, effective_on, effective_source, item_nos, url, summary, first_seen_at")
    .in("source", ["in-bis", "in-dcpc"])
    .eq("is_active", true)
    .limit(5000);
  if (error) throw new Error(`인도 줄 읽기 실패: ${error.message}`);
  const rows: IndiaRow[] = (data ?? [])
    .map((r) => ({
      id: Number(r.id),
      source: r.source as IndiaRow["source"],
      doc_key: String(r.doc_key ?? ""),
      title: String(r.title ?? ""),
      doc_type: String(r.doc_type ?? ""),
      published_on: r.published_on ? String(r.published_on) : null,
      effective_on: r.effective_on ? String(r.effective_on) : null,
      effective_source: r.effective_source ? String(r.effective_source) : null,
      item_nos: Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [],
      url: String(r.url ?? ""),
      summary: r.summary ? String(r.summary) : null,
      first_seen_at: String(r.first_seen_at),
    }))
    .filter((r) => r.item_nos.length > 0);
  return indiaView(rows);
}

/** 화면·카드·품목 건수에서 숨길 인도 줄 id */
export async function loadHiddenBisIds(db: SupabaseClient): Promise<Set<number>> {
  return (await loadIndiaView(db)).hidden;
}
