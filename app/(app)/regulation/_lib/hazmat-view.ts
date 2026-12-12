// 위험물 지정·해제(2026-12-07, 49단계): 품목이 위험물이 되거나 위험물에서 빠진 것을 변경 내역에서 바로 알아보게 한다.
// DB 를 읽지 않는 순수 함수라 비교(regulation-check.ts)·메일(alert.ts)·화면(change-info.ts, change-item.tsx)이 같이 쓴다.
//
// 판단(품목 = CAS 하나, 그 CAS 의 켜진 화학물질 줄로):
// - 국내(위험물안전관리법): 소방청 국가 위험물 정보(C) "위험물안전관리법 품명" 값이 "해당 없음"이 아니면 위험물.
//   소방청 자료에 그 CAS 가 없으면(검색 결과 없음) MSDS 15번(B) "위험물안전관리법에 의한 규제" 값으로(49단계 보완). 둘 다 없으면 모름.
// - 해상 운송(IMDG): 해양수산부 위험물정보(E) "IMDG 등급" 줄이 있으면 위험물.
//   E 가 "검색 결과 없음"(그 UN 번호가 IMDG 목록에 없음)이거나 소방청 UN 번호가 "해당 없음"이면 위험물 아님.
//   소방청에 없는 품목은 MSDS UN 번호로 찾은 E 줄(notice_info "(MSDS)"), MSDS 에도 UN 이 없으면 E "UN 번호 = 해당 없음" 줄(49단계). 그 밖은 모름.
// 앞뒤 판단이 모두 있고 위험물 여부가 달라졌을 때 "값 변경" 한 줄(field = HAZMAT_FIELD)을 더 남긴다(새 종류를 만들지 않아 표 구조는 그대로).
// 53단계(2026-12-07): 앞뒤 모두 위험물인데 국내 품명(소방청 C끼리)이 바뀌면 "위험물 종류 변경", 해상 IMDG 등급·용기등급이 바뀌면
// "해상 위험물 등급 변경"으로 같은 칸에 한 줄 더(hazmatKind). 지정수량은 소방청 자료에 칸이 없어 비교하지 않는다.

export const HAZMAT_FIELD = {
  C: "위험물 여부(국내 위험물안전관리법)",
  E: "위험물 여부(해상 운송 IMDG)",
} as const;
export type HazmatScope = keyof typeof HAZMAT_FIELD;

/** 위험물이 아닐 때 저장하는 값 */
export const HAZMAT_NONE = "위험물 아님";
/** 위험물일 때 값의 앞머리: "위험물: 제1류 산화성고체 질산염류" */
export const HAZMAT_YES_PREFIX = "위험물: ";

export function isHazmatField(field: string): boolean {
  return field === HAZMAT_FIELD.C || field === HAZMAT_FIELD.E;
}

/** 범위 이름(화면·메일): 국내 / 해상 운송 */
export function hazmatScopeWord(field: string): string {
  return field === HAZMAT_FIELD.E ? "해상 운송" : "국내";
}

/** 지정(위험물 아님 → 위험물) / 해제(위험물 → 위험물 아님). 위험물 여부 줄이 아니면 null */
export function hazmatDirection(field: string, before: string | null, after: string | null): "지정" | "해제" | null {
  if (!isHazmatField(field)) return null;
  const was = (before ?? "").startsWith(HAZMAT_YES_PREFIX);
  const now = (after ?? "").startsWith(HAZMAT_YES_PREFIX);
  if (!was && now) return "지정";
  if (was && !now) return "해제";
  return null;
}

export type HazmatKind = "지정" | "해제" | "종류 변경" | "등급 변경";

/**
 * 위험물 여부 줄의 종류(53단계): 지정·해제, 그리고 앞뒤 모두 위험물인데 값이 바뀐 줄은
 * 국내 = 종류 변경(품명, 예 제1류 → 제5류), 해상 = 등급 변경(IMDG 등급·용기등급). 위험물 여부 줄이 아니면 null
 */
export function hazmatKind(field: string, before: string | null, after: string | null): HazmatKind | null {
  if (!isHazmatField(field)) return null;
  const d = hazmatDirection(field, before, after);
  if (d) return d;
  if ((before ?? "").startsWith(HAZMAT_YES_PREFIX) && (after ?? "").startsWith(HAZMAT_YES_PREFIX) && before !== after) {
    return field === HAZMAT_FIELD.E ? "등급 변경" : "종류 변경";
  }
  return null;
}

