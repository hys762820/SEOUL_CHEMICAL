// 일본 NITE-CHRIP 업데이트 이력 감시(2026-12-10, 92단계). 06:30 해외 확인이 사이트들과 동시에 부른다(하루 1번 + 새 회차 날만 별지 1번).
//
// 새 회차(처음 보는 날짜)가 생긴 날만 그 회차 별지(엑셀)를 받아, 남김 정보원 시트(KEEP_SOURCE_IDS)에서 우리 품목 CAS 가 있는 줄만 고른다.
// CAS 는 맞추는 데만 쓰고 저장 글·화면·메일·실행 기록 어디에도 넣지 않는다(이용조건 "CAS 登録番号を再配布することは禁じられています").
// 제3자 권리 자료(日本産業衛生学会·IARC·NTP·日化辞·JCIA BIGDr 등)·목록 정비(既存·新規公示·インベントリ)·GHS 분류·一般情報는 저장하지 않는다(EXCLUDE).
// 처음 보는 정보원 시트는 저장하지 않고 실행 기록 note 에 "새 정보원" 이름만 남긴다.
// 상태(본 회차 날짜)는 실행 기록 note "STATE:"(STATE 가 있는 가장 최근 성공 기록), 같은 줄은 열쇠로 한 번만(90·91단계 방식).
// 첫 실행(상태 없음)은 상태만(별지 받지 않음). 올해 이력은 run-jp-nite.mjs --baseline(--since, 기본 2026-01-01) → 기준 등록(알림 없음).

import { timeLimitText } from "../_adapters/overseas/common";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NiteStopError } from "../_adapters/overseas/jp-nite/real";
import type { NiteAdapter, NiteRound, NiteSheet } from "../_adapters/overseas/jp-nite/types";
import type { ListItem } from "./item-list";
import { fingerprint } from "./jp-maff";
import { NITE_LABEL, NITE_SITE_KO, NITE_SOURCE } from "./jp-nite-view";

export { NITE_SOURCE, NITE_SITE_KO } from "./jp-nite-view";
export const NITE_RUN_SOURCE = "regulation-overseas-jp-nite";
const TABLE_DOCS = "regulation_overseas_docs";

