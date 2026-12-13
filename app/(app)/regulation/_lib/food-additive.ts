// F. 식품첨가물공전(식품의약품안전처 식품안전나라 I0950) — 2026-12-08, 60단계.
// 회사가 품목을 여러 용도로 팔아 "모든 용도의 규제를 넓게" 보여 주기로 했다(품목별 용도 표 없음). 식품첨가물로 쓸 때의 기준규격을 보여 준다.
//
// 맞추기: 우리 품목 한국어 이름 + 식품첨가물 고시에서 사람이 확인한 공전 이름(law-items.ts ruleItemNames)과 공전 이름(PC_KOR_NM)이
//   정확히 같을 때만(띄어쓰기·셀룰로오스/셀룰로스 같은 표기만 맞춤). 이름이 비슷한 다른 물질(폴리인산나트륨 ≠ 트리폴리인산나트륨,
//   세스퀴탄산나트륨 ≠ 탄산나트륨 등)은 걸지 않는다. 2026-12-08 기준 18종.
// 저장(우리 품목만, 58단계 원칙: 다른 첨가물은 저장하지 않음 — 품목을 더하면 다음 받기에서 다시 맞춘다):
//   regulation_chem_facts source "F", cas = 품목 CAS, category "식품첨가물 기준 > 시험 항목[ > 세부 항목]",
//   value = 기준값(유효 기간이 정해진 줄은 "(YYYY-MM-DD부터)"·"(YYYY-MM-DD까지)"), notice_info = 공전 이름.
//   공전에 같은 이름이 품목코드 두 개로 똑같이 오므로 같은 줄은 하나만. 같은 시험 항목에 기준이 여럿이면 " / " 로 잇는다.
// 받기: 일주일에 한 번 전체(1,000건씩 7번, 약 31초). LAST_UPDT_DTM 증분은 식품안전나라가 7일 안만 받아 주고, 하루 실패가 7일 넘게
//   이어지면 바뀐 줄을 놓친다. 받지 않는 날은 "F 출처를 오늘 보지 않음"으로 지난 기준을 그대로 둔다(지우지 않음, 변경 내역 없음).
// 처음 받는 날은 기준만 저장(변경 내역·메일 없음, regulation-check.ts planTable baselineOnlySources).
// 품목을 더한 뒤 처음 받는 날도 그 품목의 줄은 기준만(2026-12-12, newFoodItemCas).

import type { SupabaseClient } from "@supabase/supabase-js";
import type { FoodAdditiveAdapter, FoodSpecRow } from "../_adapters/food-additive";
import type { Fact } from "./regulation-check";
import type { CasLookup } from "./regulation-check";
import { ruleItemNames } from "./law-items";

export const FOOD_SOURCE = "F" as const;
/** 실행 기록(collection_runs) 출처: 받은 날만 남긴다(성공·실패) */
export const FOOD_RUN_SOURCE = "regulation-food-additive";
/** 실패 알림·화면 출처 이름 */
export const FOOD_LABEL = "식품첨가물공전(식품안전나라)";
export const FOOD_SOURCE_NAME = "식품의약품안전처 식품안전나라(식품첨가물공전)";
export const FOOD_CATEGORY_PREFIX = "식품첨가물 기준";
/** 전체를 다시 받는 간격(일) */
export const FOOD_FULL_EVERY_DAYS = 7;

const norm = (s: string) =>
  String(s).replace(/\s+/g, "").replace(/셀룰로오스/g, "셀룰로스").replace(/카르복시/g, "카복시").replace(/하이드록시/g, "히드록시");

/**
 * 품목마다 더 거는 공전 이름(담당자 결정). 2026-12-08: 5. 가성소다에 "수산화나트륨액" — 액상 가성소다도 같은 품목으로 판다.
 * 이름이 비슷한 다른 물질(다른 인산염, 과황산암모늄, 세스퀴탄산나트륨, 아황산나트륨, 가교카복시메틸셀룰로스나트륨, 폴리인산나트륨 등)은 걸지 않는다.
 */
const EXTRA_FOOD_NAMES: Readonly<Record<number, readonly string[]>> = { 5: ["수산화나트륨액"] };

/**
 * 품목 → 찾을 공전 이름들(정확히 같은 이름만). 첫 이름의 줄은 이름 없이 저장되므로(foodFactRows) 차례가 바뀌면 같은 기준이 추가·삭제·값 변경으로 잡힌다.
 * 더 거는 이름(EXTRA_FOOD_NAMES)은 다른 이름표(law-items.ts KO_EXTRA_NAMES)에 먼저 들어 있어도 늘 맨 뒤에 둔다(2026-12-12: 가성소다는 "수산화나트륨"이 먼저).
 */
