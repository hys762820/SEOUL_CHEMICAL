// 감시할 법령·행정규칙 목록 (설정 파일). 매일 국가법령정보 OPEN API로 현행 판을 조회해 개정을 확인한다.
// 이름은 국가법령정보센터의 정식 이름 그대로 적는다(2026-11-30 실제 API로 모두 찾음).
// 법률은 같은 이름의 시행령·시행규칙도 함께 감시한다(있는 것만). 시행령·시행규칙의 해당 여부는 상위 법률과 같다.
//
// 해당 여부(applies):
//   공통 적용(COMMON) → 공통 적용 (품목과 상관없이 수입·화학물질 전반에 적용, 세관장확인 결과에는 안 나오는 법)
//   그 밖에는 applicability.ts에서 "항상" 목록에 나오는 법령 → 항상, "용도에 따라" 법령 → 용도에 따라, 나머지 → 확인 필요.
// appliesNote: 해당 여부 설명 한 줄. list가 있으면 화면을 그릴 때 DB(regulation_chem_facts)에서 품목 목록을 뽑아 뒤에 붙인다
//   (screen-data.ts loadCommonAppliesItems). 품목 이름은 이 파일에 적지 않는다.

import type { LawKind } from "../_adapters/law-go-kr";
import { ALWAYS, USE_DEPENDENT_LAWS, USE_DEPENDENT_RULES } from "./applicability";
import type { Applies } from "./applicability";

/**
 * 공통 적용 설명에 붙일 품목 목록: hazmat = 위험물로 분류된 품목(C), kreach = 화평법 등록 대상 화학물질(A),
 * imdg = 해상 운송 위험물(E, IMDG 등급이 있는 품목, 2026-12-07 49단계).
 */
export type AppliesNoteList = "hazmat" | "kreach" | "imdg";
export type AppliesNote = { text: string; list?: AppliesNoteList };

export type LawWatch = {
  kind: LawKind;
  name: string; // 정식 이름
  query: string; // 조회할 때 쓰는 검색어(법률 이름. 한 번 검색에 시행령·시행규칙도 함께 온다)
  applies: Applies;
  appliesNote: AppliesNote | null; // 해당 여부 설명 한 줄(공통 적용 법령만)
  why: string; // 감시하는 까닭
};

/** 공통 적용 법령(법률 이름·고시 이름). 법률은 시행령·시행규칙도 같다. */
const COMMON: Record<string, AppliesNote> = {
  관세법: { text: "모든 수입에 적용" },
  "관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시": { text: "모든 수입에 적용" },
  // 2026-12-05(40단계): 별표가 HS 10자리 번호와 품명 자체라 모든 품목에 걸린다
  "관세ㆍ통계통합품목분류표": { text: "모든 품목의 HS 번호·품명에 적용" },
  위험물안전관리법: { text: "위험물로 분류된 품목에 적용", list: "hazmat" },
  산업안전보건법: { text: "화학물질 취급 전반(MSDS 근거 법)에 적용" },
  "화학물질의 등록 및 평가 등에 관한 법률": { text: "등록 대상 화학물질에 적용", list: "kreach" },
  // 2026-12-07(49단계): 해상 운송 위험물(IMDG) 법령. 관련 품목 = IMDG 등급이 있는 품목
  "위험물 선박운송 및 저장규칙": { text: "해상 운송 위험물(IMDG)로 분류된 품목을 배로 운송·저장할 때 적용", list: "imdg" },
  "위험물 선박운송 기준": { text: "해상 운송 위험물(IMDG)로 분류된 품목을 배로 운송할 때 적용", list: "imdg" },
  // 2026-12-09(74단계)
  대외무역법: { text: "모든 수출입에 적용(수출입 제한·승인 품목, 원산지 표시 등)" },
};

/**
 * 공통 적용이 아닌 법령·고시의 해당 여부 설명 한 줄(관련 법령 탭 (i), 2026-12-04).
 * 전략물자수출입고시: 프로젝트 확인 결과(2026-11-26)이므로 "확인 당시"로 적는다.
 */
