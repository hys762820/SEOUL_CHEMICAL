// 인도 환경부(MoEFCC) 화학물질 규칙을 규칙 이름으로 감시(2026-12-10, 87단계). 순수 값·함수(DB·요청 없음).
// 인도 관보(in-egazette, 48단계)는 이미 환경부를 포함한 4개 부처 특별호를 매일 06:30 해외 확인에서 받는다. 여기서는 그 제목에서 규칙 이름만 더 찾는다(요청 수 그대로).
//
// 감시 규칙(공식 명칭과 화학물질 규제 관련성을 확인한 것만):
//   근거: 환경부 HSM Division 공문 F.No. L-4/6/2016-HSMD(2016-08-08) "In order to regulate the manufacturing, use and handling of hazardous
//   chemicals, the Government of India in this Ministry have notified two set of rules viz. (i) Manufacture, Storage and Import of Hazardous
//   Chemicals (MSIHC) Rules, 1989 and (ii) Chemical Accidents (Emergency Planning, Preparedness and Response), (CAEPPR) Rules, 1996."
//   (https://moef.gov.in/uploads/2017/06/Amendment-of-Chemical-Accident-Rules.pdf)
// 1. MSIHC 규칙: S.O. 966(E) 1989-11-27(관보 원문 https://moef.gov.in/uploads/pdf-uploads/pdf_68400de7d331b2.34904030.pdf),
//    개정 S.O. 115(E) 1990-02-05, GSR 584 1990-06-09, S.O. 2882 1994-10-03, S.O. 57(E) 2000-01-19(Schedule 1 을 바꾸고 Part II 를 684종 목록으로).
//    2000 뒤 개정은 확인하지 못했다(화면·문서에서 "최신본"이라고 하지 않는다).
//    관보에 쓰인 이름: 1989 원문 "Manufacture, Storage and Import of Hazardous Chemicals Rules, 1989"(복수), 2000 개정 "Manufacture, Storage and
//    Import of Hazardous Chemical (Amendment) Rules, 2000"(단수) → Chemical/Chemicals 둘 다, "&" 도. 약칭 "MSIHC"(환경부 공문).
// 2. 화학사고 규칙(CAEPPR): G.S.R. 347(E) 1996-08-01. 공문 표기 "Chemical Accidents (Emergency Planning, Preparedness and Response) Rules".
// 넣지 않은 규칙(공식 명칭·화학물질 규제 관련성을 이번에 확인하지 않음): Hazardous and Other Wastes Rules(폐기물), Ozone Depleting Substances Rules,
//   Regulation of Polychlorinated Biphenyls Order. "chemical" 이나 환경부 이름만으로는 잡지 않는다.
//
// 관련 품목(2026-12-10 담당자 결정): 규칙 이름만으로는 품목을 정하지 않는다. 그 개정이 어떤 품목을 다루는지 모르면 관련 품목 없이 둔다.
//   - MSIHC·화학사고 규칙(visible): 화면에 보이는 줄(관련 품목 칸 "화학 전반", 숨김 딱지 BROAD_LABEL 은 붙이지 않음) → 목록·카드·메일에 나온다.
//     화학사고 규칙도 2026-12-10 담당자 결정으로 보이게 했다. 규칙 이름이 아닌 일반 "화학 전반"(반덤핑·위험물 단어 등)은 그대로 숨김.
//   - 제목에 우리 품목 이름·HS 가 있으면 그 품목 줄(egazetteItemHits, 기존 규칙)이고 규칙 이름은 걸린 말에 더한다.
//   - Schedule 1 Part II 등재(MSIHC_LISTED)는 상세 (i)의 참고 근거로만 보인다(자동 연결 아님).
// 적용 조건(원문 대조, 2026-12-10): 1989 원문 rule 2(e)(i)·4(1)(a)·17(1)·18(1) 은 "Part I 기준을 충족하고(and) Part II 에 등재"였으나,
//   2000 개정(S.O. 57(E) 2항·3항·7항·8항)이 "and is listed" 를 "or listed" 로 바꿨다 → 2000 개정 기준으로는 Part I 기준 충족 또는 Part II 등재면
//   "hazardous chemical"이고 수입 정보 제출(rule 18) 대상. 사업장 의무(rule 5, 7~15)는 Schedule 2·3 의 수량 기준 이상일 때.

