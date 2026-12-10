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
import { AD_GROUP_NAME, AD_TABLE } from "./antidumping-view";
import { loadStrategicState } from "./strategic-state";
import { loadSupplyState } from "./supply-state";
import { supplyEndText } from "./supply-view";
import { STRATEGIC_OPEN_FAIL_NOTE, STRATEGIC_RULE, strategicHitText } from "./strategic-view";
import type { AdMatch } from "./antidumping-view";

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
  const pick = async (source: "A" | "C" | "E", category: string, ok: (v: string) => boolean) => {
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
  const [hazmat, kreach, imdg, ...haz] = await Promise.all([
    pick("C", "위험물안전관리법 품명", (v) => /^제\d+류/.test(v)),
    pick("A", "등록대상기존화학물질", (v) => v.startsWith("해당")),
    pick("E", "IMDG 등급", (v) => v.trim() !== ""), // 해상 운송 위험물(49단계)
    // 81단계: 유해화학물질(품목 상세 "유해화학물질 지정"과 같은 항목·같은 "해당" 판정, item-glance.ts hazKinds)
    ...HAZ_CHEM_CATEGORIES.map((cat) => pick("A", cat, (v) => /^해당(?!\s*없음)/.test(v))),
  ]);
  // 81단계 roadHazard(물류정책기본법): 위험물 또는 유해화학물질. 값 = "위험물 제N류 … / 유해화학물질 사고대비물질, …"
  const road = new Map<number, { nameKo: string; parts: string[] }>();
  const add = (no: number, nameKo: string, part: string) => road.set(no, { nameKo, parts: [...(road.get(no)?.parts ?? []), part] });
  for (const x of hazmat) add(x.no, x.nameKo, `위험물 ${x.value}`);
  const chemKinds = new Map<number, { nameKo: string; kinds: string[] }>();
  haz.forEach((list, i) => {
    for (const x of list) chemKinds.set(x.no, { nameKo: x.nameKo, kinds: [...(chemKinds.get(x.no)?.kinds ?? []), HAZ_CHEM_CATEGORIES[i]] });
  });
  for (const [no, v] of chemKinds) add(no, v.nameKo, `유해화학물질 ${v.kinds.join(", ")}`);
  const roadHazard = [...road].map(([no, v]) => ({ no, nameKo: v.nameKo, value: v.parts.join(" / ") })).sort((a, b) => a.no - b.no);
  return { hazmat, kreach, imdg, roadHazard };
}

/** 유해화학물질 지정 항목(화학물질 정보 A, item-glance.ts HAZ_CATEGORIES 와 같음) */
const HAZ_CHEM_CATEGORIES = ["유독물질", "사고대비물질", "인체등유해성물질", "제한물질", "금지물질", "허가물질"] as const;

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
/** 품목을 정해 두지 않고 모든 품목에 "용도에 따라"로 보이는 감시 고시(2026-12-08, 60단계: 회사가 품목을 여러 용도로 판다) */
const ALL_ITEMS_BY_USE: readonly string[] = ["식품의 기준 및 규격", "기구 및 용기·포장의 기준 및 규격"];

/**
 * 사료검사기준 [별표 5] 수입신고대상 사료의 품목(2026-12-09, 80단계). 제2026-98호(2026-10-26) 별표 pdf 를 feed-inspection.ts 로 읽어
 * 우리 품목 HS 6자리와 맞은 줄. 품목 상세 "수입할 때 필요한 것" 아래 한 줄(feedImportNote)과 관련 품목에 쓴다.
 * 고시가 개정되면 변경 내역에 별표 5 비교 줄이 자동으로 나온다. 이 표는 그때 사람이 고친다.
 */
const FEED_IMPORT_ITEMS: readonly { no: number; reason: string }[] = [
  { no: 10, reason: "사료로 수입하면 사료 수입신고 대상(사료검사기준 별표 5: 2827.31-0000 마그네슘 염화물)" },
  { no: 11, reason: "사료로 수입하면 사료 수입신고 대상(사료검사기준 별표 5: 2832.10-9000 기타 아황산염과 티오황산염)" },
];