/** "위험물 지정(국내)", "위험물 종류 변경(국내)", "해상 위험물 등급 변경" 같은 짧은 이름. 위험물 여부 줄이 아니면 null */
export function hazmatTitle(field: string, before: string | null, after: string | null): string | null {
  const k = hazmatKind(field, before, after);
  if (!k) return null;
  if (k === "종류 변경") return "위험물 종류 변경(국내)";
  if (k === "등급 변경") return "해상 위험물 등급 변경";
  return `위험물 ${k}(${hazmatScopeWord(field)})`;
}

/** MSDS 15번(B) 의 위험물안전관리법 줄 이름(국내 판단 보완) */
export const HAZMAT_B_CATEGORY = "위험물안전관리법에 의한 규제";

/**
 * 위험물 판단 하나: known=false 면 모름(비교하지 않음). source = 판단에 쓴 출처(C·B·E).
 * detail(53단계) = 종류·등급 비교 값: 국내 소방청(C) 품명, 해상 "IMDG 등급|용기등급". 그 밖(MSDS 판단·위험물 아님)은 빈 글자
 */
export type HazmatState = { known: boolean; hazmat: boolean; text: string; source: string; detail: string };

/** IMDG 종류 원문 "8 - 부식성 물질(Corrosive substances)" → "부식성 물질" */
function imdgKindName(v: string): string {
  return v.split("(")[0].replace(/^\s*[\d.]+\s*-\s*/, "").trim();
}

const NA = "해당 없음";
const NF = "검색 결과 없음";
const ND = "자료없음"; // 원본 칸이 빔(chem-baseline.ts NO_DATA): 모름

/** 한 CAS 의 줄들(source·category·value)로 국내·해상 위험물 판단 */
export function hazmatStates(rows: readonly { source: string; category: string; value: string; notice_info?: string }[]): Record<HazmatScope, HazmatState> {
  const c = rows.filter((r) => r.source === "C");
  const e = rows.filter((r) => r.source === "E");
  const cName = c.find((r) => r.category === "위험물안전관리법 품명" && r.value !== ND);
  const cUn = c.find((r) => r.category === "UN 번호");
  const bLaw = rows.find((r) => r.source === "B" && r.category === HAZMAT_B_CATEGORY && r.value !== ND);
  const unknown = (source: string): HazmatState => ({ known: false, hazmat: false, text: "", source, detail: "" });
  const none = (source: string): HazmatState => ({ known: true, hazmat: false, text: HAZMAT_NONE, source, detail: "" });

  const domestic: HazmatState = cName
    ? cName.value === NA
      ? none("C")
      : { known: true, hazmat: true, text: `${HAZMAT_YES_PREFIX}${cName.value}`, source: "C", detail: cName.value.trim() }
    : bLaw
      ? bLaw.value === NA
        ? none("B")
        : { known: true, hazmat: true, text: `${HAZMAT_YES_PREFIX}${bLaw.value}`, source: "B", detail: "" }
      : unknown("C");

  const grade = e.find((r) => r.category === "IMDG 등급");
  const kind = e.find((r) => r.category === "종류");
  const pg = e.find((r) => r.category === "포장등급");
  let sea: HazmatState = unknown("E");
  if (grade) {
    // "위험물: IMDG 8등급 부식성 물질 · 용기등급 II (UN 1823)" (53단계: 등급 숫자가 두 번 나오지 않게, 용기등급 함께)
    const un = (grade.notice_info ?? "").trim();
    const name = kind ? imdgKindName(kind.value) : "";
    const text = `${HAZMAT_YES_PREFIX}IMDG ${grade.value}등급${name ? ` ${name}` : ""}${pg ? ` · 용기등급 ${pg.value}` : ""}${un ? ` (${un})` : ""}`;
    sea = { known: true, hazmat: true, text, source: "E", detail: `${grade.value.trim()}|${(pg?.value ?? "").trim()}` };
  } else if (e.some((r) => r.value === NF || (r.category === "UN 번호" && r.value === NA)) || (cUn && cUn.value === NA)) {
    sea = none("E");
  }
  return { C: domestic, E: sea };
}
