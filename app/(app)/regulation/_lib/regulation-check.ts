// 규제 변경 확인: 새로 조회한 결과(4·5단계 로직)를 DB의 현재 상태와 비교해 바뀐 것만 골라낸다.
//   - 세관장확인 → regulation_customs_requirements (같은 줄: hs_code + law_code + agency_code + document_name)
//   - A·B·C·D·E  → regulation_chem_facts          (같은 줄: cas + source + category)
//   - 변경 내역  → regulation_changes
// 표가 비어 있으면(맨 처음) 기준 저장만 하고 변경 내역은 남기지 않는다. 표에 줄이 없던 출처(새로 붙인 출처)도 그 출처만 기준 저장만 한다.
// 조회가 실패한 출처는 그 출처의 "삭제" 판단을 하지 않는다.

import type { SupabaseClient } from "@supabase/supabase-js";
import { customsApplies, CHEM_APPLIES } from "./applicability";
import type { Applies } from "./applicability";
import type { ChemBaseline, ChemSource } from "./chem-baseline";
import { NO_REQUIREMENT } from "./customs-baseline";
import { HAZMAT_B_CATEGORY, HAZMAT_FIELD, hazmatStates } from "./hazmat-view";
import type { CustomsBaseline } from "./customs-baseline";
import { normText, sameText } from "./collect-guard";

// regulation_changes.source 값. "law"(국가법령정보)는 law-check.ts가 쓴다.
export type ChangeSource = "customs" | ChemSource | "law";
export type ChangeType = "추가" | "삭제" | "값 변경";

/** 비교 단위 한 줄. 세관장확인 한 줄 또는 A·B·C 한 줄. */
export type Fact = {
  source: ChangeSource;
  key: string; // 같은 줄인지 판단하는 값
  keyValue: string; // hs_code 또는 cas
  itemNo: number | null;
  nameKo: string | null;
  label: string; // 사람이 읽는 줄 이름
  compare: Record<string, string>; // 바뀌었는지 비교하는 칸 (DB 열 이름 → 값)
  row: Record<string, string>; // DB에 넣을 칸 (같은 줄 기준 칸 + 비교 칸)
  applies: Applies;
  dbId?: number; // DB에서 읽은 줄이면 id
};

export type Change = {
  source: ChangeSource;
  change_type: ChangeType;
  item_no: number | null;
  name_ko: string | null;
  key: string;
  field: string;
  before_value: string | null;
  after_value: string | null;
  applies: Applies;
  /** 개정일 YYYY-MM-DD: 법령 공포(발령)일, 세관장확인 적용 시작일. 모르면 null(A·B·C는 늘 null). */
  revised_on?: string | null;
  /** 시행일 YYYY-MM-DD: 법령·행정규칙 시행일. 모르면 null. */
  effective_on?: string | null;
};

/** 20200406 → 2020-04-06. 형식이 아니면 null. */
export function ymdDash(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  if (/^\d{8}$/.test(t)) return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6)}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null;
}

export type TableName = "regulation_customs_requirements" | "regulation_chem_facts";

export type TablePlan = {
  table: TableName;
  firstRun: boolean; // 표가 비어 있어서 기준 저장만 하는지
  insert: Fact[]; // 처음 보는 줄
  reactivate: { fact: Fact; dbId: number }[]; // 예전에 없어졌다가 다시 생긴 줄
  update: { fact: Fact; dbId: number }[]; // 값이 바뀐 줄
  deactivate: Fact[]; // 없어진 줄
  touch: number[]; // 그대로인 줄 (last_seen_at만 바꿈)
  skippedDeleteSources: ChangeSource[]; // 조회 실패로 삭제 판단을 건너뛴 출처
  /** 표에 줄이 하나도 없던 출처(처음 붙인 출처, 예: 2026-12-05 42단계 D·E). 그 출처는 기준 저장만 하고 변경 내역을 남기지 않는다. */
  baselineOnlySources: ChangeSource[];
};

export type CheckPlan = {
  tables: TablePlan[];
  changes: Change[];
};

const FIELD_LABEL: Record<string, string> = {
  law_name: "법령 이름",
  agency_name: "기관 이름",
  start_date: "적용 시작일",
  value: "값",
  notice_info: "고시 정보",
};

// ---- 새로 조회한 결과 → Fact ----

