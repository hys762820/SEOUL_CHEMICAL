// 유해화학물질 지정 고시(2026-12-07, 50단계 3): 환경부·화학물질안전원 지정 고시 3개의 물질 목록에서 우리 품목(지금 품목 목록의 CAS)의
// 지정·해제와 기준(농도) 변경(73단계, 2026-12-09)만 변경 내역·메일·품목 상세에 남긴다. 고시가 개정돼도 우리 품목이 바뀌지 않으면 남기지 않는다(법령 감시 목록에는 넣지 않음).
// - 기준 변경: 앞 판·새 판에 둘 다 있는데 비교용 기준 글자(parseListing basis: 함량·구분, 제한·금지 내용, 명칭 안 함량 조건)가 다름. 고유번호만 바뀌면 아님.
// - 매일: 고시마다 국가법령정보 행정규칙 검색 1번(현행·시행 전 판). 판(일련번호)이 지난 성공 실행 기록과 같으면 끝.
//   바뀐 날만 새 판·앞 판의 상세 1번 + 목록 파일 1번씩(약 4번). 앞 판을 모르면(처음) 기준만 적는다.
//   지난 판은 collection_runs regulation-designation 의 note "판 <짧은 이름>=<일련번호>" 에서 읽는다(새 표·migration 없음).
// - 올해 이력(load-history.mjs --add-designation): since 이후 공포된 판과 그 바로 앞 판끼리 비교. field "[과거 이력] …", 감지일 = 공포일 09:00(서울), 메일 없음.
// - 목록이 불완전한 판(물질 줄이 MIN 미만, 첨부가 개정고시안뿐 등)은 비교하지 않고 기준으로만 쓴다.
// - 변경 내역 줄: source "law", name_ko = 고시 이름, key = CAS, field = DESIGNATION_FIELD, 추가(지정)·삭제(해제)·값 변경(기준 변경),
//   revised_on = 그 판 발령일, effective_on = 시행일(시행 전이면 화면 "시행 예정"·홈 다가오는 기한), applies "항상".
// 2026-12-07 시험(50단계 3): 인체등유해성물질 지정고시 제2026-5호 → 제2026-16호(2026-12-19 시행)에서 4. 인산 지정(인체급성 25%).

import { compareAttachment, fingerprint, QUANTITY_RULE, readQuantity } from "./attachment-watch";
import { DESIGNATION_BROAD_FIELD } from "./chem-broad";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import type { Change } from "./regulation-check";
import { readHwpxTables } from "./hwpx-lite";
import { readFirstSheet } from "./xlsx-lite";
import { DESIGNATION_FIELD, DESIGNATION_OR, designationShort, designationVersionOf, fieldLike, isDesignationField } from "./designation-view";

export type DesignationNotice = { name: string; short: string; query: string; file: RegExp; min: number; parse: "xlsx" | "hwpx" };

export const DESIGNATION_NOTICES: readonly DesignationNotice[] = [
  // 첨부 xlsx "[별표] 인체등유해성물질 목록(전체)": 고유번호│소번호│국문명│영문명│CAS│인체급성 함량│인체만성 함량│생태 함량│구분│(종전)유독물질 함량
  { name: "인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시", short: "인체등유해성물질", query: "인체급성유해성물질", file: /\.xlsx$/i, min: 500, parse: "xlsx" },
  // 첨부 전문 hwpx: 표 머리줄 "제한내용"=제한물질, "금지내용"=금지물질, 그 뒤 "CAS No." 표는 총칭 물질의 구체 목록
  { name: "제한물질·금지물질의 지정", short: "제한물질·금지물질", query: "제한물질·금지물질의 지정", file: /\.hwpx$/i, min: 50, parse: "hwpx" },
  // 첨부 전문 hwpx: 표 하나(번호│사고대비물질[영문명; CAS])
  { name: "사고대비물질의 지정", short: "사고대비물질", query: "사고대비물질의 지정", file: /\.hwpx$/i, min: 50, parse: "hwpx" },
];

