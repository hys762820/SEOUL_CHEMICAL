// 우리 물질 해당 여부 표 (설정 파일).
// 세관장확인 결과(HSK 10자리 + 법령 이름)가 우리 물질에 해당하는지 표시한다.
//   항상: 우리 물질에 늘 해당
//   해당 없음(다른 물질): 같은 10자리에 묶인 다른 물질에 대한 요건
//   용도에 따라: 식품·의약·사료·화장품 등으로 쓸 때만 해당
//   확인 필요: 아래 어디에도 맞지 않는 줄(새로 생긴 법령 등). 표에 적지 않고 "못 찾으면 확인 필요"로 처리한다.
//   공통 적용: 품목과 상관없이 수입·화학물질 전반에 적용되는 법. 법령 감시 목록(law-watch.ts)에서만 쓴다(세관장확인·A·B·C에는 쓰지 않는다).
// A·B·C 결과는 CAS로 찾은 우리 물질 자체의 정보라서 항상 "항상"이다.

export type Applies = "항상" | "용도에 따라" | "해당 없음(다른 물질)" | "확인 필요" | "공통 적용";

/** 해당 여부의 뜻 한 줄(화면 범례·자세히 보기). */
export const APPLIES_MEANING: Record<Applies, string> = {
  항상: "용도와 상관없이 이 물질에 해당(제품은 함량에 따라 다를 수 있음)",
  "확인 필요": "자동 판단 못 함, 직접 확인",
  "공통 적용": "품목과 상관없이 수입·화학물질 전반에 적용되는 법",
  "용도에 따라": "쓰는 용도에 따라 필요(법령마다 다름)",
  "해당 없음(다른 물질)": "같은 HS 코드의 다른 물질",
};

type CodeLaw = { hsCode: string; lawName: string };

/** 항상 해당 */
export const ALWAYS: readonly CodeLaw[] = [
  { hsCode: "2815110000", lawName: "화학물질관리법" },
  { hsCode: "2841610000", lawName: "화학물질관리법" },
  { hsCode: "2841610000", lawName: "마약류 관리에 관한 법률" },
];

/** 해당 없음(다른 물질) */
export const OTHER_SUBSTANCE: readonly CodeLaw[] = [
  { hsCode: "2915299000", lawName: "화학물질관리법" },
  { hsCode: "2841693000", lawName: "화학물질관리법" },
  { hsCode: "2834299000", lawName: "화학물질관리법" },
  { hsCode: "2915129000", lawName: "화학물질관리법" },
];

/** 위 두 목록에 없으면 용도에 따라 해당하는 법령 */
export const USE_DEPENDENT_LAWS: readonly string[] = [
  "수입식품안전관리 특별법",
  "약사법",
  "사료관리법",
  "화장품법",
  "폐기물의 국가 간 이동 및 그 처리에 관한 법률",
  // 2026-12-09(74단계): 비료로 쓰는 경우(「비료 공정규격 설정」 고시와 같음). 세관장확인 결과에는 나오지 않는다
  "비료관리법",
  // 2026-12-09(81단계): 위험물·유해화학물질을 일정량 이상 도로 운송할 때(시행규칙 제2조의2). 세관장확인 결과에는 나오지 않는다
  "물류정책기본법",
];

/**
 * 감시 고시 중 "용도에 따라"인 것(2026-12-04, 26단계). 세관장확인 결과에는 나오지 않는 고시라 세관장확인 줄 판단(customsApplies)에는 쓰지 않고,
 * 관련 법령 감시(law-watch.ts lawApplies)에서만 쓴다.
 */
// 2026-12-08(60단계): 식품 기준 고시 2개 더함(회사가 품목을 여러 용도로 팔아 용도 규제를 넓게 본다)
export const USE_DEPENDENT_RULES: readonly string[] = [
  "비료 공정규격 설정",
  "식품첨가물의 기준 및 규격",
  "식품의 기준 및 규격",
  "기구 및 용기·포장의 기준 및 규격",
  // 2026-12-09(80단계): 사료로 수입할 때만(별표 5 수입신고 대상)
  "사료검사기준",
];

/** 세관장확인 한 줄(코드 + 법령 이름)의 해당 여부. */
export function customsApplies(hsCode: string, lawName: string): Applies {
  const match = (list: readonly CodeLaw[]) =>
    list.some((x) => x.hsCode === hsCode && x.lawName === lawName);
  if (match(ALWAYS)) return "항상";
  if (match(OTHER_SUBSTANCE)) return "해당 없음(다른 물질)";
  if (USE_DEPENDENT_LAWS.includes(lawName)) return "용도에 따라";
  return "확인 필요";
}

/** A·B·C 결과의 해당 여부. */
export const CHEM_APPLIES: Applies = "항상";

/** 한국어 받침에 맞는 조사(을/를, 이/가). 마지막 글자가 한글이 아니면 "을(를)"처럼 둘 다 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${withFinal}(${withoutFinal})`;
  return code % 28 ? withFinal : withoutFinal;
}

/**
 * "용도에 따라" 법령의 질문 한 줄(2026-12-03 팀원 피드백: 모든 법에 같은 "식품·의약품·사료 등으로 쓸 때만" 대신 법령마다 맞게).
 * lawName 은 시행령·시행규칙·"[과거 이력]"·" > 수입요건" 이 붙어 있어도 된다. itemName = 그 줄의 품목 이름.
 */
export function usageQuestion(lawName: string, itemName: string): string {
  const law = lawName.replace(/^\[과거 이력\] /, "").split(" > ")[0].replace(/ 시행(령|규칙)$/, "").trim();
  const n = itemName.trim() || "이 품목";
  const eul = `${n}${josa(n, "을", "를")}`;
  const iga = `${n}${josa(n, "이", "가")}`;
  if (law === "수입식품안전관리 특별법") return `이번에 수입하는 ${eul} 식품·식품첨가물(또는 식품 포장재)로 쓰나요?`;
  if (law === "약사법") return `이번에 수입하는 ${eul} 의약품 원료로 쓰나요?`;
  if (law === "사료관리법" || law === "사료검사기준") return `이번에 수입하는 ${eul} 사료로 쓰나요?`;
  if (law === "화장품법") return `이번에 수입하는 ${iga} 화장품 원료용인가요?`;
  if (law === "폐기물의 국가 간 이동 및 그 처리에 관한 법률") return `이번에 수입하는 ${iga} 폐기물(재활용 원료 포함)로 들어오나요?`;
  if (law === "물류정책기본법") return `${eul} 일정량 이상(위험물 10,000L·유해화학물질 5,000kg 등) 차량으로 운송하나요?`;
  if (law === "비료 공정규격 설정") return `이번에 수입하는 ${eul} 비료(원료 포함)로 쓰나요?`;
  if (law === "식품첨가물의 기준 및 규격") return `이번에 수입하는 ${eul} 식품·식품첨가물(또는 식품 포장재)로 쓰나요?`;
  if (law === "식품의 기준 및 규격") return `이번에 수입하는 ${eul} 식품이나 식품 원료로 쓰나요?`;
  if (law === "기구 및 용기·포장의 기준 및 규격") return `이번에 수입하는 ${eul} 식품용 기구나 용기·포장(재료 포함)에 쓰나요?`;
  return `이번에 수입하는 ${eul} ${law}${josa(law, "이", "가")} 정한 용도로 쓰나요?`;
}