export function foodNamesOf(items: readonly { no: number; nameKo: string; custom?: boolean }[]): Map<number, string[]> {
  const rule = ruleItemNames();
  return new Map(
    items.map((it) => {
      const extra = (it.custom ? [] : (EXTRA_FOOD_NAMES[it.no] ?? [])).map(norm);
      const main = [it.nameKo, ...(rule.get(it.no) ?? [])].map(norm).filter((n) => !extra.includes(n));
      return [it.no, [...new Set([...main, ...extra])]];
    }),
  );
}

export type FoodMatch = { no: number; nameKo: string; cas: string; foodNames: string[]; rows: FoodSpecRow[] };

/** 받은 줄에서 우리 품목에 정확히 맞는 줄만 */
export function matchFoodRows(rows: readonly FoodSpecRow[], items: readonly { no: number; nameKo: string; cas: string }[]): FoodMatch[] {
  const byName = new Map<string, FoodSpecRow[]>();
  for (const r of rows) byName.set(norm(r.productName), [...(byName.get(norm(r.productName)) ?? []), r]);
  const names = foodNamesOf(items);
  const out: FoodMatch[] = [];
  for (const it of items) {
    const hit = (names.get(it.no) ?? []).filter((n) => byName.has(n));
    if (!hit.length || !it.cas) continue;
    out.push({ no: it.no, nameKo: it.nameKo, cas: it.cas, foodNames: hit, rows: hit.flatMap((n) => byName.get(n) ?? []) });
  }
  return out;
}

const ymd = (v: string) => (/^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : "");

/**
 * 기준값 글자: 최대·최소 칸이 있으면 짧게("2.0 ppm 이하", "99.0 % 이상", "5.5 이상 ~ 7.5 이하"), 없으면(성상·확인시험 등) SPEC_VAL_SUMUP 원문.
 * 유효 기간이 정해진 줄만 기간을 붙인다. (최종수정일 LAST_UPDT_DTM 은 2026-12-08 전체 목록에서 모두 빈 값이라 쓰지 않는다)
 */
export function foodSpecText(r: FoodSpecRow, today: string): string {
  const u = r.unit ? ` ${r.unit}` : "";
  let v =
    r.min && r.max ? `${r.min} 이상 ~ ${r.max}${u} 이하` : r.max ? `${r.max}${u} 이하` : r.min ? `${r.min}${u} 이상` : r.spec.replace(/\s+/g, " ").trim();
  const from = ymd(r.validFrom);
  const to = r.validTo && r.validTo !== "99991231" ? ymd(r.validTo) : "";
  if (from && from > today) v = `${v} (${from}부터)`;
  if (to) v = `${v} (${to}까지)`;
  return v || "-";
}

export type FoodFactRow = { cas: string; source: "F"; category: string; value: string; notice_info: string };

/**
 * 맞은 줄 → 화학물질 표 줄(같은 줄은 하나, 같은 항목 여러 기준은 " / ").
 * 한 품목에 공전 이름이 둘 이상 걸리면(예: 가성소다 = 수산화나트륨 + 수산화나트륨액) 첫 이름 밖의 줄은 시험 항목 앞에 공전 이름을 붙여
 * 따로 둔다("식품첨가물 기준 > 수산화나트륨액 > 함량"). 합치면 어느 공전의 기준인지 알 수 없다.
 */
export function foodFactRows(matches: readonly FoodMatch[], today: string): FoodFactRow[] {
  const out = new Map<string, FoodFactRow & { values: Set<string> }>();
  for (const m of matches) {
    for (const r of m.rows) {
      const name = norm(r.productName);
      const extra = name !== m.foodNames[0] ? r.productName.trim() : "";
      const category = [FOOD_CATEGORY_PREFIX, extra, r.testItem || "기준", r.subItem].filter(Boolean).join(" > ");
      const k = `${m.cas}|${category}`;
      const cur = out.get(k) ?? { cas: m.cas, source: FOOD_SOURCE, category, value: "", notice_info: r.productName.trim(), values: new Set<string>() };
      cur.values.add(foodSpecText(r, today));
      out.set(k, cur);
    }
  }
  return [...out.values()].map(({ values, ...r }) => ({ ...r, value: [...values].sort().join(" / ") }));
}

