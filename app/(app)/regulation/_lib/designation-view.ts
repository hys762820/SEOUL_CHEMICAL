// 유해화학물질 지정 고시(2026-12-07, 50단계 3) 줄을 알아보는 작은 함수들. DB·파일 읽기 없음(화면·메일·서버가 같이 쓴다).
// 목록 읽기·비교는 chem-designation.ts.

/** 고시 정식 이름 → 짧은 이름 */
export const DESIGNATION_SHORT: Readonly<Record<string, string>> = {
  "인체급성유해성물질, 인체만성유해성물질 및 생태유해성물질의 지정고시": "인체등유해성물질",
  "제한물질·금지물질의 지정": "제한물질·금지물질",
  "사고대비물질의 지정": "사고대비물질",
};

export const DESIGNATION_FIELD = { add: "유해화학물질 지정", remove: "유해화학물질 지정 해제" } as const;
const HISTORY_PREFIX = "[과거 이력] ";

export function isDesignationField(field: string): boolean {
  const f = field.startsWith(HISTORY_PREFIX) ? field.slice(HISTORY_PREFIX.length) : field;
  return f === DESIGNATION_FIELD.add || f === DESIGNATION_FIELD.remove;
}

/** 짧은 이름(인체등유해성물질 등). 모르면 고시 이름 */
export function designationShort(name: string | null): string {
  return (name && DESIGNATION_SHORT[name]) ?? name ?? "";
}

/** 변경 내역 값에서 판 번호·발령일("제2026-16호, 2026-09-18 발령") */
export function designationVersionOf(value: string | null): { no: string; promulgatedOn: string } | null {
  const m = /제([\d-]+)호, (\d{4}-\d{2}-\d{2}) 발령/.exec(value ?? "");
  return m ? { no: m[1], promulgatedOn: m[2] } : null;
}