const NOTES: Record<string, AppliesNote> = {
  // 2026-12-07(50단계): 별표에 오른 품목만 관세율이 낮아진다. 우리 품목 대상은 관련 품목(law-items.ts)·개정 때 안내(tariff-quota.ts)
  "관세법 제71조에 따른 할당관세의 적용에 관한 규정": {
    text: "별표에 오른 품목만 정해진 기간 동안 수입 관세율이 낮아집니다(할당관세). 우리 품목 중 대상은 관련 품목에 적습니다.",
  },
  // 2026-12-08(60단계): 특정 품목으로 정하지 않는다(회사가 품목을 여러 용도로 팔아 품목별 용도를 정하지 않음)
  "식품의 기준 및 규격": { text: "식품이나 식품 원료로 쓰는 경우에 적용됩니다. 품목을 정해 두지 않고 모든 품목에 대해 용도에 따라 확인합니다." },
  "기구 및 용기·포장의 기준 및 규격": {
    text: "식품용 기구나 용기·포장(재료 포함)에 쓰는 경우에 적용됩니다. 품목을 정해 두지 않고 모든 품목에 대해 용도에 따라 확인합니다.",
  },
  전략물자수출입고시: {
    text: "수출입 통제 품목 목록입니다. 2026-11-26 확인 당시 우리 28종은 해당 없음, 질산칼륨만 조건(농도·용도)에 따라 해당될 수 있음.",
  },
};

/** 법률(시행령·시행규칙 있는 것 표시). */
const LAWS: { name: string; decree: boolean; rule: boolean; why: string }[] = [
  { name: "관세법", decree: true, rule: true, why: "세관장확인(제226조)의 근거" },
  { name: "화학물질관리법", decree: true, rule: true, why: "세관장확인 요건, 화학물질 정보·MSDS 출처" },
  { name: "마약류 관리에 관한 법률", decree: true, rule: true, why: "세관장확인 요건(과망간산칼륨)" },
  { name: "수입식품안전관리 특별법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "약사법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "사료관리법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "화장품법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "폐기물의 국가 간 이동 및 그 처리에 관한 법률", decree: true, rule: false, why: "세관장확인 요건" },
  { name: "위험물안전관리법", decree: true, rule: true, why: "위험물 출처(위험물 품명)" },
  { name: "산업안전보건법", decree: true, rule: true, why: "MSDS 출처(법적 규제)" },
  { name: "화학물질의 등록 및 평가 등에 관한 법률", decree: true, rule: true, why: "화학물질 정보·MSDS 출처" },
  // 2026-12-07(50단계): 할당관세(대통령령, 보통 반년·1년마다 개정). 국가법령정보 현행 2026-06-30 공포, 2026-07-01 시행
  { name: "관세법 제71조에 따른 할당관세의 적용에 관한 규정", decree: false, rule: false, why: "수입 관세율을 낮추는 할당관세 품목·세율·한계수량" },
  // 2026-12-07(49단계): 해양수산부령(시행령·시행규칙 없음). 국가법령정보 현행 2022-02-17 공포, 2022-05-18 시행
  { name: "위험물 선박운송 및 저장규칙", decree: false, rule: false, why: "해상 위험물(IMDG) 운송·저장 기준(해양수산부령)" },
  // 2026-12-09(74단계): 비료 기준 고시의 근거법. 국가법령정보 현행: 법률 2025-10-01 공포(제21065호, 타법개정)·시행,
  //   시행령 2022-12-30 공포(제33192호)·시행, 시행규칙 2023-08-07 공포(제00603호)·시행. 해당 여부·관련 품목은 「비료 공정규격 설정」과 같다
  { name: "비료관리법", decree: true, rule: true, why: "비료 기준·공정규격 고시의 근거법" },
  // 2026-12-09(74단계): 수출입공고·통합공고의 근거법. 국가법령정보 현행: 법률 2026-04-21 공포(제21568호)·2026-10-22 시행,
  //   시행령 2026-10-20 공포(제36776호)·2026-10-22 시행. 시행규칙은 없다
  { name: "대외무역법", decree: true, rule: false, why: "수출입 제한·승인 품목(수출입공고·통합공고)의 근거법" },
];

/**
 * 행정규칙(고시 등). query 는 검색이 그 고시를 찾는 말이고, 고를 때는 이름이 정확히 같은 것만 쓴다(law-check.ts latestVersion).
 * 2026-12-04(26단계) 고시 3개 더함. 국가법령정보 행정규칙 검색으로 이름·현재 판 확인:
 *   전략물자수출입고시(산업통상부고시 제2026-101호, 발령 2026-08-31, 시행 2026-09-01). "전략물자수출입고시"로 검색하면 관세청
 *     「전략물자 등 수출통관에 관한 고시」도 함께 오지만(수출 통관용이라 넣지 않음) 이름이 달라 고르지 않는다.
 *   비료 공정규격 설정(농촌진흥청고시 제2026-13호, 발령 2026-06-08, 시행 2026-07-07).
 *   식품첨가물의 기준 및 규격(식품의약품안전처고시 제2026-50호, 발령 2026-07-13, 시행 2028-01-01 시행 예정 판).
 */