/** 남김 정보원(법·정부 규제, 2026-12-10 담당자 결정, 1단계 5번 구분). 시트 이름 = 정보원 ID */
export const KEEP_SOURCE_IDS: Readonly<Record<string, string>> = {
  RJ_01_001: "化審法：第一種特定化学物質",
  RJ_01_002: "化審法：第二種特定化学物質",
  RJ_01_010: "化審法：監視化学物質",
  RJ_01_020: "化審法：優先評価化学物質",
  RJ_01_021: "化審法：（取消）優先評価化学物質",
  RJ_01_060: "化審法：特定一般化学物質",
  RJ_02_002: "化管法（2023年4月以降）",
  RJ_03_001: "毒物及び劇物取締法",
  RJ_03_002: "毒物及び劇物取締法（除外物質）",
  RJ_04_011: "安衛法：製造等禁止物質",
  RJ_04_012: "安衛法：製造許可物質",
  RJ_04_021: "安衛法：名称等を表示し、又は通知すべき危険物及び有害物",
  RJ_04_022: "安衛法：がん原性物質",
  RJ_04_023: "安衛法：濃度基準値",
  RJ_04_024: "安衛法：皮膚等障害化学物質等",
  RJ_04_031: "安衛法：特定化学物質",
  RJ_04_041: "安衛法：有機溶剤",
  RJ_04_045: "安衛法：危険物",
  RJ_04_051: "安衛法：鉛等・四アルキル鉛等",
  RJ_04_061: "安衛法：作業環境評価基準の管理濃度",
  RJ_04_070: "安衛法：がん原性指針対象物質",
  RJ_04_071: "安衛法：強い変異原性が認められた化学物質",
  RJ_11_001: "化学兵器禁止法",
  RJ_12_001: "オゾン層保護法",
  RJ_13_001: "大気汚染防止法",
  RJ_14_001: "水質汚濁防止法",
  RJ_15_001: "土壌汚染対策法",
  RJ_16_001: "有害物質を含有する家庭用品の規制に関する法律",
  RJ_17_001: "消防法：危険物",
  RJ_17_002: "消防法：指定可燃物",
  RJ_17_003: "消防法：消防活動阻害物質",
  RJ_19_001: "高圧ガス保安法",
  RJ_19_002: "高圧ガス保安法：一般高圧ガス保安規則",
  RJ_19_003: "高圧ガス保安法：冷凍保安規則",
  RJ_20_001: "食品衛生法（規格基準 別表第1 第1表(1)）",
  RJ_20_002: "食品衛生法（規格基準 別表第1 第1表(2)）",
  RJ_20_003: "食品衛生法（規格基準 別表第1 第1表(3)）",
  RJ_20_004: "食品衛生法（規格基準 別表第1 第2表）",
  RJ_20_005: "食品衛生法：器具・容器包装ポジティブリスト 別表第1 第1表",
  RJ_20_006: "食品衛生法：器具・容器包装ポジティブリスト 別表第1 第2表",
  RJ_21_001: "火薬類取締法",
  RJ_22_001: "薬機法：化粧品基準",
  RJ_23_001: "麻薬及び向精神薬取締法",
  RO_01_001: "国連危険物輸送勧告（国連番号・分類）",
  RO_01_002: "ストックホルム条約（POPs）",
  RO_01_003: "ロッテルダム条約（PIC）",
  RO_02_002: "REACH：高懸念物質（SVHC）",
  RO_02_003: "EU：CLP調和分類",
  RO_02_004: "REACH：制限物質",
  RO_03_002: "TSCA：重要新規利用規則（SNUR）",
  RO_03_003: "TSCA：優先順位付け・リスク評価",
  RO_11_001: "中国：危険化学品目録（2015）",
  RO_12_001: "韓国：化評法／化管法 有害化学物質・重点管理物質",
  RO_13_003: "台湾：毒性化学物質",
  RO_13_004: "台湾：関注化学物質",
};
/** 제외 정보원(알고 있는 것). 이 밖의 ID 모양 시트는 "새 정보원"으로 note 에만 */
export const EXCLUDE_SOURCE_IDS: readonly string[] = [
  "RJ_01_030", "RJ_01_040", "RJ_01_050", "RJ_01_801", "RJ_01_802", "RJ_01_901", "RJ_01_902", // 化審法 번호 연결 정비·옛 분류
  "RJ_02_001", // 化管法 2023년 3월까지
  "RJ_04_001", "RJ_04_002", // 安衛法 既存·新規名称公表
  "RO_01_010", "RA_00_001", "RA_00_002", // HS 분류·ASEAN 데이터베이스
  "RO_02_001", "RO_03_001", "RO_12_010", "RO_12_020", "RO_13_001", "RO_13_002", // 인벤토리(목록 정비)
];
/** 제외 정보원 묶음(ID 앞): 一般情報 GI_·유해성 평가 CI_(GHS 분류·産業衛生学会·IARC 등)·시험 결과 TD_ */
const EXCLUDE_PREFIX = ["GI_", "CI_", "TD_"];
export type SheetKind = "keep" | "exclude" | "new" | "other";
export function sheetKind(s: Pick<NiteSheet, "id">): SheetKind {
  if (!s.id) return "other"; // 갱신 이력 요약·정보원 ID 목록·一般情報_名称 등
  if (KEEP_SOURCE_IDS[s.id]) return "keep";
  if (EXCLUDE_SOURCE_IDS.includes(s.id) || EXCLUDE_PREFIX.some((p) => s.id!.startsWith(p))) return "exclude";
  return "new";
}

const CHANGE_KO = { 追加: "추가", 削除: "삭제", 修正: "수정", "": "변경" } as const;
export const niteKind = (change: keyof typeof CHANGE_KO) => `일본 화학물질 목록 ${CHANGE_KO[change]}`;

/**
 * 지정 취소 목록(정보원 이름에 （取消）, 예: 化審法：（取消）優先評価化学物質, 2026-12-10 담당자 결정).
 * 이 목록에 追加 = 그 지정에서 빠짐("지정 취소"), 削除 = 취소가 거둬짐("지정 취소 철회"). 문서 종류는 "일본 화학물질 지정 취소" 하나.
 */
