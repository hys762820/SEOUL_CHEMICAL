// 전략물자수출입고시 별표 비교(2026-12-09, 82단계). 서버·실행 파일에서만 쓴다. 73단계 chem-designation.ts 와 같이 "판이 바뀐 날만" 새 판·앞 판 별표를 읽는다.
// - 읽는 별표: 별표 2(이중용도품목) · 별표 2의2(상황허가 대상품목) · 별표 3(군용물자목록). 국가법령정보 행정규칙 본문 조회의 별표 원본(hwpx, hwpx-lite)을 먼저,
//   hwpx 가 아니면 같은 별표의 pdf(unpdf, 저장소에 이미 있는 패키지). 둘 다 안 되거나 글이 너무 적으면 "못 읽음" → "고시 개정" 줄 + 원문 확인 안내.
//   파일 받기는 User-Agent regulation-monitor/1.0, 요청 사이 2.2초(law.go.kr flDownload 만).
// - 표 모양(제38차, 2026-09-01 시행): 별표 2·3 은 통제번호·품목명·CAS 칸이 따로 없고 문단("a. 시아노겐 클로라이드 (CAS 506-77-4);")이라
//   문단마다 품목을 찾고 가장 가까운 앞쪽 통제번호(1C350, ML8 …)를 붙인다. 별표 2의2 는 7칸 표(… HS code …)라 HS 6자리를 보조 근거로 쓴다.
// - 구분(82단계 담당자 결정):
//   해당   = CAS 가 맞거나 번호 열거 줄("a. 이름 …") 맨 앞에 이름이 오고, 주석(주 N·Note·기술해설) 안이 아님
//   조건부 = 주석 안(특히 "적용되지 않는다·does not apply·제외" 주석의 열거 항목, 예: 별표 3 ML8 주1 f. Potassium nitrate) → 해당 여부 "확인 필요"
//   비해당 = CAS 없이 문장 속 낱말로만 나옴(시험 조건 "3% sodium chloride", "Solidified with Urea", 일반 낱말 "요소") → 기록하지 않음
//   두 글자 국문 이름(요소·인산 등)은 CAS·영문 이름이 같이 걸리거나 열거 줄 맨 앞일 때만.

import { extractText, getDocumentProxy } from "unpdf";
import type { AdmrulDetail, LawAdapter } from "../_adapters/law-go-kr";
import { casIn } from "./body-read";
import { readHwpxTables } from "./hwpx-lite";
import type { ListItem } from "./item-list";
import { kotraItemNames, kotraNameHit } from "./kotra-match";
import { OVERSEAS_NAMES } from "./overseas-names";
import type { Change } from "./regulation-check";
import {
  CTRL_UNKNOWN,
  STRATEGIC_FIELD,
  STRATEGIC_RULE,
  strategicHitText,
  type StrategicAnnex,
  type StrategicHit,
  type StrategicState,
  type StrategicStatus,
} from "./strategic-view";
import { unzip } from "./xlsx-lite";

export { STRATEGIC_FIELD, STRATEGIC_OPEN_FAIL_NOTE, STRATEGIC_RULE, STRATEGIC_RUN_SOURCE, stateNote } from "./strategic-view";
export type { StrategicAnnex, StrategicHit, StrategicState, StrategicStatus } from "./strategic-view";

const ANNEXES: { annex: StrategicAnnex; no: string; branch: string }[] = [
  { annex: "별표 2", no: "0002", branch: "00" },
  { annex: "별표 2의2", no: "0002", branch: "02" },
  { annex: "별표 3", no: "0003", branch: "00" },
];
/** 이보다 문단이 적거나 CAS 표기가 적으면 "줄 수 부족"(못 읽음) */
const MIN_PARAS = 100;
const MIN_CAS = 10;
const UA = "regulation-monitor/1.0";
const GAP_MS = 2200;
let lastFetch = 0;

/** 통제번호: 1C350, 2B001, 0A001, ML8 */
const CTRL = /(?<![A-Za-z0-9])(\d[A-E]\d{3}|ML\d{1,2})(?![0-9])/;
/** 통제번호 머리 줄: 번호 뒤가 띄어쓰기·끝("ML8", "ML8 폭발물…"). "1A004.c는 …", "ML8.c에 …"처럼 다른 번호를 가리키는 문장은 아님 */
const CTRL_HEAD = /^(\d[A-E]\d{3}|ML\d{1,2})(?=\s|$)/;
/** 번호 열거 줄: "a. ", "1. ", "iv) ", "- " */
const ENUM = /^\s*(?:[a-z]{1,2}|\d{1,2}|[ivx]{1,4})[.)]\s+|^\s*[-·•]\s+/;
/** 주석 머리(조건). "주의·N.B."는 다른 곳을 가리키는 안내라 주석으로 보지 않는다 */
const NOTE_HEAD = /^(?:주|기술해설|Note|Technical Notes?)\s*\d*\s*[:：.)]?(?:\s|$)/i;
const CROSS_REF = /^(?:주의|N\.B\.)\s*[:：]/i;
const EXCLUDE_WORDS = /적용되지\s*않|제외|does not apply|not apply|except/i;