export const DESIGNATION_RUN_SOURCE = "regulation-designation";
const HISTORY_PREFIX = "[과거 이력] ";
export { DESIGNATION_FIELD, designationShort, designationVersionOf, isDesignationField };

/**
 * 한 판의 목록: 물질 줄 수, 완전한지, CAS → 보여 주기용 지정 내용 글자(byCas), CAS → 비교용 기준 글자(basis, 73단계).
 * basis 는 고유번호·번호를 빼고 띄어쓰기·전각 기호를 한 모양으로 맞춘 글자라, 고유번호만 바뀌면 같다.
 */
export type Listing = { rows: number; complete: boolean; byCas: Map<string, string>; basis: Map<string, string>; file: string };

export function attachmentCas(text: string) {
  return text.normalize("NFKC").replace(/[‐‑–−]/g, "-").replace(/[ \t\r\n]*-[ \t\r\n]*/g, "-").match(CAS_RE);
}
const CAS_RE = /(?<![\d-])\d{2,7}-\d{2}-\d(?![\d-])/g;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
/** 비교용으로 맞추기: 전각→반각(NFKC: ％→%, ≧ 등), 띄어쓰기 없앰, 비슷한 기호 하나로 */
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[≧]/g, "≥")
    .replace(/[≦]/g, "≤")
    .replace(/[·ㆍ․‧]/g, "·")
    .replace(/\s+/g, "");

/**
 * 첨부 파일 하나 → 목록. 비교용 기준(basis, 73단계):
 * - 인체등유해성물질(xlsx): 인체급성·인체만성·생태 함량 칸과 구분 칸(고유번호 빼고).
 * - 제한물질·금지물질(hwpx, 표 머리줄 "고유번호 | 화학물질의 명칭 | 제한내용/금지내용"): 명칭 칸(함량 조건 "…0.1%이상 함유한 혼합물"이 여기 있음) + 제한·금지 내용 칸.
 *   뒤의 "고유번호 | 물질명 | CAS No." 표(총칭 물질의 구체 목록)는 명칭 칸만.
 * - 사고대비물질(hwpx, 머리줄 "번호 | 사고대비물질[영문명 및 CAS]"): 함량 칸이 따로 없어 명칭 칸("…이를 1% 이상 함유한 혼합물" 포함, 번호 빼고).
 */
export function parseListing(n: DesignationNotice, buf: Buffer, file: string): Listing {
  const byCas = new Map<string, string>();
  const basis = new Map<string, string>();
  const put = (cas: string[], text: string, base: string) => {
    for (const c of cas) {
      if (byCas.has(c)) continue;
      byCas.set(c, text);
      basis.set(c, norm(base));
    }
  };
  let rows = 0;
  if (n.parse === "xlsx") {
    for (const r of readFirstSheet(buf)) {
      const cas = attachmentCas(r[4] ?? "");
      if (!cas) continue;
      rows++;
      const pct = (v: string | undefined, label: string) => (v && v.trim() && v.trim() !== "-" ? `${label} ${v.trim()}%` : "");
      const parts = [pct(r[5], "인체급성유해성"), pct(r[6], "인체만성유해성"), pct(r[7], "생태유해성")].filter(Boolean);
      const text = `${parts.join(", ") || clean(r[8] ?? "") || "지정"} (고유번호 ${clean(r[0] ?? "")})`;
      put([...cas], text, [r[5], r[6], r[7], r[8]].map((v) => (v ?? "").trim()).join("|"));
    }
  } else {
    let kind = n.short === "사고대비물질" ? "사고대비물질" : "";
    for (const t of readHwpxTables(buf)) {
      const head = (t[0] ?? []).join(" ");
      if (/제한내용/.test(head)) kind = "제한물질";
      else if (/금지내용/.test(head)) kind = "금지물질";
      else if (/사고대비물질/.test(head)) kind = "사고대비물질";
      // 셋째 칸이 제한·금지 내용인 표만(CAS No. 표의 셋째 칸은 CAS 라 기준이 아니다)
      const hasRule = /제한내용|금지내용/.test(head);
      for (const r of t.slice(1)) {
        const line = clean(r.join(" | "));
        const cas = attachmentCas(line);
        if (!cas || !kind) continue;
        rows++;
        const name = clean(r[1] ?? "");
        const rule = hasRule ? clean(r[2] ?? "") : "";
        const text = `${kind}: ${clean(r.slice(0, 2).join(" ")).slice(0, 140)}${rule ? ` — ${rule.slice(0, 120)}` : ""}`;
        put([...cas], text, `${kind}|${name}|${rule}`);
      }
    }
  }
  return { rows, complete: rows >= n.min, byCas, basis, file };
}