/** 품목 상세에 보일 사료 수입신고 한 줄(없으면 null) */
export function feedImportNote(itemNo: number): string | null {
  return FEED_IMPORT_ITEMS.find((x) => x.no === itemNo)?.reason ?? null;
}

const RULE_ITEMS: Readonly<Record<string, { items: { no: number; reason: string }[]; note?: string }>> = {
  // 할당관세(2026-12-07, 50단계): 별표(시행 2026-07-01 판)를 tariff-quota.ts 로 읽어 세율이 있는 항목 중 우리 품목 HS 와 맞은 것.
  // 규정이 개정되면 메일 "확인할 것"과 변경 내역 상세에 새 판의 대상 품목이 자동으로 나온다. 이 표는 그때 사람이 고친다.
  "관세법 제71조에 따른 할당관세의 적용에 관한 규정": {
    items: [
      { no: 2, reason: "별표 3102.10 요소(비료나 비료제조용·기타): 세율 0%, 한계수량 수입 전량" },
      { no: 24, reason: "별표 3105.30 오르토인산수소이암모늄(인산이암모늄), 비료 제조용: 세율 0%, 한계수량 수입 전량" },
    ],
    note: "시행 2026-07-01 판 별표 기준(2026-12-07 확인). 규정이 개정되면 변경 내역 상세에 새 판의 대상 품목이 나옵니다.",
  },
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
    // 근거: 고시 첨부 PDF 고시 전문(식약처 고시 제2026-50호, 2026-12-04 사람이 한 번 확인). 본문 조회(API)에는 조문·별표 글자가 없고 첨부만 있다.
    // 품목 이름 옆에 영어 이름과 INS/CAS 번호가 함께 나온 사용기준·성분규격 표제만 넣었다. 시험법 시약으로만 나온 요소·염화나트륨·
    // 과망간산칼륨·질산칼슘·포도당과 나오지 않은 과탄산소다·과망간산소다·티오황산나트륨·개미산나트륨은 넣지 않았다.
    // 매일 확인은 이 PDF(17.8MB)를 받지 않는다. 판이 바뀌면(변경 내역 "개정") 사람이 새 판의 첨부 PDF 로 이 목록을 다시 확인한다.
    items: [
      { no: 1, reason: "고시 첨부 PDF: 염화칼슘(Calcium Chloride) 509/10043-52-4" },
      { no: 4, reason: "고시 첨부 PDF: 인산(Phosphoric Acid) 338/7664-38-2" },
      { no: 5, reason: "고시 첨부 PDF: 수산화나트륨(Sodium Hydroxide) 524/1310-73-2" },
      { no: 6, reason: "고시 첨부 PDF: 염화암모늄(Ammonium Chloride) 510/12125-02-9" },
      { no: 7, reason: "고시 첨부 PDF: 황산암모늄(Ammonium Sulfate) 517/7783-20-2" },
      { no: 8, reason: "고시 첨부 PDF: 탄산나트륨(Sodium Carbonate) 500(i)/497-19-8" },
      { no: 9, reason: "고시 첨부 PDF: 초산칼륨(Potassium acetate) 261(i)/127-08-2" },
      { no: 10, reason: "고시 첨부 PDF: 염화마그네슘(Magnesium Chloride) 511/7786-30-3" },
      { no: 11, reason: "고시 첨부 PDF: 산성아황산나트륨(Sodium Bisulfite) 222/7631-90-5" },
      { no: 13, reason: "고시 첨부 PDF: 트리폴리인산나트륨(Pentasodium Triphosphate) 451(i)/7758-29-4 — 2028-01-01부터 시행되는 부분에 새로 올라감" },
      { no: 14, reason: "고시 첨부 PDF: 글루콘산나트륨(Sodium Gluconate) 576/527-07-1" },
      { no: 18, reason: "고시 첨부 PDF: 질산칼륨(Potassium Nitrate) 252/7757-79-1" },
      { no: 19, reason: "고시 첨부 PDF: 글리세린(Glycerin) 422/56-81-5" },
      { no: 21, reason: "고시 첨부 PDF: 탄산수소나트륨(Sodium Bicarbonate) 500(ii)/144-55-8" },
      { no: 23, reason: "고시 첨부 PDF: 제일인산암모늄(Ammonium Phosphate, Monobasic) 342(i)/7722-76-1" },
      { no: 24, reason: "고시 첨부 PDF: 제이인산암모늄(Ammonium Phosphate, Dibasic) 342(ii)/7783-28-0" },
      { no: 25, reason: "고시 첨부 PDF: 제일인산칼륨(Potassium Phosphate, Monobasic) 340(i)/7778-77-0" },
      { no: 26, reason: "고시 첨부 PDF: 카복시메틸셀룰로스나트륨(Sodium Carboxymethyl Cellulose) 466/9004-32-4" },
      { no: 28, reason: "고시 첨부 PDF: 히드록시프로필메틸셀룰로스(Hydroxypropylmethyl Cellulose) 464/9004-65-3" },
    ],
    note: "고시 첨부 PDF 확인(2026-12-04, 제2026-50호). 고시가 개정되면 다시 확인합니다.",
  },
  // 84단계: 요소수·요소 매점매석 고시(ID 96549) — 제2조 적용대상 물품 "촉매제(요소수) 및 그 원료인 요소". 적용시한은 supply-watch.ts 가 붙인다
  "촉매제(요소수) 및 그 원료인 요소 매점매석행위 금지 등에 관한 고시": {
    // 근거 글에 "…: 이름(" 모양을 쓰지 않는다(ruleItemNames 가 그 이름을 품목의 다른 이름으로 뽑음 — "촉매제"가 요소의 이름이 되면 안 됨)
    items: [{ no: 2, reason: "고시 제2조 적용대상 물품 — 자동차 요소수와 그 원료인 요소(요소를 수입·판매하는 자도 적용)" }],
  },
  // 80단계: 별표 5 수입신고대상 사료의 품목(아래 FEED_IMPORT_ITEMS)
  사료검사기준: {
    items: [...FEED_IMPORT_ITEMS],
    note: "제2026-98호(2026-10-26) 별표 5 기준. 고시가 개정되면 변경 내역에 별표 5 비교 결과가 나옵니다.",
  },
};