/** HS 10자리 → 품목. 지금 품목 목록(item-list.ts loadItemList)에서 만든다. */
export type ItemLookup = Map<string, { no: number; nameKo: string }>;
/** CAS → 품목. */
export type CasLookup = Map<string, { no: number; nameKo: string }>;

/**
 * 코드 → 품목 지도. baseItems(지금 품목 목록의 원래 후보 코드)를 먼저 넣고, lookupItems(hsk10이 품목 설정의 지금 코드)를 더한다.
 * (예전에는 items.ts 후보를 모듈에서 바로 넣었다. 같은 순서·규칙이라 28종 결과는 같다.)
 */
export function buildItemLookup(
  lookupItems: readonly { no: number; nameKo: string; hsk10: { code: string }[] }[],
  baseItems: readonly { no: number; nameKo: string; hsk10: { code: string }[] }[] = [],
): ItemLookup {
  const map: ItemLookup = new Map();
  for (const it of [...baseItems, ...lookupItems]) {
    for (const h of it.hsk10) if (!map.has(h.code)) map.set(h.code, { no: it.no, nameKo: it.nameKo });
  }
  return map;
}

/** CAS → 품목 지도(지금 품목 목록 순서대로, 같은 CAS는 처음 것). */
export function buildCasLookup(items: readonly { no: number; nameKo: string; cas: string }[]): CasLookup {
  const map: CasLookup = new Map();
  for (const it of items) if (!map.has(it.cas)) map.set(it.cas, { no: it.no, nameKo: it.nameKo });
  return map;
}

export function customsFact(
  r: {
    hs_code: string;
    law_code: string;
    law_name: string;
    agency_code: string;
    agency_name: string;
    document_name: string;
    start_date: string;
  },
  lookup: ItemLookup,
): Fact {
  const item = lookup.get(r.hs_code);
  return {
    source: "customs",
    key: [r.hs_code, r.law_code, r.agency_code, r.document_name].join("|"),
    keyValue: r.hs_code,
    itemNo: item?.no ?? null,
    nameKo: item?.nameKo ?? null,
    label: `${r.law_name} / ${r.agency_name} / ${r.document_name}`,
    compare: { law_name: r.law_name, agency_name: r.agency_name, start_date: r.start_date },
    row: { ...r },
    applies: customsApplies(r.hs_code, r.law_name),
  };
}

export function chemFact(
  r: {
    cas: string;
    source: ChemSource;
    category: string;
    value: string;
    notice_info: string;
  },
  casLookup: CasLookup,
): Fact {
  const item = casLookup.get(r.cas);
  return {
    source: r.source,
    key: [r.cas, r.source, r.category].join("|"),
    keyValue: r.cas,
    itemNo: item?.no ?? null,
    nameKo: item?.nameKo ?? null,
    label: r.category || "검색 결과",
    compare: { value: r.value, notice_info: r.notice_info },
    row: { ...r },
    applies: CHEM_APPLIES,
  };
}

/** 4단계 결과를 Fact로. 요건이 없는 코드("없음" 줄)는 표에 넣지 않는다. 같은 줄은 하나만 남긴다. */
export function factsFromCustoms(b: CustomsBaseline, lookup: ItemLookup): Fact[] {
  return dedupe(
    b.rows
      .filter((r) => r.lawName !== NO_REQUIREMENT)
      .map((r) =>
        customsFact(
          {
            hs_code: r.hsCode,
            law_code: r.lawCode,
            law_name: r.lawName,
            agency_code: r.agencyCode,
            agency_name: r.agencyName,
            document_name: r.documentName,
            start_date: r.startDate,
          },
          lookup,
        ),
      ),
  );
}

/** 5단계 결과를 Fact로. 같은 줄은 하나만 남긴다. */
export function factsFromChem(b: ChemBaseline, casLookup: CasLookup): Fact[] {
  return dedupe(
    b.rows.map((r) =>
      chemFact({ cas: r.cas, source: r.source, category: r.category, value: r.value, notice_info: r.noticeInfo }, casLookup),
    ),
  );
}

function dedupe(facts: Fact[]): Fact[] {
  const seen = new Map<string, Fact>();
  for (const f of facts) if (!seen.has(f.key)) seen.set(f.key, f);
  return [...seen.values()];
}

// ---- 비교 ----