type ItemNames = { no: number; nameKo: string; cas: string; hs6: string; ko: string[]; en: string[] };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function namesOf(items: readonly ListItem[]): ItemNames[] {
  const ko = kotraItemNames([...items]);
  return items.map((it) => {
    const base = OVERSEAS_NAMES[it.no];
    const en = [base?.en, ...(base?.enAlt ?? []), it.overseasNames?.en, ...(it.overseasNames?.enAlt ?? [])].filter((x): x is string => Boolean(x && x.trim()));
    return { no: it.no, nameKo: it.nameKo, cas: it.cas, hs6: String(it.hs6 ?? ""), ko: ko.filter((n) => n.no === it.no).map((n) => n.name), en: [...new Set(en.map((e) => e.trim()))] };
  });
}

/** 한 문단에서 이 품목이 걸린 근거. 없거나 비해당이면 null */
function matchPara(p: string, it: ItemNames): { via: string; strong: boolean } | null {
  const cas = Boolean(it.cas) && casIn(p, it.cas);
  const en = it.en.some((e) => new RegExp(`(?<![A-Za-z])${esc(e)}(?![A-Za-z])`, "i").test(p));
  const body = p.replace(ENUM, "");
  const enumLine = ENUM.test(p);
  const lead = (name: string) => enumLine && new RegExp(`^\\s*${esc(name)}(?![가-힣A-Za-z])`, "i").test(body);
  let ko = false;
  for (const n of it.ko) {
    if (!kotraNameHit(p, n)) continue;
    if ([...n].length <= 2 && !cas && !en && !lead(n)) continue; // 두 글자 이름은 CAS·영문 같이 또는 열거 줄 맨 앞만
    ko = true;
  }
  if (!cas && !en && !ko) return null;
  const leadHit = [...it.en, ...it.ko].some(lead);
  // CAS 가 맞거나 열거 줄 맨 앞이면 "강한" 근거(주석 밖이면 해당). 아니면 문장 속 낱말(비해당 후보)
  return { via: cas ? "CAS" : en ? "영문 이름" : "국문 이름", strong: cas || leadHit };
}

/**
 * 문단 i 를 다스리는 머리: 위로 올라가며 처음 만나는 주석 머리(주 N·Note·기술해설) 또는 항목 머리(통제번호 머리 줄,
 * 또는 열거 줄이 아니면서 ":"로 끝나는 "…다음의 것:" 줄). 주석의 조건 글은 머리 줄 + 다음 줄(줄바꿈으로 나뉜 pdf 도)
 */
function governing(ps: readonly string[], i: number): { kind: "ctrl" | "note" | "none"; text: string } {
  const lo = Math.max(0, i - 120);
  const ends = (s: string) => /[.;:：。)]\s*$/.test(s);
  for (let j = i; j >= lo; j--) {
    const q = ps[j].trim();
    if (CROSS_REF.test(q)) continue;
    if (NOTE_HEAD.test(q)) return { kind: "note", text: `${q} ${ps[j + 1] ?? ""} ${ps[j + 2] ?? ""}` };
    if (j < i && CTRL_HEAD.test(q)) return { kind: "ctrl", text: q };
    if (j < i && !ENUM.test(q) && /[:：]\s*$/.test(q)) {
      // ":"로 끝나는 줄: 그 문장의 첫 줄까지(앞 줄이 마침표·쌍점 등으로 끝나거나 열거 줄이면 멈춤, pdf 처럼 줄바꿈으로 나뉜 문장도)
      let s = j;
      while (s > lo && j - s < 6 && !ends(ps[s - 1]) && !ENUM.test(ps[s - 1])) s--;
      const st = ps[s].trim();
      if (NOTE_HEAD.test(st)) return { kind: "note", text: ps.slice(s, j + 2).join(" ") };
      if (CROSS_REF.test(st) || ENUM.test(st)) {
        j = s; // 다른 곳 안내·열거 소제목: 그 위로 계속
        continue;
      }
      return { kind: "ctrl", text: ps.slice(s, j + 1).join(" ") };
    }
  }
  return { kind: "none", text: "" };
}

