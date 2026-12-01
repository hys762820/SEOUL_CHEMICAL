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
  항상: "용도와 상관없이 우리 물질에 해당",
  "확인 필요": "자동 판단 못 함, 직접 확인",
  "공통 적용": "품목과 상관없이 수입·화학물질 전반에 적용되는 법",
  "용도에 따라": "식품·의약품·사료 등으로 쓸 때만",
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