type DbFact = Fact & { dbId: number; isActive: boolean };

/**
 * 표 하나의 비교 계획을 만든다.
 * existing: 그 표의 모든 줄(없어진 줄 포함). fresh: 새로 조회한 줄.
 * failedSources: 조회가 실패한 출처. 그 출처의 줄은 없어져도 삭제로 보지 않는다.
 * isBaseline: 처음 보는 줄(없던 줄·꺼져 있던 줄)이어도 "추가"로 알리지 않고 기준으로만 저장할 줄(더한 뒤 처음 보는 품목의 식품첨가물 기준).
 */
export function planTable(
  table: TableName,
  existing: DbFact[],
  fresh: Fact[],
  failedSources: Set<ChangeSource>,
  isBaseline: (f: Fact) => boolean = () => false,
  /** 응답이 비어 와 지난 값을 지키는 줄의 key(collect-guard.ts guardBlanks). 삭제로 보지 않고 확인 시각도 바꾸지 않는다 */
  held: ReadonlySet<string> = new Set(),
): { plan: TablePlan; changes: Change[] } {
  const firstRun = existing.length === 0;
  // 같은 줄 찾기: 글자가 같은 것 먼저, 없으면 공백·전각 차이만 있는 것(2026-12-12. 이름 표기만 바뀐 날 거짓 추가·삭제가 생기지 않게). 켜진 줄이 먼저
  const byKey = new Map(existing.map((f) => [f.key, f]));
  const byNorm = new Map([...existing].sort((a, b) => Number(a.isActive) - Number(b.isActive)).map((f) => [normText(f.key), f]));
  const find = (f: Fact) => byKey.get(f.key) ?? byNorm.get(normText(f.key));
  const freshKeys = new Set(fresh.map((f) => find(f)?.key ?? f.key));
  const plan: TablePlan = {
    table,
    firstRun,
    insert: [],
    reactivate: [],
    update: [],
    deactivate: [],
    touch: [],
    skippedDeleteSources: [],
    baselineOnlySources: [],
  };
  // 출처별 처음: 표에 그 출처 줄이 하나도 없으면(없어진 줄 포함) 그 출처의 변경 내역은 남기지 않는다.
  const seenSources = new Set(existing.map((f) => f.source));
  plan.baselineOnlySources = firstRun ? [] : [...new Set(fresh.map((f) => f.source))].filter((s) => !seenSources.has(s));
  const changes: Change[] = [];
  // MSDS UN 번호로 찾은 해상 위험물 줄(49단계, notice_info 에 "MSDS"): 표에 하나도 없던 첫날은 기준 저장만(변경 내역 없음)
  const isMsdsE = (f: Fact) => f.source === "E" && (f.compare.notice_info ?? "").includes("MSDS");
  const msdsSeen = existing.some(isMsdsE);
  // 개정일: 세관장확인은 API의 적용 시작일(aplyStrtDt → start_date)이 있으면 그 날. A·B·C는 날짜 정보가 없어 비운다.
  // 시행일은 세관장확인·A·B·C 모두 비운다.
  const base = (f: Fact) => ({
    source: f.source,
    item_no: f.itemNo,
    name_ko: f.nameKo,
    key: f.keyValue,
    applies: f.applies,
    revised_on: f.source === "customs" ? ymdDash(f.compare.start_date) : null,
    effective_on: null,
  });

  for (const f of fresh) {
    const old = find(f);
    if (!old && !msdsSeen && isMsdsE(f)) {
      plan.insert.push(f);
    } else if (!old) {
      plan.insert.push(f);
      if (!isBaseline(f)) changes.push({ ...base(f), change_type: "추가", field: f.label, before_value: null, after_value: summary(f) });
    } else if (!old.isActive) {
      plan.reactivate.push({ fact: f, dbId: old.dbId });
      if (!isBaseline(f)) changes.push({ ...base(f), change_type: "추가", field: f.label, before_value: null, after_value: summary(f) });
    } else {
      const diffs = Object.keys(f.compare).filter((k) => !sameText(old.compare[k] ?? "", f.compare[k]));
      if (diffs.length === 0) {
        plan.touch.push(old.dbId);
      } else {
        plan.update.push({ fact: f, dbId: old.dbId });
        for (const k of diffs) {
          changes.push({
            ...base(f),
            change_type: "값 변경",
            field: `${f.label} > ${FIELD_LABEL[k] ?? k}`,
            before_value: old.compare[k] ?? "",
            after_value: f.compare[k],
          });
        }
      }
    }
  }

  const skipped = new Set<ChangeSource>();
  for (const old of existing) {
    if (!old.isActive || freshKeys.has(old.key) || held.has(old.key)) continue;
    if (failedSources.has(old.source)) {
      // 조회 실패로 확인하지 못한 줄: 삭제로 보지 않고 그대로 둔다(last_seen_at도 바꾸지 않는다).
      skipped.add(old.source);
      continue;
    }
    plan.deactivate.push(old);
    // 삭제는 없어진 줄의 적용 시작일이 "바뀐 날"이 아니므로 개정일을 비운다.
    changes.push({
      ...base(old),
      revised_on: null,
      change_type: "삭제",
      field: old.label,
      before_value: summary(old),
      after_value: null,
    });
  }
  plan.skippedDeleteSources = [...skipped];

  return { plan, changes: firstRun ? [] : changes.filter((c) => seenSources.has(c.source)) };
}

