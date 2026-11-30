// 감시할 법령·행정규칙 목록 (설정 파일). 매일 국가법령정보 OPEN API로 현행 판을 조회해 개정을 확인한다.
// 이름은 국가법령정보센터의 정식 이름 그대로 적는다(2026-11-30 실제 API로 모두 찾음).
// 법률은 같은 이름의 시행령·시행규칙도 함께 감시한다(있는 것만). 시행령·시행규칙의 해당 여부는 상위 법률과 같다.
//
// 해당 여부(applies): applicability.ts에서
//   "항상" 목록에 나오는 법령 → 항상, "용도에 따라" 법령 → 용도에 따라, 나머지 → 확인 필요.

import type { LawKind } from "../_adapters/law-go-kr";
import { ALWAYS, USE_DEPENDENT_LAWS } from "./applicability";
import type { Applies } from "./applicability";

export type LawWatch = {
  kind: LawKind;
  name: string; // 정식 이름
  query: string; // 조회할 때 쓰는 검색어(법률 이름. 한 번 검색에 시행령·시행규칙도 함께 온다)
  applies: Applies;
  why: string; // 감시하는 까닭
};

/** 법률(시행령·시행규칙 있는 것 표시). */
const LAWS: { name: string; decree: boolean; rule: boolean; why: string }[] = [
  { name: "관세법", decree: true, rule: true, why: "세관장확인(제226조)의 근거" },
  { name: "화학물질관리법", decree: true, rule: true, why: "세관장확인 요건, A·B 출처" },
  { name: "마약류 관리에 관한 법률", decree: true, rule: true, why: "세관장확인 요건(과망간산칼륨)" },
  { name: "수입식품안전관리 특별법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "약사법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "사료관리법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "화장품법", decree: true, rule: true, why: "세관장확인 요건" },
  { name: "폐기물의 국가 간 이동 및 그 처리에 관한 법률", decree: true, rule: false, why: "세관장확인 요건" },
  { name: "위험물안전관리법", decree: true, rule: true, why: "C 출처(위험물 품명)" },
  { name: "산업안전보건법", decree: true, rule: true, why: "B 출처(MSDS 법적 규제)" },
  { name: "화학물질의 등록 및 평가 등에 관한 법률", decree: true, rule: true, why: "A·B 출처" },
];

/** 행정규칙(고시 등). */
const ADMIN_RULES: { name: string; query: string; why: string }[] = [
  {
    name: "관세법 제226조에 따른 세관장확인물품 및 확인방법 지정고시",
    query: "세관장확인물품 및 확인방법 지정고시",
    why: "세관장확인대상 물품 목록 자체",
  },
];

/** applicability.ts 기준 해당 여부. */
export function lawApplies(lawName: string): Applies {
  if (ALWAYS.some((x) => x.lawName === lawName)) return "항상";
  if (USE_DEPENDENT_LAWS.includes(lawName)) return "용도에 따라";
  return "확인 필요";
}

export const LAW_WATCH: readonly LawWatch[] = [
  ...LAWS.flatMap((l) => {
    const applies = lawApplies(l.name);
    return [
      { kind: "law" as const, name: l.name, query: l.name, applies, why: l.why },
      ...(l.decree ? [{ kind: "law" as const, name: `${l.name} 시행령`, query: l.name, applies, why: `${l.name}의 시행령` }] : []),
      ...(l.rule ? [{ kind: "law" as const, name: `${l.name} 시행규칙`, query: l.name, applies, why: `${l.name}의 시행규칙` }] : []),
    ];
  }),
  ...ADMIN_RULES.map((r) => ({ kind: "admrul" as const, name: r.name, query: r.query, applies: lawApplies(r.name), why: r.why })),
];