/** 표 줄 → 비교 단위(해당 여부 "용도에 따라": 식품첨가물로 쓸 때의 기준) */
export function foodFacts(rows: readonly FoodFactRow[], casLookup: CasLookup): Fact[] {
  return rows.map((r) => {
    const item = casLookup.get(r.cas);
    return {
      source: FOOD_SOURCE,
      key: [r.cas, r.source, r.category].join("|"),
      keyValue: r.cas,
      itemNo: item?.no ?? null,
      nameKo: item?.nameKo ?? null,
      label: r.category,
      compare: { value: r.value, notice_info: r.notice_info },
      row: { ...r },
      applies: "용도에 따라",
    };
  });
}

/** 오늘 전체를 받을지: 지난 성공한 받기가 없거나 FOOD_FULL_EVERY_DAYS 일 지났으면. DB 를 못 읽으면 받는다 */
export async function foodDueToday(db: SupabaseClient | null, now: Date): Promise<{ due: boolean; lastSuccess: string | null }> {
  if (!db) return { due: true, lastSuccess: null };
  const { data, error } = await db
    .from("collection_runs")
    .select("started_at")
    .eq("source", FOOD_RUN_SOURCE)
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) return { due: true, lastSuccess: null };
  const last = data?.[0]?.started_at ? String(data[0].started_at) : null;
  const due = !last || now.getTime() - Date.parse(last) >= (FOOD_FULL_EVERY_DAYS - 0.5) * 86_400_000;
  return { due, lastSuccess: last };
}

/**
 * 지난 성공한 받기 뒤에 더한(되살린) 품목의 CAS. 이 품목들은 식품첨가물 기준을 이번에 처음 보는 것이라, 나온 줄을 "추가"로 알리지 않고 기준으로만 저장한다.
 * 지난 받기를 모르면(없음·읽기 실패) 추가 품목 전부.
 */
export function newFoodItemCas(items: readonly { cas: string; custom: boolean; addedAt?: string }[], lastSuccess: string | null): Set<string> {
  return new Set(items.filter((it) => it.custom && (!lastSuccess || !it.addedAt || Date.parse(it.addedAt) > Date.parse(lastSuccess))).map((it) => it.cas));
}

/** lastSuccess: 이번 전의 마지막 성공한 받기(newFoodItemCas) */
export type FoodStep = { ran: boolean; facts: Fact[]; rows: number; matched: number; calls: number; error: string | null; note: string; lastSuccess: string | null };

/** 매일 확인 안 F 단계: 받을 날이면 전체를 받아 우리 품목 줄을 만든다(DB 쓰기 없음). 받지 않는 날은 ran=false */
export async function runFoodStep(opts: {
  adapter: FoodAdditiveAdapter;
  db: SupabaseClient | null;
  items: readonly { no: number; nameKo: string; cas: string }[];
  casLookup: CasLookup;
  now: Date;
  today: string;
  force?: boolean;
}): Promise<FoodStep> {
  // 키(REGULATION_FOODSAFETY_KEY)가 없어 샘플 구현이면 받지 않고 건너뛴다(2026-12-08): "(샘플)" 줄이 품목 기준으로 저장되거나
  // 지난 실제 기준이 지워지지 않게. 받지 않는 날과 같이 F 는 "오늘 보지 않음"(run-check.ts failedSources)이고, 실행 기록·실패 알림도 만들지 않는다(키 없음은 실패가 아님)
  if (opts.adapter.source === "sample") {
    return { ran: false, facts: [], rows: 0, matched: 0, calls: 0, error: null, lastSuccess: null, note: "키(REGULATION_FOODSAFETY_KEY)가 없어 받지 않고 건너뜀" };
  }
  const due = await foodDueToday(opts.db, opts.now);
  const { lastSuccess } = due;
  if (!due.due && !opts.force) {
    return { ran: false, facts: [], rows: 0, matched: 0, calls: 0, error: null, lastSuccess, note: `오늘은 받지 않음(지난 받기 ${lastSuccess?.slice(0, 10) ?? "-"}, ${FOOD_FULL_EVERY_DAYS}일마다)` };
  }
  try {
    const f = await opts.adapter.fetchAll();
    const matches = matchFoodRows(f.rows, opts.items);
    const rows = foodFactRows(matches, opts.today);
    return {
      ran: true,
      facts: foodFacts(rows, opts.casLookup),
      rows: f.rows.length,
      matched: matches.length,
      calls: f.calls,
      error: null,
      lastSuccess,
      note: `공전 ${f.rows.length}줄 · 우리 품목 ${matches.length}종 · 기준 ${rows.length}줄 · 요청 ${f.calls}번`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ran: true, facts: [], rows: 0, matched: 0, calls: 0, error: msg.slice(0, 500), lastSuccess, note: `받기 실패: ${msg.slice(0, 200)}` };
  }
}