/** 법률 이름 → 관련 품목 표를 같이 쓰는 감시 고시 이름(2026-12-09, 74단계: 표를 두 번 적지 않는다). 시행령·시행규칙도 같다 */
const RULE_ITEMS_SAME_AS: Readonly<Record<string, string>> = { 비료관리법: "비료 공정규격 설정" };

/**
 * 품목 한글 이름에 더하는 다른 이름(2026-12-08, 70단계 담당자 결정). KOTRA·관보·덤핑방지관세·국내 개정 이유·예고 맞추기에 함께 쓴다.
 * - 2. 요소 "요소수"(HS 표준품명 한글). - 5. 가성소다 "수산화나트륨액"(식품첨가물공전 이름, 그 공전 밖 출처에도).
 * 제설용소금의 소금 종류 이름, 초산칼륨처럼 HS 가 같은 다른 물질 이름은 넣지 않는다.
 */
const KO_EXTRA_NAMES: Readonly<Record<number, readonly string[]>> = { 2: ["요소수"], 5: ["수산화나트륨액"] };

/** 사람이 고시 본문에서 확인한 품목 표(RULE_ITEMS)의 품목 번호(읽기만, 표는 그대로). 90단계 일본 농수성 비료 고시의 관련 품목이 "비료 공정규격 설정" 표를 같이 쓴다 */
export function ruleTableItemNos(lawName: string): number[] {
  return (RULE_ITEMS[lawName]?.items ?? []).map((i) => i.no);
}

/**
 * 감시 고시 본문에서 사람이 확인한 품목 한글 이름(RULE_ITEMS 이유 "고시 첨부 PDF: 수산화나트륨(Sodium Hydroxide) …"의 한글 이름).
 * 덤핑방지관세 규칙·예고를 품목 이름으로 맞출 때 쓴다(antidumping.ts, 2026-12-04 28단계). 품목 번호 → 이름들.
 */