/**
 * 위험물 지정·해제(2026-12-07, 49단계, 판단은 hazmat-view.ts): 화학물질 표의 비교 계획과 같은 자료로, 품목마다 국내(C)·해상(E)
 * 위험물 여부가 지난번과 달라졌으면 "값 변경" 한 줄씩(field = HAZMAT_FIELD). 53단계: 위험물 그대로인데 국내 품명(종류)·해상 IMDG
 * 등급·용기등급이 바뀌어도 같은 칸에 한 줄(hazmat-view.ts hazmatKind 가 "종류 변경"·"등급 변경"으로 읽는다). 표가 처음이거나 그 출처를 처음 붙인 날,
 * 그 품목의 그 출처 조회가 실패한 날은 남기지 않는다(failedCas: "CAS|출처").
 */
export function hazmatChanges(existing: DbFact[], fresh: Fact[], plan: TablePlan, failedCas: Set<string>): Change[] {
  if (plan.firstRun) return [];
  const rowsOf = (facts: Fact[]) => {
    const m = new Map<string, { source: string; category: string; value: string; notice_info: string }[]>();
    for (const f of facts) {
      // C·E 전부와 B 의 "위험물안전관리법에 의한 규제"(국내 판단 보완, 49단계)
      if (f.source !== "C" && f.source !== "E" && !(f.source === "B" && f.row.category === HAZMAT_B_CATEGORY)) continue;
      const list = m.get(f.keyValue) ?? [];
      list.push({ source: f.source, category: f.row.category ?? "", value: f.compare.value ?? "", notice_info: f.compare.notice_info ?? "" });
      m.set(f.keyValue, list);
    }
    return m;
  };
  const before = rowsOf(existing.filter((f) => f.isActive));
  const after = rowsOf(fresh);
  const info = new Map(fresh.map((f) => [f.keyValue, f]));
  const out: Change[] = [];
  for (const [cas, rows] of after) {
    const f = info.get(cas)!;
    const b = hazmatStates(before.get(cas) ?? []);
    const a = hazmatStates(rows);
    for (const scope of ["C", "E"] as const) {
      const src = a[scope].source as ChangeSource;
      // 54단계: 소방청(C) 조회가 실패한 품목은 국내 판단을 건너뛴다(그날 C 줄이 없어 MSDS(B) 판단으로 넘어가 거짓 지정·해제가 생기지 않게)
      if (plan.baselineOnlySources.includes(src) || failedCas.has(`${cas}|${src}`) || failedCas.has(`${cas}|C`)) continue;
      if (!b[scope].known || !a[scope].known) continue;
      // 지정·해제, 또는 53단계: 앞뒤 모두 위험물이고 같은 출처의 종류·등급 값(detail)이 바뀜(국내 품명 / 해상 등급·용기등급)
      const flipped = b[scope].hazmat !== a[scope].hazmat;
      const regraded =
        b[scope].hazmat && a[scope].hazmat && b[scope].source === a[scope].source && b[scope].detail !== "" && a[scope].detail !== "" && !sameText(b[scope].detail, a[scope].detail);
      if (!flipped && !regraded) continue;
      out.push({
        source: src as ChangeSource,
        change_type: "값 변경",
        item_no: f.itemNo,
        name_ko: f.nameKo,
        key: cas,
        field: HAZMAT_FIELD[scope],
        before_value: b[scope].text,
        after_value: a[scope].text,
        applies: CHEM_APPLIES,
        revised_on: null,
        effective_on: null,
      });
    }
  }
  return out;
}