const CANCEL_MARK = /[（(]取消[）)]/;
const CANCEL_CHANGE_KO = { 追加: "지정 취소", 削除: "지정 취소 철회", 修正: "지정 취소 목록 수정", "": "지정 취소 목록 변경" } as const;
export const NITE_CANCEL_KIND = "일본 화학물질 지정 취소";
/** 지정 이름 한국어(쉬운 말 줄에 씀). 없으면 일본어 그대로 */
const LIST_KO: Readonly<Record<string, string>> = {
  優先評価化学物質: "우선평가화학물질",
  監視化学物質: "감시화학물질",
  第一種特定化学物質: "제1종 특정화학물질",
  第二種特定化学物質:"제2종 특정화학물질",
  特定一般化学物質: "특정일반화학물질",
};
export const isCancelList = (law: string) => CANCEL_MARK.test(law);
/** （取消） 뒤 지정 이름(법 이름·괄호 뺌): "化審法：（取消）優先評価化学物質" → "優先評価化学物質" */
const cancelTarget = (law: string) => law.replace(/^.*?[：:]/, "").replace(CANCEL_MARK, "").trim();
/** 화면에 보일 변경 이름·문서 종류·쉬운 말 한 줄 */
export function niteChangeView(law: string, change: keyof typeof CHANGE_KO): { changeKo: string; kind: string; plain: string | null } {
  if (!isCancelList(law)) return { changeKo: CHANGE_KO[change], kind: niteKind(change), plain: null };
  const target = cancelTarget(law);
  const ko = LIST_KO[target] ?? target;
  const plain =
    change === "追加" ? `${ko} 지정에서 빠짐` : change === "削除" ? `${ko} 지정 취소가 철회됨(다시 지정)` : `${ko} 지정 취소 목록이 바뀜(원문에서 확인)`;
  return { changeKo: CANCEL_CHANGE_KO[change], kind: NITE_CANCEL_KIND, plain };
}

/** 상태 = 본 회차 날짜들 */
const STATE_MARK = " | STATE:";
export function niteStateFromNote(note: string | null | undefined): string[] | null {
  const i = String(note ?? "").indexOf(STATE_MARK);
  if (i < 0) return null;
  try {
    const v = JSON.parse(String(note).slice(i + STATE_MARK.length));
    return Array.isArray(v) ? v.map(String) : null;
  } catch {
    return null;
  }
}
export function niteLatestState(records: readonly { success: boolean; note: string | null; started_at: string }[]): string[] | null {
  for (const r of [...records].sort((a, b) => (a.started_at < b.started_at ? 1 : -1))) {
    if (!r.success) continue;
    const s = niteStateFromNote(r.note);
    if (s) return s;
  }
  return null;
}
export const niteNoteWithState = (text: string, rounds: readonly NiteRound[]) => `${text}${STATE_MARK}${JSON.stringify(rounds.map((r) => r.date))}`;

/** 별지를 받을 회차: --baseline 이면 since 이후 별지 있는 회차 전부, 상태가 있으면 처음 보는 회차, 상태가 없으면(첫 실행) 없음 */
export function niteTargetRounds(rounds: readonly NiteRound[], prev: readonly string[] | null, opts: { baseline: boolean; since: string }): NiteRound[] {
  if (opts.baseline) return rounds.filter((r) => r.subUrl && r.date >= opts.since);
  if (!prev) return [];
  const seen = new Set(prev);
  return rounds.filter((r) => r.subUrl && !seen.has(r.date));
}

export type NiteDocRow = {
  source: string;
  country: "JP";
  doc_key: string;
  title: string;
  doc_type: string;
  issuer: string;
  published_on: string;
  effective_on: null;
  url: string;
  item_nos: number[];
  matched_terms: string[];
  summary: string;
  first_seen_at: string;
  last_seen_at: string;
};
export type NitePlan = { docs: NiteDocRow[]; newSources: string[]; rounds: number; targets: number; sheetsKept: number; sheetsExcluded: number };

