// /regulation 화면에 보여 줄 자료를 DB에서 읽는다. 서버에서만 쓴다(secret 키 클라이언트).
// 서버 컴포넌트(page.tsx)와 서버 동작(actions.ts)만 이 파일을 부른다. 'use client' 파일에서 부르지 않는다.
// regulation_customs_requirements, regulation_chem_facts는 읽기만 한다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { customsApplies } from "./applicability";
import type { Applies } from "./applicability";
import { APPLIES_ORDER } from "./alert";
import { codesUnder, hsIndex } from "./hs-codes";
import { activeCodes, loadSettingLog, slotsFor } from "./item-settings";
import type { ItemSetting, SettingLogRow } from "./item-settings";
import { REGULATION_ITEMS } from "./items";
import type { RegulationItem } from "./items";
import { lawPageUrl } from "../_adapters/law-go-kr";
import { LAW_WATCH } from "./law-watch";
import type { LawWatch } from "./law-watch";
import { listRecipients } from "./recipients";
import type { Recipient } from "./recipients";

export type ChangeSourceAll = "customs" | "A" | "B" | "C" | "law";

export type ChangeRow = {
  id: number;
  detectedAt: string;
  source: ChangeSourceAll;
  changeType: "추가" | "삭제" | "값 변경";
  itemNo: number | null;
  nameKo: string | null;
  key: string;
  field: string;
  beforeValue: string | null;
  afterValue: string | null;
  applies: Applies;
  reviewed: boolean;
  revisedOn: string | null; // 개정일 YYYY-MM-DD (법령 공포·발령일, 세관장확인 적용 시작일)
  effectiveOn: string | null; // 시행일 YYYY-MM-DD
};

export type LastRun = {
  startedAt: string;
  success: boolean;
  failedSources: string[]; // 예: ["세관장확인", "C"]
  newHsFileModified: string | null; // 매일 실행이 찾은 "새 HS부호 파일" 수정일 (세관장확인 note에서 읽음)
};

export type Summary = {
  changedRegulations: number; // 확인 안 한 customs/A/B/C
  changedLaws: number; // 확인 안 한 law
  needCheck: number; // 확인 안 한 '확인 필요'
  failedSources: number; // 가장 최근 실행에서 실패한 출처 수
};

export type SlotView = {
  default: string; // items.ts 원래 코드
  defaultLabel: string; // items.ts 설명
  code: string; // 지금 코드
  codeName: string; // HS 목록의 한글 품목명 (없으면 빈 글자)
  enabled: boolean;
  inHsList: boolean; // 지금 코드가 HS 목록에 있는지
  options: { code: string; nameKo: string }[]; // 같은 앞 6자리 아래 코드
};

export type ItemDetail = {
  item: RegulationItem;
  alertsEnabled: boolean;
  codesChanged: boolean; // items.ts 기본값과 다른지
  slots: SlotView[];
  log: SettingLogRow[];
  customs: { hsCode: string; lawName: string; agencyName: string; documentName: string; startDate: string; applies: Applies }[];
  chem: { source: "A" | "B" | "C"; category: string; value: string; noticeInfo: string }[];
};

const CHANGES_LIMIT = 500;
const REGULATION_SOURCES: ChangeSourceAll[] = ["customs", "A", "B", "C"];