export function ruleItemNames(): Map<number, string[]> {
  const out = new Map<number, string[]>(Object.entries(KO_EXTRA_NAMES).map(([no, names]) => [Number(no), [...names]]));
  for (const v of Object.values(RULE_ITEMS)) {
    for (const it of v.items) {
      const name = it.reason.match(/:\s*([가-힣]+)\(/)?.[1];
      if (name) out.set(it.no, [...new Set([...(out.get(it.no) ?? []), name])]);
    }
  }
  return out;
}

const LIST_REASON: Record<AppliesNoteList, (v: string) => string> = {
  hazmat: (v) => `위험물 · ${v}`,
  kreach: (v) => `화평법 등록대상기존화학물질 · ${v}`,
  imdg: (v) => `해상 운송 위험물 · IMDG ${v}등급`,
  roadHazard: (v) => `도로 운송 위험물질 · ${v}`,
};

/**
 * 그 품목으로 관련 법령 탭을 걸렀을 때 나오는 묶음 수(2026-12-04, 품목 상세 "관련 법령 N개 보기").
 * 관련 법령 탭과 같은 규칙: 묶음 = 법률 + 시행령·시행규칙(고시는 혼자), 묶음의 관련 품목 = 법률(고시)의 관련 품목(law-groups.ts groupLaws),
 * 걸러지는 묶음 = 관련 품목에 그 품목이 있거나 "모든 품목"인 묶음(laws-tab.tsx byItem).
 */
export function lawGroupCountForItem(lawItems: LawItemsMap, itemNo: number): number {
  const groups = new Map<string, LawWatch[]>();
  for (const w of LAW_WATCH) {
    const key = `${w.kind}|${w.kind === "law" ? w.name.replace(/ 시행(령|규칙)$/, "") : w.name}`;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  let n = 0;
  for (const list of groups.values()) {
    const head = list.find((w) => w.kind !== "law" || !/ 시행(령|규칙)$/.test(w.name)) ?? list[0];
    const related = lawItems.get(head.name) ?? list.map((w) => lawItems.get(w.name)).find(Boolean);
    if (related && (related.all || related.items.some((i) => i.no === itemNo))) n += 1;
  }
  // 덤핑방지관세 묶음(2026-12-04): 지금 걸린 품목이면 하나 더
  if (lawItems.get(AD_GROUP_NAME)?.items.some((i) => i.no === itemNo)) n += 1;
  return n;
}

/** 감시 법령·고시 전부(36건)의 관련 품목. */
export async function loadLawItems(db: SupabaseClient): Promise<LawItemsMap> {
  const list = await loadItemList(db); // 지금 품목 목록(추가 품목 포함)
  const [settings, customs, lists, strategic, supply] = await Promise.all([
    loadItemSettings(db),
    db.from("regulation_customs_requirements").select("hs_code, law_name").eq("is_active", true),
    loadChemLists(db, list),
    loadStrategicState(db), // 82단계: 전략물자 별표 마지막 결과(없거나 못 읽은 판이면 수동 표 그대로)
    loadSupplyState(db), // 84단계: 매점매석 고시 적용시한(없으면 2026-12-09 확인 값)
  ]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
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
    // 목록이 붙은 해당 여부 설명(공통 적용 + 81단계 "용도에 따라"인 물류정책기본법): 그 목록의 품목. 목록 없는 공통 적용은 모든 품목
    const noteList = w.appliesNote?.list;
    if (noteList) {
      for (const x of lists[noteList]) {
        const prev = items.get(x.no);
        const why = LIST_REASON[noteList](x.value);
        items.set(x.no, { no: x.no, nameKo: x.nameKo, reason: prev ? `${prev.reason} / ${why}` : why });
      }
    } else if (w.applies === "공통 적용" && !w.appliesNote?.none) {
      all = true;
      reason = w.appliesNote?.text ?? "모든 품목에 적용";
    }
    // 식품 기준 고시 2개(60단계): 품목을 정해 두지 않고 모든 품목(용도에 따라). 식품첨가물 고시처럼 품목 표를 두지 않는다
    if (ALL_ITEMS_BY_USE.includes(w.name)) {
      all = true;
      reason = w.appliesNote?.text ?? "모든 품목에 대해 용도에 따라 확인";
    }
    // 감시 고시: 사람이 본문에서 확인한 표(RULE_ITEMS). 지금 품목 목록에 있는 품목만(빼기한 품목은 안 보임)
    // 74단계: 근거법(비료관리법과 시행령·시행규칙)은 그 고시의 표를 같이 쓴다(RULE_ITEMS_SAME_AS)
    // 82단계: 전략물자수출입고시는 별표를 다 읽은 마지막 결과가 있으면 그것(통제번호·해당/조건부), 없거나 못 읽은 판이면 11/26 수동 표 + 원문 확인
    const strategicRule =
      w.name === STRATEGIC_RULE && strategic
        ? strategic.unreadable.length === 0
          ? { items: strategic.hits.map((h) => ({ no: h.no, reason: strategicHitText(h) })), note: `제${strategic.versionNo}호 별표 기준(자동 확인)` }
          : { items: RULE_ITEMS[w.name]?.items ?? [], note: `${STRATEGIC_OPEN_FAIL_NOTE} (제${strategic.versionNo}호)` }
        : null;
    const rule = strategicRule ?? RULE_ITEMS[w.name] ?? RULE_ITEMS[RULE_ITEMS_SAME_AS[baseLawName(w)] ?? ""];
    for (const r of rule?.items ?? []) {
      const it = list.find((x) => x.no === r.no);
      if (it) items.set(r.no, { no: r.no, nameKo: it.nameKo, reason: r.reason });
    }
    // 84단계: 적용시한이 있는 매점매석 고시는 "적용 끝남(YYYY-MM-DD)" / "YYYY-MM-DD까지" 를 관련 품목 아래 한 줄로
    const endNote = w.lawKey ? supplyEndText(supply, w.lawKey, today) : null;
    const note = [rule?.note, endNote].filter(Boolean).join(" · ");
    out.set(w.name, { all, reason, items: [...items.values()].sort((a, b) => a.no - b.no), ...(note ? { note } : {}) });
  }
  await addAntidumpingItems(db, list, out);
  return out;
}

/**
 * 덤핑방지관세(2026-12-04, 28단계): 규칙 이름마다 걸린 품목(변경 내역 법령 줄의 관련 품목·메일)과
 * 묶음 이름 "덤핑방지관세 부과 규칙"에 지금 걸린 품목 전부(관련 법령 탭 품목 거르기·품목 상세). 부과 기간이 끝난 고시는 묶음에서 뺀다.
 * 표가 아직 없으면 아무것도 더하지 않는다.
 */
async function addAntidumpingItems(db: SupabaseClient, list: { no: number; nameKo: string }[], out: LawItemsMap): Promise<void> {
  const { data, error } = await db.from(AD_TABLE).select("kind, name, period_end, matched_items, is_active");
  if (error) return; // 표 없음 등: 덤핑방지관세 관련 품목 없이
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const group = new Map<number, RelatedItem>();
  for (const r of data ?? []) {
    const items: RelatedItem[] = [];
    for (const m of (r.matched_items ?? []) as AdMatch[]) {
      const it = list.find((x) => x.no === m.no);
      if (!it) continue;
      const why = [m.hs.length ? `HS ${m.hs.map((h) => `${h.slice(0, 4)}.${h.slice(4, 6)}`).join(", ")}` : "", m.names.length ? `이름 ${m.names.join(", ")}` : ""].filter(Boolean).join(" · ");
      items.push({ no: m.no, nameKo: it.nameKo, reason: `덤핑방지관세 ${m.level} · ${why}` });
    }
    if (items.length === 0) continue;
    out.set(String(r.name), { all: false, reason: "", items });
    const ended = r.kind === "고시" && r.period_end != null && String(r.period_end).slice(0, 10) < today;
    if (r.is_active && !ended) for (const i of items) group.set(i.no, i);
  }
  out.set(AD_GROUP_NAME, { all: false, reason: "", items: [...group.values()].sort((a, b) => a.no - b.no) });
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