function summary(f: Fact): string {
  if (f.source === "customs") {
    return `${f.label}${f.compare.start_date ? ` (적용 ${f.compare.start_date})` : ""}`;
  }
  return `${f.compare.value}${f.compare.notice_info ? ` [${f.compare.notice_info}]` : ""}`;
}

// ---- DB 읽기 ----

const PAGE = 1000;

/** 표의 모든 줄을 읽는다. 표가 아직 없으면 null. */
export async function loadTable(
  db: SupabaseClient,
  table: TableName,
  lookup: ItemLookup,
  casLookup: CasLookup,
): Promise<DbFact[] | null> {
  const all: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(table).select("*").order("id").range(from, from + PAGE - 1);
    if (error) {
      if (isMissingTable(error)) return null;
      throw new Error(`${table} 읽기 실패: ${error.message}`);
    }
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return all.map((r) => {
    const s = (k: string) => (r[k] == null ? "" : String(r[k]));
    const fact =
      table === "regulation_customs_requirements"
        ? customsFact(
            {
              hs_code: s("hs_code"),
              law_code: s("law_code"),
              law_name: s("law_name"),
              agency_code: s("agency_code"),
              agency_name: s("agency_name"),
              document_name: s("document_name"),
              start_date: s("start_date"),
            },
            lookup,
          )
        : chemFact(
            {
              cas: s("cas"),
              source: s("source") as ChemSource,
              category: s("category"),
              value: s("value"),
              notice_info: s("notice_info"),
            },
            casLookup,
          );
    return { ...fact, dbId: Number(r.id), isActive: r.is_active === true };
  });
}

function isMissingTable(error: { code?: string; message: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /does not exist|Could not find the table/i.test(error.message);
}

// ---- DB 쓰기 ----

/** 비교 계획대로 표를 고치고 변경 내역을 넣는다. */
export async function applyPlan(db: SupabaseClient, plan: CheckPlan, now: Date): Promise<void> {
  const ts = now.toISOString();
  for (const t of plan.tables) {
    if (t.insert.length > 0) {
      const rows = t.insert.map((f) => ({ ...f.row, first_seen_at: ts, last_seen_at: ts, is_active: true }));
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await db.from(t.table).insert(rows.slice(i, i + 500));
        if (error) throw new Error(`${t.table} 추가 실패: ${error.message}`);
      }
    }
    for (const { fact, dbId } of t.reactivate) {
      const { error } = await db
        .from(t.table)
        .update({ ...fact.row, last_seen_at: ts, is_active: true })
        .eq("id", dbId);
      if (error) throw new Error(`${t.table} 다시 생긴 줄 저장 실패: ${error.message}`);
    }
    for (const { fact, dbId } of t.update) {
      const { error } = await db.from(t.table).update({ ...fact.row, last_seen_at: ts }).eq("id", dbId);
      if (error) throw new Error(`${t.table} 값 변경 저장 실패: ${error.message}`);
    }
    const deactivateIds = t.deactivate.map((f) => f.dbId!).filter(Boolean);
    for (let i = 0; i < deactivateIds.length; i += 200) {
      const { error } = await db
        .from(t.table)
        .update({ is_active: false })
        .in("id", deactivateIds.slice(i, i + 200));
      if (error) throw new Error(`${t.table} 삭제 표시 실패: ${error.message}`);
    }
    for (let i = 0; i < t.touch.length; i += 200) {
      const { error } = await db
        .from(t.table)
        .update({ last_seen_at: ts })
        .in("id", t.touch.slice(i, i + 200));
      if (error) throw new Error(`${t.table} 확인 시각 저장 실패: ${error.message}`);
    }
  }

  if (plan.changes.length > 0) {
    const rows = plan.changes.map((c) => ({ ...c, detected_at: ts }));
    const { error } = await db.from("regulation_changes").insert(rows);
    if (error) throw new Error(`regulation_changes 저장 실패: ${error.message}`);
  }
}
