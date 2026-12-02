// 법령 → 관련 품목(번호, 이름, 왜 관련인지). 서버에서만 쓴다(DB 읽기만).
// 품목 이름·번호·법령-품목 짝은 코드에 적지 않고, 지금 품목 목록(item-list.ts: 기본 28종 + 추가 품목, 품목 설정 반영)과 DB에서 읽어 만든다.
//   - 시행령·시행규칙은 상위 법률 이름으로 본다(law-watch.ts: 법령의 query = 상위 법률 이름).
//   - 세관장확인 지금 기준(regulation_customs_requirements, is_active)에서 그 법령(law_name)이 나오는 HS 10자리 → 그 코드를 지금 조회하는 품목.
//     그 줄의 적용 여부(applicability.ts customsApplies)가 "해당 없음(다른 물질)"이면 뺀다. 이유 예: "세관장확인 2905450000 · 용도에 따라"
//   - 공통 적용 법령(law-watch.ts): appliesNote.list가 hazmat/kreach면 regulation_chem_facts에서 뽑은 품목,
//     list가 없으면(관세법·세관장확인 고시·산업안전보건법) 모든 품목.
//   - 아무 품목도 없으면 빈 목록("관련 품목 없음").

import type { SupabaseClient } from "@supabase/supabase-js";
import { customsApplies } from "./applicability";
import type { LawItems, RelatedItem } from "./change-words";
import { itemsForLookup, loadItemSettings } from "./item-settings";
import { loadItemList } from "./item-list";
import type { RegulationItem } from "./items";
import { LAW_WATCH } from "./law-watch";
import type { AppliesNoteList, LawWatch } from "./law-watch";

export type { LawItems, RelatedItem } from "./change-words";
/** 감시 법령 이름 → 관련 품목 */
export type LawItemsMap = Map<string, LawItems>;

/** 공통 적용 목록에 들어가는 품목과 그 값(위험물 품명, 화평법 등록대상 고유번호 등). */
export type ChemListItem = { no: number; nameKo: string; value: string };

/** 시행령·시행규칙 → 상위 법률 이름. 행정규칙은 자기 이름. */
export function baseLawName(w: LawWatch): string {
  return w.kind === "law" ? w.query : w.name;
}

/**
 * 공통 적용 품목 목록(regulation_chem_facts, is_active):
 *   hazmat(위험물) = source 'C', category '위험물안전관리법 품명', value가 '제N류'로 시작
 *   kreach(화평법 등록 대상) = source 'A', category '등록대상기존화학물질', value가 '해당'으로 시작
 * CAS → items.ts 품목, 번호 순.
 */
export async function loadChemLists(
  db: SupabaseClient,
  items: readonly RegulationItem[], // 지금 품목 목록(item-list.ts)
): Promise<Record<AppliesNoteList, ChemListItem[]>> {
  const pick = async (source: "A" | "C", category: string, ok: (v: string) => boolean) => {
    const { data, error } = await db
      .from("regulation_chem_facts")
      .select("cas, value")
      .eq("is_active", true)
      .eq("source", source)
      .eq("category", category);
    if (error) throw new Error(`화학물질 정보·MSDS·위험물 현재 상태 읽기 실패: ${error.message}`);
    const byCas = new Map((data ?? []).filter((r) => ok(String(r.value))).map((r) => [String(r.cas), String(r.value)]));
    return items.filter((it) => byCas.has(it.cas)).map((it) => ({ no: it.no, nameKo: it.nameKo, value: byCas.get(it.cas)! }));
  };
  const [hazmat, kreach] = await Promise.all([
    pick("C", "위험물안전관리법 품명", (v) => /^제\d+류/.test(v)),
    pick("A", "등록대상기존화학물질", (v) => v.startsWith("해당")),
  ]);
  return { hazmat, kreach };
}

const LIST_REASON: Record<AppliesNoteList, (v: string) => string> = {
  hazmat: (v) => `위험물 · ${v}`,
  kreach: (v) => `화평법 등록대상기존화학물질 · ${v}`,
};