/** 계획(순수). CAS 는 여기서 맞추고 결과(품목 번호·법·변경)만 남긴다 */
export function planNite(opts: {
  targets: readonly NiteRound[];
  subs: ReadonlyMap<string, NiteSheet[] | Error>;
  items: readonly ListItem[];
  known: ReadonlySet<string>;
  egovRecent: readonly { title: string; url: string; source: string }[];
  baseline: boolean;
  now: string;
  rounds: number;
}): NitePlan {
  const plan: NitePlan = { docs: [], newSources: [], rounds: opts.rounds, targets: opts.targets.length, sheetsKept: 0, sheetsExcluded: 0 };
  const byCas = new Map<string, ListItem[]>();
  for (const it of opts.items) if (it.cas) byCas.set(it.cas.trim(), [...(byCas.get(it.cas.trim()) ?? []), it]);
  const keys = new Set<string>();
  for (const r of opts.targets) {
    const sheets = opts.subs.get(r.date);
    if (!sheets || sheets instanceof Error) continue;
    for (const s of sheets) {
      const k = sheetKind(s);
      if (k === "new") plan.newSources.push(`${s.id} ${s.nameJa}`.trim());
      if (k !== "keep") {
        if (k === "exclude") plan.sheetsExcluded += 1;
        continue;
      }
      plan.sheetsKept += 1;
      const law = s.nameJa || KEEP_SOURCE_IDS[s.id!];
      for (const row of s.rows) {
        for (const it of byCas.get(row.cas) ?? []) {
          const key = `nite:${r.date}:${s.id}:${row.change || "変更"}:${fingerprint(row.cas)}`;
          if (keys.has(key) || opts.known.has(key)) continue;
          keys.add(key);
          const related = /化審法/.test(law) ? /化学物質の審査/ : /安衛法/.test(law) ? /労働安全衛生|特定化学物質|有機溶剤|ラベル|ＳＤＳ/ : null;
          const links = related ? opts.egovRecent.filter((e) => related.test(e.title)).map((e) => `같은 무렵 ${e.source === "jp-mhlw" ? "후생노동성" : "e-Gov"}: ${e.title} (${e.url})`) : [];
          // 지정 취소 목록（取消）이면 追加→"지정 취소", 削除→"지정 취소 철회"로 보이고 쉬운 말 한 줄을 맨 위에(열쇠는 원문 변경 그대로)
          const view = niteChangeView(law, row.change);
          plan.docs.push({
            source: NITE_SOURCE,
            country: "JP",
            doc_key: key,
            title: view.plain ? `${law}（${view.changeKo}）` : `${law}（${row.change || "変更"}）`,
            doc_type: view.kind,
            issuer: "NITE",
            published_on: r.date,
            effective_on: null,
            url: "https://www.chem-info.nite.go.jp/chem/chrip/chrip_search/html/update.html",
            item_nos: [it.no],
            matched_terms: [law, ...(opts.baseline ? [NITE_LABEL.baseline] : [])],
            summary: [...(view.plain ? [view.plain] : []), `회차: ${r.date}`, `법·목록: ${law}`, `변경: ${view.changeKo}`, `관련 품목: ${it.no}. ${it.nameKo}`, "원문: NITE-CHRIP 업데이트 이력과 그 회차 별지(엑셀)", ...links].join("\n"),
            first_seen_at: opts.baseline ? new Date(`${r.date}T09:00:00+09:00`).toISOString() : opts.now,
            last_seen_at: opts.now,
          });
        }
      }
    }
  }
  plan.newSources = [...new Set(plan.newSources)];
  return plan;
}

async function loadPrevState(db: SupabaseClient): Promise<string[] | null> {
  const { data, error } = await db.from("collection_runs").select("success, note, started_at").eq("source", NITE_RUN_SOURCE).order("started_at", { ascending: false }).limit(60);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  return niteLatestState((data ?? []).map((r) => ({ success: Boolean(r.success), note: r.note == null ? null : String(r.note), started_at: String(r.started_at) })));
}
async function loadKnownKeys(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from(TABLE_DOCS).select("doc_key").eq("source", NITE_SOURCE).limit(10_000);
  if (error) throw new Error(`NITE 줄 읽기 실패: ${error.message}`);
  return new Set((data ?? []).map((r) => String(r.doc_key)));
}
/** 최근 7일 안에 새로 잡힌 e-Gov·후생성 일본 줄(같은 법이면 상세에 같이 적는다) */
async function loadRecentJp(db: SupabaseClient, now: string): Promise<{ title: string; url: string; source: string }[]> {
  const since = new Date(new Date(now).getTime() - 7 * 86_400_000).toISOString();
  const { data, error } = await db.from(TABLE_DOCS).select("title, url, source").in("source", ["jp-egov", "jp-mhlw"]).gte("first_seen_at", since).limit(50);
  return error ? [] : (data ?? []).map((r) => ({ title: String(r.title), url: String(r.url), source: String(r.source) }));
}

export type NiteRunResult = { skipped: string | null; calls: number; seconds: number; plan: NitePlan | null; errors: string[] };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);