/** 바뀐 내역 전부(최근 500줄). */
export async function loadChanges(db: SupabaseClient): Promise<ChangeRow[]> {
  const { data, error } = await db
    .from("regulation_changes")
    .select(
      "id, detected_at, source, change_type, item_no, name_ko, key, field, before_value, after_value, applies, reviewed, revised_on, effective_on",
    )
    .order("detected_at", { ascending: false })
    .limit(CHANGES_LIMIT);
  if (error) throw new Error(`바뀐 내역 읽기 실패: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: Number(r.id),
    detectedAt: String(r.detected_at),
    source: r.source as ChangeSourceAll,
    changeType: r.change_type as ChangeRow["changeType"],
    itemNo: r.item_no == null ? null : Number(r.item_no),
    nameKo: r.name_ko == null ? null : String(r.name_ko),
    key: String(r.key),
    field: String(r.field),
    beforeValue: r.before_value == null ? null : String(r.before_value),
    afterValue: r.after_value == null ? null : String(r.after_value),
    applies: r.applies as Applies,
    reviewed: r.reviewed === true,
    revisedOn: r.revised_on == null ? null : String(r.revised_on).slice(0, 10),
    effectiveOn: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
  }));
}

/** 최신 순 기준 날짜: 개정일이 있으면 개정일, 없으면 감지일(YYYY-MM-DD로 맞춰 비교). */
function recency(r: ChangeRow): string {
  return r.revisedOn ?? r.detectedAt.slice(0, 10);
}

/** 정렬: 확인 안 한 것 먼저 → 과거 이력이 아닌 줄 먼저 → 해당 여부 순서 → 최신 순(개정일, 없으면 감지일). */
export function sortChanges(rows: ChangeRow[]): ChangeRow[] {
  const rank = (a: Applies) => {
    const i = APPLIES_ORDER.indexOf(a);
    return i < 0 ? APPLIES_ORDER.length : i;
  };
  return [...rows].sort(
    (a, b) =>
      Number(a.reviewed) - Number(b.reviewed) ||
      Number(isPastHistory(a.field)) - Number(isPastHistory(b.field)) ||
      rank(a.applies) - rank(b.applies) ||
      recency(b).localeCompare(recency(a)) ||
      b.detectedAt.localeCompare(a.detectedAt) ||
      b.id - a.id,
  );
}

export function isRegulationSource(s: ChangeSourceAll): boolean {
  return REGULATION_SOURCES.includes(s);
}

/** 가장 최근 실행(regulation-customs, regulation-chem 중 최신 시각)의 결과. 기록이 없으면 null. */
export async function loadLastRun(db: SupabaseClient): Promise<LastRun | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, success, error, note")
    .in("source", ["regulation-customs", "regulation-chem", "regulation-law"])
    .order("started_at", { ascending: false })
    .limit(3);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  if (!data || data.length === 0) return null;

  // 한 번 실행하면 같은 시작 시각으로 두 줄이 남는다. 가장 최근 시각의 줄만 본다.
  const latest = String(data[0].started_at);
  const rows = data.filter((r) => String(r.started_at) === latest);
  const failed = new Set<string>();
  for (const r of rows) {
    if (r.success) continue;
    if (r.source === "regulation-customs") {
      failed.add("세관장확인");
      continue;
    }
    if (r.source === "regulation-law") {
      failed.add("법령(국가법령정보)");
      continue;
    }
    // A·B·C 실행의 오류 내용은 "A 7722-64-7: ..." 처럼 출처로 시작한다. 없으면(DB 오류 등) "A·B·C"로 본다.
    const sources = String(r.error ?? "")
      .split("\n")
      .map((line) => line.match(/^([ABC]) /)?.[1])
      .filter((s): s is string => Boolean(s));
    if (sources.length === 0) failed.add("A·B·C");
    for (const s of sources) failed.add(s);
  }
  // run-check.ts가 세관장확인 note에 "새 HS부호 파일(수정일 YYYY-MM-DD)"을 남긴다.
  const customsNote = String(rows.find((r) => r.source === "regulation-customs")?.note ?? "");
  const newHsFileModified = customsNote.match(/새 HS부호 파일\(수정일 (\d{4}-\d{2}-\d{2})\)/)?.[1] ?? null;
  return { startedAt: latest, success: rows.every((r) => r.success), failedSources: [...failed], newHsFileModified };
}

/** 요약 카드 숫자. 알림 꺼진 품목의 바뀐 내역은 빼고 센다(목록에는 보인다). */
export function summarize(changes: ChangeRow[], lastRun: LastRun | null, alertsOff: Set<number> = new Set()): Summary {
  const open = changes.filter((c) => !c.reviewed && !(c.itemNo != null && alertsOff.has(c.itemNo)));
  return {
    changedRegulations: open.filter((c) => isRegulationSource(c.source)).length,
    changedLaws: open.filter((c) => c.source === "law").length,
    needCheck: open.filter((c) => c.applies === "확인 필요").length,
    failedSources: lastRun?.failedSources.length ?? 0,
  };
}

/**
 * 품목별 현재 규제. q가 있으면 품명·CAS·HS 코드(기본 후보와 지금 코드)로 거른다.
 * onlyItems가 있으면 그 품목만(예: HS 코드 확인 필요 품목).
 * 세관장확인 요건은 "지금 조회할 코드"(품목 설정 반영) 기준이다.
 */
export async function loadItemDetails(
  db: SupabaseClient,
  q: string,
  settings: Map<number, ItemSetting>,
  onlyItems?: Set<number>,
): Promise<ItemDetail[]> {
  const needle = q.trim().toLowerCase().replace(/\./g, "");
  const items = REGULATION_ITEMS.filter((it) => {
    if (onlyItems && !onlyItems.has(it.no)) return false;
    if (!needle) return true;
    const codes = [...it.hsk10.map((h) => h.code), ...activeCodes(it, settings.get(it.no))];
    return (
      it.nameKo.toLowerCase().includes(needle) ||
      it.cas.includes(needle) ||
      it.hs6.includes(needle) ||
      codes.some((c) => c.includes(needle))
    );
  });
  if (items.length === 0) return [];

  const codes = [...new Set(items.flatMap((it) => activeCodes(it, settings.get(it.no))))];
  const casList = [...new Set(items.map((it) => it.cas))];
  const index = hsIndex();

  const [customsRes, chemRows, logs] = await Promise.all([
    db
      .from("regulation_customs_requirements")
      .select("hs_code, law_name, agency_name, document_name, start_date")
      .eq("is_active", true)
      .in("hs_code", codes),
    loadAllChemFacts(db, casList),
    loadSettingLog(db, items.map((it) => it.no)),
  ]);
  if (customsRes.error) throw new Error(`세관장확인 현재 상태 읽기 실패: ${customsRes.error.message}`);

  return items
    .slice()
    .sort((a, b) => a.no - b.no)
    .map((item) => {
      const setting = settings.get(item.no);
      const labels = new Map(item.hsk10.map((h) => [h.code, h.label]));
      const slots: SlotView[] = slotsFor(item, setting).map((s) => ({
        default: s.default,
        defaultLabel: labels.get(s.default) ?? "",
        code: s.code,
        codeName: index.get(s.code)?.nameKo ?? "",
        enabled: s.enabled,
        inHsList: index.has(s.code),
        options: codesUnder(s.default.slice(0, 6)).map((r) => ({ code: r.code, nameKo: r.nameKo })),
      }));
      const itemCodes = new Set(activeCodes(item, setting));
      const customs = (customsRes.data ?? [])
        .filter((r) => itemCodes.has(String(r.hs_code)))
        .map((r) => ({
          hsCode: String(r.hs_code),
          lawName: String(r.law_name),
          agencyName: String(r.agency_name),
          documentName: String(r.document_name),
          startDate: String(r.start_date ?? ""),
          applies: customsApplies(String(r.hs_code), String(r.law_name)),
        }))
        .sort((a, b) => a.hsCode.localeCompare(b.hsCode) || a.lawName.localeCompare(b.lawName));
      const chem = chemRows
        .filter((r) => r.cas === item.cas)
        .map(({ source, category, value, noticeInfo }) => ({ source, category, value, noticeInfo }));
      return {
        item,
        alertsEnabled: setting?.alertsEnabled ?? true,
        codesChanged: Boolean(setting?.codeSlots),
        slots,
        log: logs.get(item.no) ?? [],
        customs,
        chem,
      };
    });
}

async function loadAllChemFacts(db: SupabaseClient, casList: string[]) {
  const out: { cas: string; source: "A" | "B" | "C"; category: string; value: string; noticeInfo: string }[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("regulation_chem_facts")
      .select("cas, source, category, value, notice_info")
      .eq("is_active", true)
      .in("cas", casList)
      .order("source")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`A·B·C 현재 상태 읽기 실패: ${error.message}`);
    for (const r of data ?? []) {
      out.push({
        cas: String(r.cas),
        source: r.source as "A" | "B" | "C",
        category: String(r.category),
        value: String(r.value),
        noticeInfo: String(r.notice_info ?? ""),
      });
    }
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/**
 * 과거 이력 줄의 field 앞 표시(customs-history.ts PAST_PREFIX와 같다).
 * 법령은 '[과거 이력] 개정', 세관장확인은 '[과거 이력] <법령> > 수입요건' 처럼 매일 비교의 칸 이름 앞에 붙는다.
 */
export const PAST_HISTORY_PREFIX = "[과거 이력] ";

/** 과거 이력 줄인지: field 가 '[과거 이력] '로 시작하는 것 하나의 규칙. */
export function isPastHistory(field: string): boolean {
  return field.startsWith(PAST_HISTORY_PREFIX);
}

/** 화면에 보일 칸 이름: '[과거 이력] ' 표시는 떼고 보인다(회색 "과거 이력" 표시가 따로 붙는다). */
export function displayField(field: string): string {
  return field.startsWith(PAST_HISTORY_PREFIX) ? field.slice(PAST_HISTORY_PREFIX.length) : field;
}

export type LawRowView = {
  watch: LawWatch;
  pastHistory: { detectedAt: string; text: string }[]; // 과거 이력(최신 순). text = 그 판 "공포 … / 시행 …"
  version: {
    lawKey: string;
    lawType: string;
    promulgatedOn: string | null;
    promulgationNo: string;
    revisionType: string;
    effectiveOn: string | null;
    ministry: string;
    lastSeenAt: string;
  } | null; // 아직 기준 저장 전이면 null
  url: string;
};

/** 관련 법령 탭: 감시 목록 순서대로 지금 판(regulation_law_versions)과 마지막 확인 시각. */
export async function loadLawView(db: SupabaseClient): Promise<{ rows: LawRowView[]; lastCheckedAt: string | null }> {
  const [versions, runs, past] = await Promise.all([
    db
      .from("regulation_law_versions")
      .select("kind, law_key, name, law_type, promulgated_on, promulgation_no, revision_type, effective_on, ministry, last_seen_at")
      .eq("is_active", true),
    db.from("collection_runs").select("started_at").eq("source", "regulation-law").order("started_at", { ascending: false }).limit(1),
    db
      .from("regulation_changes")
      .select("name_ko, detected_at, after_value")
      .eq("source", "law")
      .like("field", `${PAST_HISTORY_PREFIX}%`)
      .order("detected_at", { ascending: false })
      .limit(1000),
  ]);
  if (versions.error) throw new Error(`법령 판 읽기 실패: ${versions.error.message}`);
  if (past.error) throw new Error(`과거 이력 읽기 실패: ${past.error.message}`);
  const byName = new Map((versions.data ?? []).map((r) => [`${r.kind}|${r.name}`, r]));
  // 과거 이력은 법령 이름으로 묶는다(법령ID는 법률·시행령마다 다르고, 이름이 감시 목록과 같다).
  const pastByName = new Map<string, { detectedAt: string; text: string }[]>();
  for (const p of past.data ?? []) {
    const list = pastByName.get(String(p.name_ko)) ?? [];
    list.push({ detectedAt: String(p.detected_at), text: String(p.after_value ?? "") });
    pastByName.set(String(p.name_ko), list);
  }
  const rows = LAW_WATCH.map((w) => {
    const r = byName.get(`${w.kind}|${w.name}`);
    return {
      watch: w,
      pastHistory: pastByName.get(w.name) ?? [],
      version: r
        ? {
            lawKey: String(r.law_key),
            lawType: String(r.law_type ?? ""),
            promulgatedOn: r.promulgated_on == null ? null : String(r.promulgated_on).slice(0, 10),
            promulgationNo: String(r.promulgation_no ?? ""),
            revisionType: String(r.revision_type ?? ""),
            effectiveOn: r.effective_on == null ? null : String(r.effective_on).slice(0, 10),
            ministry: String(r.ministry ?? ""),
            lastSeenAt: String(r.last_seen_at),
          }
        : null,
      url: lawPageUrl(w.kind, w.name),
    };
  });
  return { rows, lastCheckedAt: runs.data?.[0]?.started_at ? String(runs.data[0].started_at) : null };
}

export async function loadRecipients(db: SupabaseClient): Promise<Recipient[]> {
  return listRecipients(db);
}