/** MSIHC Schedule 1 Part II(2000 개정, S.O. 57(E))에 직접 등재된 우리 기본 품목. 원문 표기·번호(FAOLEX 사본 https://faolex.fao.org/docs/pdf/ind72611.pdf). 참고 근거용 */
export const MSIHC_LISTED: readonly { no: number; entry: string; partII: number }[] = [
  { no: 4, entry: "Phosphoric acid", partII: 497 },
  { no: 5, entry: "Sodium hydroxide", partII: 571 },
];

export type IndiaRule = {
  key: "msihc" | "caeppr";
  /** 걸린 말(matched_terms)·화면에 쓰는 이름 */
  label: string;
  /** 관보 제목에서 찾는 이름(공식 명칭·관보 표기 변형·약칭) */
  re: RegExp;
  /** 품목 없이 걸렸을 때 화면에 보이는 줄로 둘지(false 면 기존 화학 전반: DB 에만) */
  visible: boolean;
};

export const INDIA_RULES: readonly IndiaRule[] = [
  {
    key: "msihc",
    label: "MSIHC 규칙",
    re: /manufacture,?\s+storage\s+(?:and|&)\s+import\s+of\s+hazardous\s+chemicals?\b|\bMSIHC\b/i,
    visible: true,
  },
  {
    key: "caeppr",
    label: "화학사고 규칙(CAEPPR)",
    re: /chemical\s+accidents?\s*\(\s*emergency\s+planning,?\s+preparedness,?\s+(?:and|&)\s+response\s*\)|\bCAEPPR\b/i,
    visible: true, // 2026-12-10 담당자 결정(처음에는 화학 전반 숨김)
  },
];

/** 화면에 보이는 규칙 이름(품목 없이 걸린 줄의 관련 품목 칸 "화학 전반") */
export const VISIBLE_RULE_LABELS: readonly string[] = INDIA_RULES.filter((r) => r.visible).map((r) => r.label);

/** 품목 없이 규칙 이름으로만 걸려 화면에 보이는 줄인지(관련 품목 칸 "화학 전반") */
export function isVisibleRuleOnly(itemNos: readonly number[], matchedTerms: readonly string[] | null | undefined): boolean {
  return itemNos.length === 0 && (matchedTerms ?? []).some((t) => VISIBLE_RULE_LABELS.includes(t));
}

/** MSIHC 규칙으로 걸린 줄의 관련 품목 (i). 등재 정보는 참고 근거(이 개정이 다루는 품목이라는 뜻이 아님) */
export const MSIHC_NOTE =
  "인도 MSIHC 규칙(유해화학물질 제조·저장·수입 규칙) 개정 공고입니다. 이 공고가 어떤 품목을 다루는지는 원문에서 확인해야 합니다. " +
  "참고: 2000년 개정 목록(Schedule 1 Part II)에 인산(497번 Phosphoric acid)과 가성소다(571번 Sodium hydroxide)가 실려 있고, " +
  "2000년 개정 문구로는 이 목록에 실린 물질이 유해화학물질이며 수입 때 정보 제출(rule 18) 대상입니다. 2000년 뒤 개정은 확인하지 못했습니다.";

/** 화학사고 규칙으로 걸린 줄의 관련 품목 (i) */
export const CAEPPR_NOTE =
  "인도 화학사고 규칙(Chemical Accidents (Emergency Planning, Preparedness and Response) Rules, 1996) 개정 공고입니다. " +
  "화학사고 비상계획·대응 체계를 정한 환경부 규칙으로, 이 공고가 어떤 품목을 다루는지는 원문에서 확인해야 합니다.";

/** 규칙 이름(걸린 말) → 관련 품목 (i) 설명 */
export const RULE_NOTES: Readonly<Record<string, string>> = { "MSIHC 규칙": MSIHC_NOTE, "화학사고 규칙(CAEPPR)": CAEPPR_NOTE };

/** 걸린 말 중 규칙 이름과 그 설명 */
export function ruleNotesOf(terms: readonly string[] | null | undefined): { label: string; note: string }[] {
  return (terms ?? []).filter((t) => RULE_NOTES[t]).map((t) => ({ label: t, note: RULE_NOTES[t] }));
}

/** 관보 제목에 이름이 나온 규칙 */
export function indiaRuleHits(title: string): IndiaRule[] {
  return INDIA_RULES.filter((r) => r.re.test(title));
}

/** 개정안·의견수렴 공고(제목에 Draft). 확정 고시와 화면 종류를 나눈다(overseas-doc-kinds.ts) */
export const isDraftGazetteTitle = (title: string) => /\bdraft\b/i.test(title);
