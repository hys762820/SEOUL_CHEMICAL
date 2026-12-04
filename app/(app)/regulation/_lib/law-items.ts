// 법령 → 관련 품목(번호, 이름, 왜 관련인지). 서버에서만 쓴다(DB 읽기만).
// 품목 이름·번호·법령-품목 짝은 코드에 적지 않고, 지금 품목 목록(item-list.ts: 기본 28종 + 추가 품목, 품목 설정 반영)과 DB에서 읽어 만든다.
//   - 시행령·시행규칙은 상위 법률 이름으로 본다(law-watch.ts: 법령의 query = 상위 법률 이름).
//   - 세관장확인 지금 기준(regulation_customs_requirements, is_active)에서 그 법령(law_name)이 나오는 HS 10자리 → 그 코드를 지금 조회하는 품목.
//     그 줄의 적용 여부(applicability.ts customsApplies)가 "해당 없음(다른 물질)"이면 뺀다. 이유 예: "세관장확인 2905450000 · 용도에 따라"
//   - 공통 적용 법령(law-watch.ts): appliesNote.list가 hazmat/kreach면 regulation_chem_facts에서 뽑은 품목,
//     list가 없으면(관세법·세관장확인 고시·산업안전보건법) 모든 품목.
//   - 감시 고시(전략물자·비료·식품첨가물, 2026-12-04 26단계)는 세관장확인 결과에 나오지 않아 RULE_ITEMS(사람이 고시 본문에서 확인한 표)를 쓴다.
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

/**
 * 감시 고시의 관련 품목(2026-12-04, 26단계 담당자 결정 "A: 확인한 표"). 국가법령정보 행정규칙 본문 조회(API)로 받은 조문·별표 글자에서
 * 우리 품목 한글 이름·CAS 를 찾고 문맥을 사람이 확인한 것만 적는다. 근거 = 그 말이 나온 별표 제목.
 * - 비료는 "비료의 구분 및 종류"·"보통비료의 공정규격설정"(비료 종류·공정규격)으로 나온 품목만. 다른 비료의 "원료"로만 나온 품목
 *   (염화칼슘·염화마그네슘: 광물융합체 원료, 수산화나트륨: 몰리브덴산나트륨 원료)은 붙이지 않는다.
 *   MAP(인산일암모늄·제일인산암모늄·인산암모늄)·DAP(인산이암모늄·제이인산암모늄)·MKP(인산이수소칼륨·제일인산칼륨·인산일칼륨)·
 *   질산칼륨(질산칼리·초석)과 네 품목 CAS 는 본문에 없었다("칠레초석"은 질산나트륨이라 질산칼륨이 아님).
 * - note: 확인하지 못한 부분 안내(화면 관련 품목 아래 한 줄).
 * 고시가 개정되면 사람이 본문을 다시 확인해 고친다(자동 찾기는 regulation.md "남은 일").
 */
const RULE_ITEMS: Readonly<Record<string, { items: { no: number; reason: string }[]; note?: string }>> = {
  전략물자수출입고시: {
    items: [{ no: 18, reason: "고시 별표 '군용물자목록': Potassium nitrate (CAS 7757-79-1)" }],
  },
  "비료 공정규격 설정": {
    items: [
      { no: 2, reason: "고시 별표 '비료의 구분 및 종류'(질소질 비료)·'보통비료의 공정규격설정': 요소" },
      { no: 6, reason: "고시 별표 '비료의 구분 및 종류'(질소질 비료): 염화암모늄" },
      { no: 7, reason: "고시 별표 '비료의 구분 및 종류'(질소질 비료): 황산암모늄(유안)" },
      { no: 8, reason: "고시 별표 '보통비료의 공정규격설정': 소다회" },
      { no: 20, reason: "고시 별표 '비료의 구분 및 종류'·'보통비료의 공정규격설정': 질산석회(질산칼슘)" },
    ],
    note: "인산: 확인 필요(고시 본문의 '인산'은 대부분 비료 성분 이름이라 품목인지 구별되지 않음)",
  },
  "식품첨가물의 기준 및 규격": {
    items: [],
    note: "확인 필요: 고시 본문이 첨부 파일(hwp·pdf)뿐이라 품목을 자동으로 찾지 못했습니다.",
  },
};

const LIST_REASON: Record<AppliesNoteList, (v: string) => string> = {
  hazmat: (v) => `위험물 · ${v}`,
  kreach: (v) => `화평법 등록대상기존화학물질 · ${v}`,
};

/** 감시 법령·고시 전부(36건)의 관련 품목. */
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
    // 감시 고시: 사람이 본문에서 확인한 표(RULE_ITEMS). 지금 품목 목록에 있는 품목만(빼기한 품목은 안 보임)
    const rule = RULE_ITEMS[w.name];
    for (const r of rule?.items ?? []) {
      const it = list.find((x) => x.no === r.no);
      if (it) items.set(r.no, { no: r.no, nameKo: it.nameKo, reason: r.reason });
    }
    out.set(w.name, { all, reason, items: [...items.values()].sort((a, b) => a.no - b.no), ...(rule?.note ? { note: rule.note } : {}) });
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