/** 별표 1(전략물자·기술 색인) 줄: "1C450.a.5 시아노겐 클로라이드(Cyanogen chloride)", "1C350.1 티오디글리콜 (CAS 111-48-8)" */
export type IndexLine = { ctrl: string; text: string };
export function parseIndex(ps: readonly string[]): IndexLine[] {
  return ps.map((p) => p.match(/^(\d[A-E]\d{3}(?:\.[a-z0-9]+)*|ML\d{1,2}(?:\.[a-z0-9]+)*)\s+(.+)$/)).filter((m): m is RegExpMatchArray => m != null).map((m) => ({ ctrl: m[1], text: m[2] }));
}

/** 색인에서 이 품목의 통제번호(CAS → 영문·국문 이름 순). 못 찾으면 null */
function ctrlFromIndex(index: readonly IndexLine[], it: ItemNames): string | null {
  if (it.cas) {
    const c = index.find((x) => casIn(x.text, it.cas));
    if (c) return c.ctrl;
  }
  for (const e of it.en) {
    const c = index.find((x) => new RegExp(`(?<![A-Za-z])${esc(e)}(?![A-Za-z])`, "i").test(x.text));
    if (c) return c.ctrl;
  }
  for (const n of it.ko) {
    const c = index.find((x) => kotraNameHit(x.text, n) && ([...n].length > 2 || new RegExp(`^${esc(n)}(?![가-힣])`).test(x.text)));
    if (c) return c.ctrl;
  }
  return null;
}

function nearestCtrl(ps: readonly string[], i: number): string {
  for (let j = i; j >= Math.max(0, i - 400); j--) {
    const m = ps[j].match(CTRL);
    if (m) return m[1];
  }
  return "-";
}

/**
 * 문단 목록에서 우리 품목 찾기(별표 하나). 별표 2 는 통제번호가 왼쪽 칸에 따로 있어 본문에서 번호를 알 수 없으므로
 * "해당" 줄의 통제번호를 별표 1 색인(index)에서 CAS·이름으로 찾는다(조건부 줄은 주석이 붙은 항목의 번호 = 가까운 머리).
 */
export function findInParagraphs(ps: readonly string[], items: readonly ListItem[], annex: StrategicAnnex, index: readonly IndexLine[] | null = []): StrategicHit[] {
  const names = namesOf(items);
  const out = new Map<string, StrategicHit>();
  ps.forEach((p, i) => {
    for (const it of names) {
      const m = matchPara(p, it);
      if (!m) continue;
      const g = governing(ps, i);
      let status: StrategicStatus | null;
      if (g.kind === "note") status = m.strong || EXCLUDE_WORDS.test(g.text) ? "조건부" : null;
      else status = m.strong ? "해당" : null;
      if (!status) continue; // 비해당: 기록하지 않음
      // 별표 2 "해당" 줄: 색인에서 번호. 색인을 못 읽었으면(index = null) 줄은 남기고 번호 자리에 "번호 확인 못 함 · 원문 확인"(82단계 담당자 결정)
      const ctrl =
        status === "해당" && annex === "별표 2"
          ? index === null
            ? CTRL_UNKNOWN
            : (ctrlFromIndex(index, it) ?? nearestCtrl(ps, i))
          : nearestCtrl(ps, i);
      const key = `${it.no}|${annex}|${ctrl}`;
      const prev = out.get(key);
      if (prev && (prev.status === "해당" || status === "조건부")) continue; // 해당이 조건부보다 앞선다(국문·영문 같은 자리 두 번)
      out.set(key, { no: it.no, nameKo: it.nameKo, annex, ctrl, status, via: m.via, evidence: p.replace(/\s+/g, " ").trim().slice(0, 140) });
    }
  });
  return [...out.values()];
}

/** 별표 2의2 표 줄에서 HS 6자리 보조 근거(번호 칸 = 통제번호 자리) */
export function findByHs(rows: readonly string[][], items: readonly ListItem[]): StrategicHit[] {
  const out: StrategicHit[] = [];
  for (const it of items) {
    const h6 = String(it.hs6 ?? "");
    if (!/^\d{6}$/.test(h6)) continue;
    const re = new RegExp(`(?<!\\d)${h6.slice(0, 4)}\\.?${h6.slice(4)}(?!\\d)`);
    for (const r of rows) {
      if (r.length < 6 || !re.test(r.join(" "))) continue;
      out.push({ no: it.no, nameKo: it.nameKo, annex: "별표 2의2", ctrl: `상황허가 ${r[0].trim() || "-"}`, status: "해당", via: `HS ${h6}`, evidence: r.map((c) => c.replace(/\s+/g, " ").trim()).join(" | ").slice(0, 140) });
    }
  }
  return out;
}