/** 감시 법령 33건 전부의 관련 품목. */
export async function loadLawItems(db: SupabaseClient): Promise<LawItemsMap> {
  const list = await loadItemList(db); // 지금 품목 목록(추가 품목 포함)
  const [settings, customs, lists] = await Promise.all([
    loadItemSettings(db),
    db.from("regulation_customs_requirements").select("hs_code, law_name").eq("is_active", true),
    loadChemLists(db, list),
  ]);
  if (customs.error) throw new Error(`세관장확인 지금 기준 읽기 실패: ${customs.error.message}`);

  // HS 10자리 → 그 코드를 지금 조회하는 품목(품목 설정 반영)
  const itemsByCode = new Map<string, { no: number; nameKo: string }[]>();
  for (const it of itemsForLookup(settings, list)) {
    for (const h of it.hsk10) itemsByCode.set(h.code, [...(itemsByCode.get(h.code) ?? []), { no: it.no, nameKo: it.nameKo }]);
  }
  // 법률 이름 → 품목 번호 → 이유들
  const byLaw = new Map<string, Map<number, { nameKo: string; reasons: Set<string> }>>();
  for (const r of customs.data ?? []) {
    const hs = String(r.hs_code);
    const law = String(r.law_name);
    const applies = customsApplies(hs, law);
    if (applies === "해당 없음(다른 물질)") continue;
    for (const it of itemsByCode.get(hs) ?? []) {
      const m = byLaw.get(law) ?? new Map();
      const e = m.get(it.no) ?? { nameKo: it.nameKo, reasons: new Set<string>() };
      e.reasons.add(`세관장확인 ${hs} · ${applies}`);
      m.set(it.no, e);
      byLaw.set(law, m);
    }
  }

  const out: LawItemsMap = new Map();
  for (const w of LAW_WATCH) {
    const items = new Map<number, RelatedItem>();
    for (const [no, e] of byLaw.get(baseLawName(w)) ?? []) items.set(no, { no, nameKo: e.nameKo, reason: [...e.reasons].join(" / ") });
    let all = false;
    let reason = "";
    if (w.applies === "공통 적용") {
      const list = w.appliesNote?.list;
      if (list) {
        for (const x of lists[list]) {
          const prev = items.get(x.no);
          const why = LIST_REASON[list](x.value);
          items.set(x.no, { no: x.no, nameKo: x.nameKo, reason: prev ? `${prev.reason} / ${why}` : why });
        }
      } else {
        all = true;
        reason = w.appliesNote?.text ?? "모든 품목에 적용";
      }
    }
    out.set(w.name, { all, reason, items: [...items.values()].sort((a, b) => a.no - b.no) });
  }
  return out;
}

/**
 * 감시 목록에 없는 법령: 세관장확인 지금 기준(is_active)에 나오지만 법령 감시 목록(law-watch.ts, 상위 법률 이름)에 없는 법령과
 * 그 법령이 나오는 품목. 추가 품목 때문에 생길 수 있다(기본 28종은 2026-12-01 기준 모두 감시 중).
 * codes를 주면 그 코드의 요건만 본다(품목 추가 미리보기·저장 결과용).
 */
export function unwatchedLawNames(lawNames: Iterable<string>): string[] {
  const watched = new Set(LAW_WATCH.map(baseLawName));
  return [...new Set(lawNames)].filter((n) => n && !watched.has(n)).sort();
}

export async function loadUnwatchedLaws(db: SupabaseClient): Promise<string[]> {
  const { data, error } = await db.from("regulation_customs_requirements").select("law_name").eq("is_active", true);
  if (error) throw new Error(`세관장확인 지금 기준 읽기 실패: ${error.message}`);
  return unwatchedLawNames((data ?? []).map((r) => String(r.law_name)));
}

/** 이 품목이 관련 품목에 들어 있는 감시 법령 이름(모든 품목 법령 포함). */
export function lawNamesForItem(map: LawItemsMap, itemNo: number): string[] {
  return [...map].filter(([, li]) => li.all || li.items.some((i) => i.no === itemNo)).map(([name]) => name);
}