/** 판 목록(같은 공포일·번호는 하나), 공포일 오래된 순 */
export async function listDesignationVersions(adapter: LawAdapter, n: DesignationNotice, from: string): Promise<LawVersion[]> {
  const all = (await adapter.searchHistory("admrul", n.query, { from, to: "2999-12-31", maxPages: 2 })).filter((v) => v.name === n.name);
  const seen = new Set<string>();
  return all
    .sort((a, b) => (a.promulgatedOn ?? "").localeCompare(b.promulgatedOn ?? "") || a.versionKey.localeCompare(b.versionKey))
    .filter((v) => {
      const k = `${v.promulgatedOn}|${v.promulgationNo}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
}

/** 지금 판(현행·시행 전 판 중 공포일이 가장 늦은 것) */
export async function currentDesignationVersion(adapter: LawAdapter, n: DesignationNotice): Promise<LawVersion | null> {
  const vs = (await adapter.searchCurrent("admrul", n.query)).filter((v) => v.name === n.name);
  return vs.sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? "") || b.versionKey.localeCompare(a.versionKey))[0] ?? null;
}

/** 그 판의 목록 파일을 받아 읽는다(상세 1번 + 파일 1번). 고르는 파일: 고시안·신구조문 아닌 것, 전문·목록 우선 */
export async function loadListing(adapter: LawAdapter, n: DesignationNotice, versionKey: string): Promise<Listing> {
  const d = await adapter.getAdmrulDetail(versionKey);
  const cands = d.attachments.filter((a) => n.file.test(a.name) && !/고시안|개정안|신구/.test(a.name));
  const att = cands.find((a) => /전문|목록/.test(a.name)) ?? cands[0];
  if (!att) return { rows: 0, complete: false, byCas: new Map(), basis: new Map(), file: d.attachments.map((a) => a.name).join(", ") || "(첨부 없음)" };
  const f = await adapter.downloadFile(att.url);
  return parseListing(n, Buffer.from(f.bytes), att.name);
}

/** text = 보여 줄 글자(지정: 새 판, 해제: 앞 판, 기준 변경: 새 판), prevText = 기준 변경의 앞 판 글자 */
export type DesignationDiff = { no: number; nameKo: string; cas: string; kind: "지정" | "해제" | "기준 변경"; text: string; prevText?: string };

/**
 * 두 판 목록의 우리 품목 지정·해제·기준 변경(73단계: 두 판에 다 있는데 비교용 기준 글자가 다름).
 * 어느 한쪽이 불완전하면 비교하지 않는다(빈 목록)
 */
export function diffListings(prev: Listing, next: Listing, items: readonly { no: number; nameKo: string; cas: string }[]): DesignationDiff[] {
  if (!prev.complete || !next.complete) return [];
  const out: DesignationDiff[] = [];
  for (const it of items) {
    const a = prev.byCas.get(it.cas);
    const b = next.byCas.get(it.cas);
    if (!a && b) out.push({ no: it.no, nameKo: it.nameKo, cas: it.cas, kind: "지정", text: b });
    else if (a && !b) out.push({ no: it.no, nameKo: it.nameKo, cas: it.cas, kind: "해제", text: a });
    else if (a && b && prev.basis.get(it.cas) !== next.basis.get(it.cas)) out.push({ no: it.no, nameKo: it.nameKo, cas: it.cas, kind: "기준 변경", text: b, prevText: a });
  }
  return out;
}

/** 우리 품목이 아닌 물질의 기준 변경 수(시험·이력 보기용, 비교가 실제로 돌았는지 확인). 어느 한쪽이 불완전하면 null */
export function otherBasisChangeCount(prev: Listing, next: Listing, items: readonly { cas: string }[]): number | null {
  if (!prev.complete || !next.complete) return null;
  const ours = new Set(items.map((i) => i.cas));
  return [...next.basis].filter(([c, b]) => !ours.has(c) && prev.basis.has(c) && prev.basis.get(c) !== b).length;
}

/** 화학 전반(58단계): 두 판 사이 우리 품목이 아닌 물질의 새로 지정·해제 수(CAS 기준). 어느 한쪽이 불완전하면 null */
export function broadDesignationCounts(prev: Listing, next: Listing, items: readonly { cas: string }[]): { add: number; remove: number } | null {
  if (!prev.complete || !next.complete) return null;
  const ours = new Set(items.map((i) => i.cas));
  const add = [...next.byCas.keys()].filter((c) => !prev.byCas.has(c) && !ours.has(c)).length;
  const remove = [...prev.byCas.keys()].filter((c) => !next.byCas.has(c) && !ours.has(c)).length;
  return { add, remove };
}

const versionText = (v: LawVersion) => `제${v.promulgationNo}호, ${v.promulgatedOn} 발령${v.effectiveOn ? `, ${v.effectiveOn} 시행` : ""}`;

/**
 * 지정·해제·기준 변경 하나 → 변경 내역 줄. 기준 변경(73단계)은 change_type "값 변경", field "유해화학물질 기준 변경",
 * before_value = "N. 품목 — 앞 판 기준"(판 없음), after_value = "N. 품목 — 새 판 기준 · 제…호, … 발령, … 시행"(지정 줄과 같은 모양)
 */
export function designationChange(n: DesignationNotice, v: LawVersion, d: DesignationDiff, history: boolean): Change {
  const value = `${d.no}. ${d.nameKo} — ${d.text} · ${versionText(v)}`;
  const basis = d.kind === "기준 변경";
  return {
    source: "law",
    change_type: d.kind === "지정" ? "추가" : d.kind === "해제" ? "삭제" : "값 변경",
    item_no: d.no,
    name_ko: n.name,
    key: d.cas,
    field: `${history ? HISTORY_PREFIX : ""}${d.kind === "지정" ? DESIGNATION_FIELD.add : d.kind === "해제" ? DESIGNATION_FIELD.remove : DESIGNATION_FIELD.basis}`,
    // 기준 변경의 앞 글자에는 판을 붙이지 않는다(매일 확인은 앞 판의 번호·날짜를 따로 받지 않음). 판은 after_value 쪽
    before_value: d.kind === "해제" ? value : basis ? `${d.no}. ${d.nameKo} — ${d.prevText ?? ""}` : null,
    after_value: d.kind === "해제" ? null : value,
    applies: "항상",
    revised_on: v.promulgatedOn ?? null,
    effective_on: v.effectiveOn ?? null,
  };
}

/** 화학 전반(58단계): 판이 바뀔 때 "다른 물질 새로 지정 N종 · 해제 N종" 한 줄(우리 품목 줄은 designationChange 로 따로). 둘 다 0이면 null */
export function designationBroadChange(n: DesignationNotice, v: LawVersion, c: { add: number; remove: number } | null, history: boolean): Change | null {
  if (!c || (c.add === 0 && c.remove === 0)) return null;
  return {
    source: "law",
    change_type: "값 변경",
    item_no: null,
    name_ko: n.name,
    key: `${n.short}@${v.versionKey}`,
    field: `${history ? HISTORY_PREFIX : ""}${DESIGNATION_BROAD_FIELD}`,
    before_value: null,
    after_value: `다른 물질 새로 지정 ${c.add}종 · 해제 ${c.remove}종 · ${versionText(v)}`,
    applies: "해당 없음(다른 물질)",
    revised_on: v.promulgatedOn ?? null,
    effective_on: v.effectiveOn ?? null,
  };
}

/** 실행 기록 note 의 "판 <짧은 이름>=<일련번호>" */
export async function loadDesignationState(db: SupabaseClient): Promise<Map<string, string>> {
  // 54단계: 성공한 실행만이 아니라 실패한 실행의 note 도 읽는다. 고시 3개 중 하나만 실패한 날에도 note 에는
  // 성공한 고시의 새 판과 실패한 고시의 예전 판이 적혀 있다(checkDesignations keys). 판이 적힌 가장 최근 실행부터, 고시마다 처음 나온 값.
  const { data, error } = await db
    .from("collection_runs")
    .select("note")
    .eq("source", DESIGNATION_RUN_SOURCE)
    .order("started_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(`지정 고시 실행 기록 읽기 실패: ${error.message}`);
  const out = new Map<string, string>();
  for (const r of data ?? []) {
    for (const m of String(r.note ?? "").matchAll(/판 ([^=,]+)=(\d+)/g)) if (!out.has(m[1].trim())) out.set(m[1].trim(), m[2]);
    for (const m of String(r.note ?? "").matchAll(/지문 ([^=,]+)=(\d+:[\d?-]+:[a-f0-9]{64})/g)) {
      if (!out.has(m[1])) out.set(m[1], m[2]);
    }
  }
  return out;
}

/**
 * 54단계: 이미 있는 같은 줄(같은 고시·CAS·지정/해제·발령일, 이력 줄 포함)은 뺀다. 매일 확인과 이력 불러오기(--add-designation)가 같이 쓴다. DB 읽기만
 */
export async function newDesignationChanges(db: SupabaseClient, changes: Change[]): Promise<Change[]> {
  if (changes.length === 0) return [];
  const { data, error } = await db
    .from("regulation_changes")
    .select("key, name_ko, change_type, revised_on, field")
    .eq("source", "law")
    // 73단계: 화학 전반 field 에 괄호가 있어 큰따옴표로 감싼다(감싸지 않으면 PostgREST 가 거르기를 못 읽어 오류였다)
    .or(`${DESIGNATION_OR},${fieldLike(DESIGNATION_BROAD_FIELD)},field.eq.별표·첨부 재확인`);
  if (error) throw new Error(`지정 고시 변경 내역 읽기 실패: ${error.message}`);
  // 73단계: 열쇠에 줄 종류(지정·해제·기준 변경·화학 전반, 이력 앞머리 뺀 field)도 넣는다(기준 변경 줄이 다른 줄과 겹쳐 빠지지 않게)
  const kindOf = (f: string) => f.replace(HISTORY_PREFIX, "");
  const had = new Set((data ?? []).map((e) => `${e.key}|${e.name_ko}|${e.change_type}|${kindOf(String(e.field))}|${String(e.revised_on ?? "").slice(0, 10)}`));
  return changes.filter((c) => !had.has(`${c.key}|${c.name_ko}|${c.change_type}|${kindOf(c.field)}|${c.revised_on ?? ""}`));
}

export function designationNote(keys: Map<string, string>, extra: string[]): string {
  return [...[...keys].map(([k, v]) => `${v.includes(":") ? "지문" : "판"} ${k}=${v}`), ...extra].join(", ");
}

export type DesignationRun = { changes: Change[]; keys: Map<string, string>; lines: string[]; errors: string[]; calls: number };

/** 매일 확인(DB 읽기만, 쓰기는 부르는 쪽). state = 지난 성공 실행의 판 */
export async function checkDesignations(
  adapter: LawAdapter,
  items: readonly { no: number; nameKo: string; cas: string }[],
  state: Map<string, string>,
): Promise<DesignationRun> {
  const out: DesignationRun = { changes: [], keys: new Map(state), lines: [], errors: [], calls: 0 };
  for (const n of DESIGNATION_NOTICES) {
    try {
      const v = await currentDesignationVersion(adapter, n);
      out.calls++;
      if (!v) {
        out.errors.push(`${n.short}: 현행 판을 찾지 못함`);
        continue;
      }
      const prevKey = state.get(n.short);
      const next = await loadListing(adapter, n, v.versionKey);
      out.calls += 2;
      if (!next.complete) throw new Error("지정 목록 불완전. 이전 기준 유지");
      const hash = fingerprint(JSON.stringify([...next.basis].sort(([a], [b]) => a.localeCompare(b))));
      const attachmentChanges = compareAttachment(out.keys, n.short + "파일", v, hash, "지정 목록 원문 검토");
      if (prevKey === v.versionKey) {
        out.changes.push(...attachmentChanges);
        out.lines.push(`${n.short}: ${attachmentChanges.length ? "첨부 재확인" : "그대로"}(${versionText(v)})`);
        continue;
      }
      if (!prevKey) {
        out.keys.set(n.short, v.versionKey);
        out.lines.push(`${n.short}: 처음 → 기준(${versionText(v)})`);
        continue;
      }
      const prev = await loadListing(adapter, n, prevKey);
      out.calls += 2;
      if (!prev.complete) throw new Error("이전 지정 목록 불완전. 이전 기준 유지");
      const diffs = diffListings(prev, next, items);
      // 54단계: 두 목록을 다 읽고 비교한 뒤에만 판을 새로 적는다(목록 받기가 실패하면 다음 실행이 같은 판끼리 다시 비교)
      out.keys.set(n.short, v.versionKey);
      out.lines.push(
        `${n.short}: 새 판 ${versionText(v)} — 목록 ${prev.rows}→${next.rows}줄${!prev.complete || !next.complete ? "(불완전한 목록이 있어 비교하지 않음, 기준만)" : ""}, 우리 품목 지정 ${diffs.filter((d) => d.kind === "지정").length} · 해제 ${diffs.filter((d) => d.kind === "해제").length} · 기준 변경 ${diffs.filter((d) => d.kind === "기준 변경").length}`,
      );
      for (const d of diffs) out.changes.push(designationChange(n, v, d, false));
      const broad = designationBroadChange(n, v, broadDesignationCounts(prev, next, items), false);
      if (broad) out.changes.push(broad);
    } catch (e) {
      const id = n.short + "파일";
      if (state.has(id)) out.keys.set(id, state.get(id)!);
      else out.keys.delete(id);
      out.errors.push(`${n.short}: ${e instanceof Error ? e.message : String(e)}`.slice(0, 200));
    }
  }
  try {
    const versions = (await adapter.searchCurrent("admrul", "유해화학물질의 규정수량"))
      .filter(v => v.name === QUANTITY_RULE)
      .sort((a, b) => (b.promulgatedOn ?? "").localeCompare(a.promulgatedOn ?? "") || b.versionKey.localeCompare(a.versionKey));
    const v = versions[0];
    if (!v) throw new Error("규정수량 고시 조회 실패");
    const latest = await readQuantity(adapter, v);
    out.calls += 3;
    const names = items.filter(it => latest.codes.has(it.cas)).map(it => it.nameKo);
    const review = "별표 2 CAS 일치 " + (names.join(", ") || "없음") + " · 수량 기준 원문 검토";
    if (!state.has("수량2") && versions[1]) {
      const old = await readQuantity(adapter, versions[1]);
      out.calls += 2;
      compareAttachment(out.keys, "수량2", versions[1], old.hash, review);
    }
    out.changes.push(...compareAttachment(out.keys, "수량2", v, latest.hash, review));
    out.lines.push(review);
  } catch (e) {
    out.errors.push("규정수량: " + (e instanceof Error ? e.message : "별표 조회 실패"));
  }
  return out;
}

export type DesignationHistoryRow = {
  notice: string;
  version: LawVersion;
  prev: LawVersion | null;
  diffs: DesignationDiff[];
  note: string;
  broad: { add: number; remove: number } | null; // 58단계: 우리 품목이 아닌 물질 새로 지정·해제 수
  otherBasis: number | null; // 73단계: 우리 품목이 아닌 물질 기준 변경 수(보기용, 저장하지 않음)
};

/** 올해 이력: since 이후 공포된 판마다 바로 앞 판과 비교. 마지막 판의 일련번호를 keys 에 */
export async function designationHistory(
  adapter: LawAdapter,
  items: readonly { no: number; nameKo: string; cas: string }[],
  since: string,
  log: (l: string) => void,
): Promise<{ rows: DesignationHistoryRow[]; keys: Map<string, string>; calls: number }> {
  const rows: DesignationHistoryRow[] = [];
  const keys = new Map<string, string>();
  let calls = 0;
  const cache = new Map<string, Listing>();
  const listing = async (n: DesignationNotice, key: string) => {
    if (!cache.has(key)) {
      cache.set(key, await loadListing(adapter, n, key));
      calls += 2;
    }
    return cache.get(key)!;
  };
  for (const n of DESIGNATION_NOTICES) {
    const vs = await listDesignationVersions(adapter, n, "2010-01-01");
    calls += 2;
    if (vs.length) keys.set(n.short, vs[vs.length - 1].versionKey);
    const idx = vs.findIndex((v) => (v.promulgatedOn ?? "") >= since);
    if (idx < 0) {
      log(`${n.short}: ${since} 이후 공포된 판 없음(지금 판 ${vs.length ? versionText(vs[vs.length - 1]) : "-"})`);
      continue;
    }
    for (let i = idx; i < vs.length; i++) {
      const v = vs[i];
      const p = i > 0 ? vs[i - 1] : null;
      const next = await listing(n, v.versionKey);
      const prev = p ? await listing(n, p.versionKey) : null;
      const diffs = prev ? diffListings(prev, next, items) : [];
      const note = !prev
        ? "앞 판 없음(기준만)"
        : !prev.complete || !next.complete
          ? `목록 불완전(앞 판 ${prev.rows}줄 ${prev.file} / 새 판 ${next.rows}줄) → 비교하지 않음, 기준만`
          : `목록 ${prev.rows}→${next.rows}줄`;
      rows.push({
        notice: n.name,
        version: v,
        prev: p,
        diffs,
        note,
        broad: prev ? broadDesignationCounts(prev, next, items) : null,
        otherBasis: prev ? otherBasisChangeCount(prev, next, items) : null,
      });
    }
  }
  return { rows, keys, calls };
}

/**
 * 품목 상세 줄: 지금 켜져 있는 지정(해제되지 않은 마지막 지정 또는 기준 변경) "국내 지정 고시: 인체급성유해성 25% (…) · 제2026-16호, … 시행".
 * 73단계: 마지막 줄이 기준 변경이면 그 새 판 기준(after_value)을 보여 준다(가장 최근 판의 기준)
 */
export function designationLines(changes: { item_no: number | null; field: string; change_type: string; name_ko: string | null; key: string; after_value: string | null; detected_at: string }[]): Map<number, string[]> {
  const last = new Map<string, (typeof changes)[number]>();
  for (const c of [...changes].sort((a, b) => a.detected_at.localeCompare(b.detected_at))) {
    if (c.item_no == null || !isDesignationField(c.field)) continue;
    last.set(`${c.item_no}|${c.name_ko}`, c);
  }
  const out = new Map<number, string[]>();
  for (const c of last.values()) {
    if (c.change_type === "삭제" || c.item_no == null) continue; // 해제면 없음, 지정(추가)·기준 변경(값 변경)이면 그 판의 기준
    const short = designationShort(c.name_ko);
    const value = (c.after_value ?? "").replace(/^\d+\. [^—]+ — /, "");
    out.set(c.item_no, [...(out.get(c.item_no) ?? []), `국내 지정 고시(${short}): ${value}`]);
  }
  return out;
}