/** 한 번 실행. baseline(운영 1회·이력) = since 이후 회차 별지를 받아 기준 등록. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀 */
export async function runNiteCheck(opts: {
  db: SupabaseClient;
  adapter: NiteAdapter;
  items: readonly ListItem[];
  dryRun: boolean;
  baseline?: { since: string };
  now?: Date;
  log: (line: string) => void;
  record?: (r: { success: boolean; error?: string; itemCount: number; note: string; startedAt: Date }) => Promise<void>;
  /** 111단계: 06:30 해외 확인에서 이 작업의 시간 상한(ms). 넘으면 저장하지 않고 실패 "시간 초과(출처 상한 N초), 다음 날 다시"(상태 그대로). 손 명령은 없음 */
  timeLimitMs?: number | null;
}): Promise<NiteRunResult> {
  const startedAt = opts.now ?? new Date();
  const now = startedAt.toISOString();
  const t0 = Date.now();
  let late = false; // 111단계: 시간 상한을 넘었는지(저장 직전에 본다)
  const result: NiteRunResult = { skipped: null, calls: 0, seconds: 0, plan: null, errors: [] };
  let rounds: NiteRound[] = [];
  let prev: string[] | null = null;
  try {
    const [p, known, recent] = await Promise.all([loadPrevState(opts.db), loadKnownKeys(opts.db), loadRecentJp(opts.db, now)]);
    prev = p;
    rounds = await opts.adapter.history();
    const targets = niteTargetRounds(rounds, prev, { baseline: Boolean(opts.baseline), since: opts.baseline?.since ?? "9999" });
    const subs = new Map<string, NiteSheet[] | Error>();
    for (const r of targets) {
      try {
        subs.set(r.date, await opts.adapter.sub(r.subUrl!));
      } catch (e) {
        if (e instanceof NiteStopError) throw e;
        throw new Error(`${r.date} 회차 별지를 읽지 못함: ${errText(e)}`); // 다음에 다시(상태를 넘기지 않음)
      }
    }
    result.plan = planNite({ targets, subs, items: opts.items, known, egovRecent: recent, baseline: Boolean(opts.baseline), now, rounds: rounds.length });
    // 111단계: 시간 상한을 넘었으면 저장하지 않는다(다음 날 다시)
    late = opts.timeLimitMs != null && Date.now() - t0 > opts.timeLimitMs;
    if (late) result.errors.push(timeLimitText(opts.timeLimitMs ?? 0));
    if (!late && !opts.dryRun && result.plan.docs.length) {
      const { error } = await opts.db.from(TABLE_DOCS).insert(result.plan.docs);
      if (error) {
        if (/source_check|violates check constraint/i.test(error.message)) {
          result.skipped = `출처 제약에 jp-nite 가 없음(migration 전): ${error.message}`;
          opts.log(`${NITE_SITE_KO}: 건너뜀 — ${result.skipped}`);
        } else throw new Error(`NITE 줄 저장 실패: ${error.message}`);
      }
    }
  } catch (e) {
    result.errors.push(errText(e));
  }
  result.calls = opts.adapter.calls;
  result.seconds = Math.round((Date.now() - t0) / 100) / 10;
  const p = result.plan;
  const mode = opts.baseline ? `기준 등록(${opts.baseline.since} 이후)` : prev ? "매일" : "첫 실행(상태만)";
  const text = p
    ? `${mode}, 요청 ${result.calls}번, ${result.seconds}초, 회차 ${p.rounds}(별지 받은 회차 ${p.targets}), 남김 시트 ${p.sheetsKept}·제외 ${p.sheetsExcluded}, 새 줄 ${p.docs.length}` +
      (p.newSources.length ? `, 새 정보원: ${p.newSources.join(" / ")}` : "")
    : `요청 ${result.calls}번, 계획 없음`;
  const note = p && !result.errors.length ? niteNoteWithState(text, rounds) : text;
  if (!opts.dryRun && !result.skipped && opts.record)
    await opts.record({ success: result.errors.length === 0, error: result.errors.join("\n").slice(0, 4000) || undefined, itemCount: p?.docs.length ?? 0, note, startedAt });
  opts.log(`${NITE_SITE_KO} [${NITE_SOURCE}] ${text}${result.errors.length ? ` / 실패 ${result.errors.length}줄` : ""}`);
  return result;
}