/** hwpx → 문단 */
export function hwpxParagraphs(buf: Buffer): string[] {
  const z = unzip(buf);
  return [...z.keys()]
    .filter((k) => /Contents\/section\d+\.xml$/i.test(k))
    .sort()
    .flatMap((k) =>
      z
        .get(k)!
        .toString("utf8")
        .split("</hp:p>")
        .map((p) => p.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim())
        .filter(Boolean),
    );
}

async function getFile(url: string): Promise<Buffer> {
  const u = new URL(url.replace(/^http:/, "https:"));
  if (u.hostname !== "www.law.go.kr" || !/\/flDownload\.do$/.test(u.pathname)) throw new Error(`국가법령정보 파일 링크가 아님: ${u.hostname}${u.pathname}`);
  const wait = lastFetch + GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  try {
    const res = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(90_000) });
    if ([403, 412, 429, 503].includes(res.status)) throw new Error(`국가법령정보가 요청을 받지 않음(HTTP ${res.status})`);
    if (!res.ok) throw new Error(`파일 받기 실패 HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  } finally {
    lastFetch = Date.now();
  }
}

export type AnnexRead = { annex: StrategicAnnex; format: "hwpx" | "pdf" | null; paras: number; hits: StrategicHit[]; error: string | null };

type Paras = { format: "hwpx" | "pdf"; ps: string[]; rows: string[][] };

/** 별표 한 개의 문단: 원본 hwpx → 아니면 pdf → 아니면 오류(왜 못 읽었는지). enough = 줄 수 확인 */
async function readParas(detail: AdmrulDetail, no: string, branch: string, enough: (ps: string[]) => boolean): Promise<Paras> {
  const b = detail.byl.find((x) => x.kind === "별표" && x.no === no && (x.branch || "00") === branch);
  if (!b) throw new Error("첨부 없음");
  let why = "";
  if (b.fileUrl) {
    const buf = await getFile(b.fileUrl);
    if (buf.subarray(0, 2).toString() === "PK") {
      const ps = hwpxParagraphs(buf);
      if (enough(ps)) return { format: "hwpx", ps, rows: readHwpxTables(buf).flat() };
      why = `hwpx 줄 수 부족(문단 ${ps.length})`;
    } else why = "원본이 hwpx 가 아님(.hwp)";
  } else why = "원본 파일 없음";
  if (b.pdfUrl) {
    const buf = await getFile(b.pdfUrl);
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    const ps = (Array.isArray(text) ? text.join("\n") : text).split(/\n+/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    if (enough(ps)) return { format: "pdf", ps, rows: [] };
    why += ` / pdf 줄 수 부족(줄 ${ps.length})`;
  }
  throw new Error(why);
}

const enoughAnnex = (ps: string[]) => ps.length >= MIN_PARAS && (ps.join("\n").match(/\d{2,7}-\d{2}-\d/g) ?? []).length >= MIN_CAS;
/** 색인은 "통제번호 품목명" 줄이 50개 이상 */
const enoughIndex = (ps: string[]) => parseIndex(ps).length >= 50;

export type StrategicRead = { hits: StrategicHit[]; reads: AnnexRead[]; unreadable: string[]; indexMissing: boolean; indexError: string | null };

/**
 * 그 판의 별표 1(색인)·2·2의2·3(본문 조회 1번 + 파일 4~8번). 별표 2·2의2·3 중 하나라도 못 읽으면 unreadable 이 채워진다(→ "고시 개정" 줄 + 원문 확인).
 * 별표 1 을 못 읽으면 판 전체를 못 읽은 것으로 보지 않고, 별표 2 "해당" 줄의 통제번호만 "번호 확인 못 함 · 원문 확인"(indexMissing).
 */
export async function loadStrategicHits(adapter: LawAdapter, versionKey: string, items: readonly ListItem[]): Promise<StrategicRead> {
  const detail = await adapter.getAdmrulDetail(versionKey);
  const reads: AnnexRead[] = [];
  let index: IndexLine[] | null = null;
  let indexError: string | null = null;
  try {
    index = parseIndex((await readParas(detail, "0001", "00", enoughIndex)).ps);
  } catch (e) {
    indexError = `별표 1(색인): ${e instanceof Error ? e.message : String(e)}`;
  }
  for (const a of ANNEXES) {
    try {
      const p = await readParas(detail, a.no, a.branch, enoughAnnex);
      const hits = findInParagraphs(p.ps, items, a.annex, index);
      if (a.annex === "별표 2의2" && p.rows.length) hits.push(...findByHs(p.rows, items));
      reads.push({ annex: a.annex, format: p.format, paras: p.ps.length, hits, error: null });
    } catch (e) {
      reads.push({ annex: a.annex, format: null, paras: 0, hits: [], error: e instanceof Error ? e.message : String(e) });
    }
  }
  const unreadable = reads.filter((r) => r.error).map((r) => `${r.annex}: ${r.error}`);
  return { hits: reads.flatMap((r) => r.hits), reads, unreadable, indexMissing: index === null, indexError };
}

export { loadStrategicState } from "./strategic-state";

/** 읽은 결과 → 저장할 상태 */
export function toStrategicState(r: StrategicRead, version: { promulgationNo: string; promulgatedOn: string | null }): StrategicState {
  return {
    versionNo: version.promulgationNo,
    promulgatedOn: version.promulgatedOn,
    hits: r.hits.map((h) => ({ no: h.no, nameKo: h.nameKo, annex: h.annex, ctrl: h.ctrl, status: h.status, via: h.via })),
    unreadable: r.unreadable,
    indexMissing: r.indexMissing,
  };
}

export type StrategicDiff = { added: StrategicHit[]; removed: StrategicHit[]; changed: { before: StrategicHit; after: StrategicHit }[] };

/**
 * 품목·별표·통제번호로 맞춰 추가·해제·조건 변경(해당↔조건부). 한쪽에서 통제번호를 몰랐던(CTRL_UNKNOWN) 품목·별표는
 * 번호 없이 품목·별표로만 맞춘다(색인을 한 판만 못 읽어 생기는 가짜 추가·해제를 막음).
 */
export function strategicDiff(before: readonly StrategicHit[], after: readonly StrategicHit[]): StrategicDiff {
  // 번호를 모르는 줄은 별표 2 "해당" 줄에서만 생긴다 → 그 품목의 별표 2 해당 줄끼리만 번호 없이 맞춘다(조건부 줄은 번호로)
  const loose = new Set([...before, ...after].filter((h) => h.ctrl === CTRL_UNKNOWN).map((h) => `${h.no}|${h.annex}`));
  const keyOf = (h: StrategicHit) => (h.status === "해당" && loose.has(`${h.no}|${h.annex}`) ? `${h.no}|${h.annex}|해당*` : `${h.no}|${h.annex}|${h.ctrl}`);
  const b = new Map(before.map((h) => [keyOf(h), h]));
  const a = new Map(after.map((h) => [keyOf(h), h]));
  return {
    added: after.filter((h) => !b.has(keyOf(h))),
    removed: before.filter((h) => !a.has(keyOf(h))),
    changed: after.filter((h) => b.has(keyOf(h)) && b.get(keyOf(h))!.status !== h.status).map((h) => ({ before: b.get(keyOf(h))!, after: h })),
  };
}

const appliesOf = (s: StrategicStatus) => (s === "해당" ? ("용도에 따라" as const) : ("확인 필요" as const));

/** 비교 결과 → 변경 내역 줄. 날짜는 새 판 발령일·시행일 */
export function strategicChanges(
  d: StrategicDiff,
  version: { promulgatedOn: string | null; effectiveOn: string | null; promulgationNo: string },
  history = false,
): Change[] {
  const field = `${history ? "[과거 이력] " : ""}${STRATEGIC_FIELD}`;
  const tail = `${STRATEGIC_RULE} 제${version.promulgationNo}호(${version.promulgatedOn ?? "-"} 발령)`;
  const base = (h: StrategicHit) => ({ source: "law" as const, item_no: h.no, name_ko: STRATEGIC_RULE, key: `${h.annex} ${h.ctrl}`, field, revised_on: version.promulgatedOn, effective_on: version.effectiveOn });
  return [
    ...d.added.map((h): Change => ({ ...base(h), change_type: "추가", before_value: null, after_value: `${strategicHitText(h)} · ${tail}`, applies: appliesOf(h.status) })),
    ...d.removed.map((h): Change => ({ ...base(h), change_type: "삭제", before_value: strategicHitText(h), after_value: `별표에서 빠짐 · ${tail}`, applies: appliesOf(h.status) })),
    ...d.changed.map((c): Change => ({ ...base(c.after), change_type: "값 변경", before_value: strategicHitText(c.before), after_value: `${strategicHitText(c.after)} · ${tail}`, applies: appliesOf(c.after.status) })),
  ];
}
