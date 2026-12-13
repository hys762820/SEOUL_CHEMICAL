// 규제 상태 6가지(2026-12-12, 정확성 1단계). 저장된 줄(regulation_chem_facts·세관장확인)을 읽어 화면에서만 판단한다. DB·요청 없음.
// "값이 없다"와 "해당하지 않는다"를 섞지 않는다. 품목 이름·번호로 나누는 예외는 두지 않는다(모든 품목에 같은 규칙).
//   해당        공식 자료에 해당한다고 적혀 있고 다른 조건이 없음
//   비해당      공식 자료에 해당하지 않는다고 적혀 있거나, 그 물질의 공식 분류 목록에 없음을 확인함
//   조건부 해당 함량·용도 같은 조건에 따라 달라짐. 우리 제품의 함량 정보가 없어 제품 적용 여부는 정하지 않는다
//   정보 없음   공식 자료에 그 물질·칸이 없거나 아직 모으지 못함(유해하지 않다는 뜻이 아님)
//   확인 필요   출처끼리 다르거나 기준이 분명하지 않음
//   수집 오류   조회가 실패했고 저장된 값도 없음(저장된 값이 있으면 그 값을 보이고 stale 로 알린다)
//
// 저장값 "해당 없음"의 실제 뜻(2026-12-12 공식 API 원본 확인):
//   소방청 품명 = 원본 "비위험물"(명시) → 비해당 / MSDS 15번 = 원본 "해당없음"(명시) → 비해당
//   소방청·MSDS UN 번호 = 원본 빈칸 → 정보 없음 / 환경부 GHS = 원본에 분류가 없음 → 정보 없음

import { GHS_HAZARD_PREFIX, NOT_APPLICABLE, NOT_FOUND, NO_DATA, type ChemSource } from "./chem-baseline";
import { HAZMAT_B_CATEGORY } from "./hazmat-view";

export type RegStatus = "해당" | "비해당" | "조건부 해당" | "정보 없음" | "확인 필요" | "수집 오류";

export const REG_STATUS_MEANING: Record<RegStatus, string> = {
  해당: "공식 자료에 해당한다고 적혀 있음",
  비해당: "공식 자료로 해당하지 않음을 확인함",
  "조건부 해당": "함량·용도 같은 조건에 따라 달라짐",
  "정보 없음": "공식 자료에 값이 없음(안전하다는 뜻이 아님)",
  "확인 필요": "출처끼리 다르거나 기준이 분명하지 않음",
  "수집 오류": "조회에 실패해 값을 받지 못함",
};

export type Judged = {
  status: RegStatus;
  /** 왜 그렇게 봤는지 한 줄(출처 이름 포함) */
  basis: string;
  /** 오늘보다 뒤에 시행되면 그 날(YYYY-MM-DD). 이미 시행 중이면 null */
  upcomingOn?: string | null;
  /** 마지막 조회가 실패해 예전에 받은 값으로 판단함 */
  stale?: boolean;
  /** stale 일 때 마지막으로 정상 확인한 시각(ISO). 모르면 null */
  checkedAt?: string | null;
};

// ---- 시행 전·당일·시행 중 (2026-12-12, 1.5단계) ----
// 날짜는 모두 서울 날짜(YYYY-MM-DD) 글자로 비교한다. 시행일 당일부터 효력이 있다. 시행일을 모르면 효력을 정하지 않는다.