const ADMIN_RULES: { name: string; query: string; why: string }[] = [
  {
    name: "관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시",
    query: "세관장확인물품 및 확인방법 지정고시",
    why: "세관장확인대상 물품 목록 자체",
  },
  { name: "전략물자수출입고시", query: "전략물자수출입고시", why: "전략물자(수출입 통제 품목) 목록 자체" },
  { name: "비료 공정규격 설정", query: "비료 공정규격 설정", why: "비료로 쓰는 품목의 성분·규격 기준" },
  { name: "식품첨가물의 기준 및 규격", query: "식품첨가물의 기준 및 규격", why: "식품첨가물로 쓰는 품목의 기준·규격" },
  // 2026-12-08(60단계): 식품 용도 규제를 넓게(식약처 RSS 대신 국가법령정보로). 검색 결과에 비슷한 이름(건강기능식품의 기준 및 규격,
  // 식품등의 한시적 기준 및 규격 인정 기준 등)이 같이 오지만 이름이 정확히 같은 것만 고른다.
  //   식품의 기준 및 규격(식품의약품안전처고시 제2026-77호, 발령·시행 2026-11-20, 행정규칙ID 37260)
  //   기구 및 용기·포장의 기준 및 규격(식품의약품안전처고시 제2026-72호, 발령·시행 2026-10-30, 행정규칙ID 24236)
  { name: "식품의 기준 및 규격", query: "식품의 기준 및 규격", why: "식품·식품 원료로 쓰는 품목의 기준·규격(잔류물질·오염물질 등)" },
  { name: "기구 및 용기·포장의 기준 및 규격", query: "기구 및 용기·포장의 기준 및 규격", why: "식품용 기구·용기·포장 재료로 쓰는 품목의 기준·규격" },
  // 2026-12-05(40단계): UNI-PASS 대신 HS부호 변경을 이 고시 개정으로 안다. 가운데 점은 "ㆍ"(U+318D), 국가법령정보 이름 그대로
  { name: "관세ㆍ통계통합품목분류표", query: "통합품목분류표", why: "HS 10자리 번호·품명 자체" },
  // 2026-12-07(49단계): IMDG 코드 국내 적용 기준(해양수산부고시 제2026-67호, 발령·시행 2026-06-21). "위험물 선박운송"으로 찾으면
  // 「산적액체위험물 운송선박의 시설, 구조, 설비, 재료 및 부속품에 관한 기준」도 오지만 이름이 달라 고르지 않는다
  { name: "위험물 선박운송 기준", query: "위험물 선박운송 기준", why: "해상 위험물(IMDG) 분류·포장·표시 기준(해양수산부고시)" },
  // 2026-12-09(80단계): 사료검사기준(농림축산식품부고시 제2026-98호, 발령·시행 2026-10-26, 행정규칙ID 34757). [별표 5] 수입신고대상 사료의 품목에
  // 염화마그네슘(2827.31)·중아황산소다(2832.10)가 있다. 개정되면 앞 판·새 판 별표 5 를 비교한다(feed-inspection.ts, run-check.ts 법령 단계)
  { name: "사료검사기준", query: "사료검사기준", why: "사료로 수입할 때 수입신고 대상 품목(별표 5) 등 사료 검사 기준" },
];

/** HS부호 목록 고시(40단계). 이 고시가 바뀌면 변경 내역·메일에 HS부호 목록 갱신 안내를 붙인다 */
export const HS_TABLE_RULE = "관세ㆍ통계통합품목분류표";
export const HS_TABLE_RULE_NOTICE =
  "HS부호가 바뀌었을 수 있습니다. 공공데이터포털에 새 HS부호·표준품명 파일이 올라오면 목록을 갱신하세요.";

/** applicability.ts 기준 해당 여부. */
export function lawApplies(lawName: string): Applies {
  if (COMMON[lawName]) return "공통 적용";
  if (ALWAYS.some((x) => x.lawName === lawName)) return "항상";
  if (USE_DEPENDENT_LAWS.includes(lawName) || USE_DEPENDENT_RULES.includes(lawName)) return "용도에 따라";
  return "확인 필요";
}

export const LAW_WATCH: readonly LawWatch[] = [
  ...LAWS.flatMap((l) => {
    const applies = lawApplies(l.name);
    const appliesNote = COMMON[l.name] ?? null;
    const base = { kind: "law" as const, query: l.name, applies, appliesNote };
    return [
      { ...base, name: l.name, why: l.why },
      ...(l.decree ? [{ ...base, name: `${l.name} 시행령`, why: `${l.name}의 시행령` }] : []),
      ...(l.rule ? [{ ...base, name: `${l.name} 시행규칙`, why: `${l.name}의 시행규칙` }] : []),
    ];
  }),
  ...ADMIN_RULES.map((r) => ({
    kind: "admrul" as const,
    name: r.name,
    query: r.query,
    applies: lawApplies(r.name),
    appliesNote: COMMON[r.name] ?? NOTES[r.name] ?? null,
    why: r.why,
  })),
];