export type PhaseKind = "before" | "today" | "after" | "unknown";
export function phaseOf(effectiveOn: string | null, today: string): { kind: PhaseKind; dDay: number | null } {
  if (!effectiveOn) return { kind: "unknown", dDay: null };
  const d = Math.round((Date.parse(`${effectiveOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { kind: d > 0 ? "before" : d === 0 ? "today" : "after", dDay: d };
}

/** 법령 판의 시행일 칸 이름. 폐지·타법폐지 판은 시행일이 곧 폐지되는 날 */
export function effectiveLabel(revisionType: string | null | undefined, effectiveOn: string | null, today: string): "시행" | "폐지 예정" | "폐지" {
  if (!/폐지/.test(revisionType ?? "")) return "시행";
  const k = phaseOf(effectiveOn, today).kind;
  return k === "before" || k === "unknown" ? "폐지 예정" : "폐지";
}

/** 지정 하나의 효력 글자. 공단 자료는 시행 전인 지정에만 시행일을 적으므로, 없으면 "시행 중"이라고 하지 않고 적혀 있지 않다고 한다 */
export function designationPhaseText(effectiveOn: string | null, today: string): string {
  const p = phaseOf(effectiveOn, today);
  if (p.kind === "before") return `지정 예정 · ${effectiveOn} 시행(D-${p.dDay}), 지금은 효력 없음`;
  if (p.kind === "today") return `오늘(${effectiveOn})부터 시행`;
  if (p.kind === "after") return `시행 중(${effectiveOn}부터)`;
  return "자료에 시행일이 따로 적혀 있지 않음";
}

export type StatusRow = { source: ChemSource; category: string; value: string; noticeInfo?: string };
/** 마지막 조회가 실패한 출처 */
export type FailedSources = ReadonlySet<ChemSource>;

const NO_FAIL: FailedSources = new Set();

/** 줄이 하나도 없을 때: 조회 실패면 수집 오류, 아니면 정보 없음 */
const missing = (source: ChemSource, failed: FailedSources, name: string): Judged =>
  failed.has(source) ? { status: "수집 오류", basis: `${name} 조회에 실패해 값을 받지 못했습니다.` } : { status: "정보 없음", basis: `${name}에서 받은 값이 없습니다.` };

/** 값이 비었거나 모름을 뜻하는 글자 */
export function isNoData(value: string | null | undefined): boolean {
  const v = (value ?? "").replace(/\s/g, "");
  return v === "" || v === "-" || v === NO_DATA.replace(/\s/g, "") || v === "자료없음" || v === NOT_FOUND.replace(/\s/g, "");
}

/** 값 안에 함량·혼합물 조건이 있는지 */
export const hasContentCondition = (text: string): boolean => /\d\s*[%％]|함량|혼합물|농도/.test(text);

/** 한국환경공단 "예외 시행일: 2026년 12월 19일" → 2026-12-19. 없으면 null */
export function effectiveDayOf(text: string): string | null {
  const m = text.match(/시행일\s*[:：]?\s*(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}

// ---- 유해화학물질 지정(화학물질관리법) ----

/** 유해화학물질에 드는 분류 이름(한국환경공단 화학물질 정보) */
export const HAZ_CATEGORIES = ["유독물질", "사고대비물질", "인체등유해성물질", "제한물질", "금지물질", "허가물질"] as const;

export type Designation = {
  category: string;
  /** 함량 조건 원문("인체급성유해성 : 25%"). 없으면 null */
  content: string | null;
  /** 시행일 말고 다른 예외 원문. 없으면 null */
  exception: string | null;
  effectiveOn: string | null;
  notice: string;
};

/** "해당 · 고유번호 … · 함량 … · 예외 …" 줄 → 지정 하나씩 */
export function designationsOf(chem: readonly StatusRow[]): Designation[] {
  return chem
    .filter((r) => r.source === "A" && (HAZ_CATEGORIES as readonly string[]).includes(r.category) && /^해당(?!\s*없음)/.test(r.value))
    .map((r) => {
      const exception = r.value.match(/· 예외 (.+)$/)?.[1]?.trim() ?? "";
      const day = effectiveDayOf(exception);
      const rest = exception.replace(/시행일\s*[:：]?\s*\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/, "").replace(/^[\s,·]+|[\s,·]+$/g, "");
      return {
        category: r.category,
        content: r.value.match(/· 함량 (.+?)(?= · 예외 |$)/)?.[1]?.trim() ?? null,
        exception: rest || null,
        effectiveOn: day,
        notice: r.noticeInfo ?? "",
      };
    });
}

const B_CHEM_LAW = /^화학물질관리법/;

/**
 * 유해화학물질 지정. 공단 분류 목록이 먼저고, MSDS 15번(화학물질관리법 규제)과 다르면 확인 필요.
 * 시행 전인 지정은 MSDS 에 아직 없는 것이 당연하므로 다르다고 보지 않는다.
 */
export function designationStatus(chem: readonly StatusRow[], today: string, failed: FailedSources = NO_FAIL): Judged & { list: Designation[] } {
  const a = chem.filter((r) => r.source === "A");
  const name = "화학물질 정보(한국환경공단)";
  if (a.length === 0) return { ...missing("A", failed, name), list: [] };
  const stale = failed.has("A") || undefined;
  if (a.every((r) => isNoData(r.value))) return { status: "정보 없음", basis: `${name}에 이 CAS 번호가 없습니다.`, list: [], stale };
  const list = designationsOf(chem);
  const msds = chem.filter((r) => r.source === "B" && B_CHEM_LAW.test(r.category));
  const msdsYes = msds.filter((r) => !isNoData(r.value) && r.value !== NOT_APPLICABLE);
  if (list.length === 0) {
    if (msdsYes.length > 0)
      return { status: "확인 필요", basis: `${name}에는 지정이 없는데 MSDS 에는 "${msdsYes[0].value}"로 적혀 있습니다.`, list, stale };
    return { status: "비해당", basis: `${name}의 이 물질 분류 목록에 유해화학물질 지정이 없습니다.`, list, stale };
  }
  const days = list.map((d) => d.effectiveOn);
  const allUpcoming = days.every((d) => d !== null && d > today);
  const upcomingOn = allUpcoming ? [...(days as string[])].sort()[0] : null;
  if (!allUpcoming && msds.length > 0 && msds.every((r) => r.value === NOT_APPLICABLE))
    return { status: "확인 필요", basis: `${name}에는 지정돼 있는데 MSDS 화학물질관리법 칸은 "해당없음"입니다.`, list, stale };
  const conditional = list.some((d) => d.content !== null || d.exception !== null);
  return {
    status: conditional ? "조건부 해당" : "해당",
    basis: conditional ? "물질은 지정 대상이고, 함량 조건이 있어 제품마다 다릅니다." : `${name}에 지정 물질로 적혀 있습니다.`,
    upcomingOn,
    list,
    stale,
  };
}

// ---- GHS 분류(환경부) ----

/** 환경부 자료에 분류가 없다는 것은 "유해하지 않다"가 아니다. MSDS 에 분류가 있으면 그 사실을 같이 알린다 */
export function ghsStatus(chem: readonly StatusRow[], failed: FailedSources = NO_FAIL): Judged {
  const d = chem.filter((r) => r.source === "D");
  const name = "유독물 GHS(한국환경공단)";
  if (d.length === 0) return missing("D", failed, name);
  const stale = failed.has("D") || undefined;
  if (d.some((r) => r.category.startsWith(GHS_HAZARD_PREFIX))) return { status: "해당", basis: `${name}에 공식 분류가 있습니다.`, stale };
  const other = msdsHazard(chem);
  return {
    status: "정보 없음",
    basis: `${name}에 이 물질의 분류가 없습니다.${other ? " MSDS(안전보건공단)에는 분류가 있습니다." : ""}`,
    stale,
  };
}

/** MSDS 2번 유해성·위험성 분류 글자. 자료없음·빈칸·해당 없음이면 null */
export function msdsHazard(chem: readonly StatusRow[]): string | null {
  const v = chem.find((r) => r.source === "B" && r.category === "유해성·위험성 분류")?.value ?? "";
  return isNoData(v) || v === NOT_APPLICABLE ? null : v;
}

// ---- 소방 위험물(위험물안전관리법) ----

export function fireStatus(chem: readonly StatusRow[], failed: FailedSources = NO_FAIL): Judged {
  const c = chem.find((r) => r.source === "C" && r.category === "위험물안전관리법 품명");
  const b = chem.find((r) => r.source === "B" && r.category === HAZMAT_B_CATEGORY);
  const cYes = c && !isNoData(c.value) ? c.value !== NOT_APPLICABLE : null;
  const bYes = b && !isNoData(b.value) ? b.value !== NOT_APPLICABLE : null;
  const stale = failed.has("C") || undefined;
  // 소방청이 위험물이라고 하면 그대로 해당(MSDS 가 늦게 고쳐진 품목이 있다). 소방청은 아니라는데 MSDS 가 위험물이면 확인 필요
  if (cYes) return { status: "해당", basis: "위험물 정보(소방청)에 품명이 있습니다.", stale };
  if (cYes === false && bYes) return { status: "확인 필요", basis: `소방청은 비위험물인데 MSDS 에는 "${b!.value}"로 적혀 있습니다.`, stale };
  if (cYes === false) return { status: "비해당", basis: "위험물 정보(소방청)에 비위험물로 적혀 있습니다.", stale };
  if (bYes) return { status: "해당", basis: "소방청 자료에는 없고 MSDS(안전보건공단) 기준입니다.", stale };
  if (bYes === false) return { status: "비해당", basis: '소방청 자료에는 없고 MSDS(안전보건공단)에 "해당없음"으로 적혀 있습니다.', stale };
  return missing("C", failed, "위험물 정보(소방청)");
}

// ---- 해상 운송(IMDG) ----

export function seaStatus(chem: readonly StatusRow[], failed: FailedSources = NO_FAIL): Judged {
  const e = chem.filter((r) => r.source === "E");
  const stale = failed.has("E") || undefined;
  if (e.some((r) => r.category === "IMDG 등급" && !isNoData(r.value))) return { status: "해당", basis: "해상 위험물(해양수산부)에 등급이 있습니다.", stale };
  if (e.some((r) => r.value === NOT_FOUND)) return { status: "확인 필요", basis: "UN 번호는 있는데 해양수산부 해상 위험물 목록에서 찾지 못했습니다." };
  if (failed.has("E") || failed.has("C")) return { status: "수집 오류", basis: "UN 번호 조회에 실패해 해상 위험물을 확인하지 못했습니다." };
  // 저장값 "UN 번호 = 해당 없음"은 원본이 빈칸이었다는 뜻(위 설명)
  return { status: "정보 없음", basis: "소방청·MSDS 자료에 UN 번호가 적혀 있지 않아 해상 위험물인지 확인하지 못했습니다." };
}

// ---- 세관장확인(수입 요건) ----

export type CustomsRow = { applies: string };

const NOT_COLLECTED: Judged = { status: "정보 없음", basis: "새로 더했거나 코드를 바꾼 품목이라 아직 세관장확인(관세청)을 조회하지 않았습니다. 다음 확인 뒤에 나옵니다." };

/** 꼭 필요한 수입 요건이 있는지. failed = 이 품목의 세관장확인 조회가 실패했는지, collected = 지금 코드로 한 번이라도 조회했는지 */
export function importStatus(rows: readonly CustomsRow[], failed = false, collected = true): Judged {
  if (!collected && rows.length === 0 && !failed) return NOT_COLLECTED;
  const n = (a: string) => rows.filter((r) => r.applies === a).length;
  const stale = failed || undefined;
  if (n("항상") > 0) return { status: "해당", basis: "세관장확인(관세청)에 늘 필요한 요건이 있습니다.", stale };
  if (n("확인 필요") > 0) return { status: "확인 필요", basis: "세관장확인 요건이 있는데 우리 물질에 해당하는지 자동으로 정하지 못했습니다.", stale };
  if (rows.length === 0 && failed) return { status: "수집 오류", basis: "세관장확인(관세청) 조회에 실패했습니다." };
  if (n("용도에 따라") > 0) return { status: "비해당", basis: "늘 필요한 요건은 없고, 용도에 따라 필요한 요건만 있습니다.", stale };
  if (rows.length > 0) return { status: "비해당", basis: "같은 HS 코드의 다른 물질에 대한 요건만 있습니다.", stale };
  return { status: "비해당", basis: "세관장확인(관세청)에서 이 HS 코드의 요건이 조회되지 않았습니다." };
}

/** 용도에 따라 필요한 수입 요건이 있는지 */
export function byUseStatus(rows: readonly CustomsRow[], failed = false, collected = true): Judged {
  if (!collected && rows.length === 0 && !failed) return NOT_COLLECTED;
  if (rows.some((r) => r.applies === "용도에 따라")) return { status: "조건부 해당", basis: "쓰는 용도에 따라 필요한 요건입니다.", stale: failed || undefined };
  if (rows.length === 0 && failed) return { status: "수집 오류", basis: "세관장확인(관세청) 조회에 실패했습니다." };
  return { status: "비해당", basis: "용도에 따라 필요한 요건이 조회되지 않았습니다.", stale: failed || undefined };
}

/** 품목 목록의 "위험" 점: 하나라도 해당하면 해당, 모두 비해당일 때만 비해당, 그 밖은 확인이 끝나지 않음 */
export function riskOverall(list: readonly Judged[]): "해당" | "비해당" | "확인 안 됨" {
  if (list.some((j) => j.status === "해당" || j.status === "조건부 해당")) return "해당";
  return list.every((j) => j.status === "비해당") ? "비해당" : "확인 안 됨";
}

// ---- 지정 고시 변경 줄: 물질과 제품을 나눠 판단 ----

export type SubstanceProduct = {
  /** 물질이 규제 물질인지 */
  substance: {
    status: "지정 예정" | "해당" | "기준 변경 예정" | "해제 예정" | "지정 해제" | "확인 필요";
    /** 지금 효력이 어떤지 한 줄 */
    text: string;
    upcomingOn: string | null;
  };
  /** 고시에 적힌 조건 원문. 없으면 null */
  condition: string | null;
  /** 우리 제품에 적용되는지: 제품 함량 정보가 없으면 늘 확인 필요 */
  product: { status: "확인 필요" | "비해당"; /** 상세 요약 칸의 짧은 한 줄(온전한 설명은 text) */ short: string; text: string };
};

export type DesignationChangeKind = "지정" | "기준 변경" | "해제";

/** 고시 줄의 물질 쪽 판단. 시행 전이면 "해당"이라고 하지 않는다 */
function substanceOf(kind: DesignationChangeKind, effectiveOn: string | null, today: string): SubstanceProduct["substance"] {
  const p = phaseOf(effectiveOn, today);
  const upcomingOn = p.kind === "before" ? effectiveOn : null;
  if (p.kind === "unknown") return { status: "확인 필요", text: "시행일을 확인하지 못해 지금 효력이 있는지 정하지 않았습니다. 고시 원문의 부칙을 확인해 주세요.", upcomingOn };
  const from = p.kind === "today" ? `오늘(${effectiveOn})부터` : `${effectiveOn}부터`;
  if (kind === "해제")
    return p.kind === "before"
      ? { status: "해제 예정", text: `${from} 해제(D-${p.dDay}). 그 전까지는 지금 지정이 그대로 적용됩니다.`, upcomingOn }
      : { status: "지정 해제", text: `${from} 이 고시의 지정에서 빠졌습니다.`, upcomingOn };
  if (kind === "기준 변경")
    return p.kind === "before"
      ? { status: "기준 변경 예정", text: `${from} 새 기준(D-${p.dDay}). 그 전까지는 지금 기준이 적용됩니다.`, upcomingOn }
      : { status: "해당", text: `${from} 새 기준으로 시행 중입니다.`, upcomingOn };
  return p.kind === "before"
    ? { status: "지정 예정", text: `${from} 시행(D-${p.dDay}). 이 지정은 아직 효력이 없습니다.`, upcomingOn }
    : { status: "해당", text: `${from} 시행 중입니다.`, upcomingOn };
}

/** 부칙 원문에 경과조치·유예가 적혀 있는지(날짜는 뽑지 않고 원문을 그대로 보인다) */
export const hasTransition = (addendum: readonly string[] | null | undefined): boolean => Boolean(addendum?.some((l) => /경과\s*조치|유예|특례|종전의\s*규정/.test(l)));

/** basis = 고시 별표에서 읽은 기준 글자(designation-view.ts designationBasisText) */
export function judgeDesignationChange(basis: string, effectiveOn: string | null, today: string, kind: DesignationChangeKind): SubstanceProduct {
  const substance = substanceOf(kind, effectiveOn, today);
  const condition = basis && hasContentCondition(basis) ? basis : null;
  if (kind === "해제")
    return {
      substance,
      condition,
      product: { status: "확인 필요", short: "다른 규제가 남았는지 확인", text: "이 고시에서 빠졌습니다. 다른 고시·법령의 규제가 남아 있는지는 따로 확인해 주세요." },
    };
  return {
    substance,
    condition,
    product: {
      status: "확인 필요",
      short: condition ? "제품 함량을 기준과 비교" : "고시 원문의 조건 확인",
      text: condition ? "우리 제품의 함량 정보가 없어 적용 여부를 정하지 않았습니다. 제품 시험성적서·MSDS 의 함량과 비교해 주세요." : "제품에 바로 적용되는지는 고시 원문의 조건을 확인해 주세요.",
    },
  };
}
