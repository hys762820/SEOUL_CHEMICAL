// 전략물자수출입고시 별표 비교(2026-12-09, 82단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB·파일 없음). 읽기·비교는 strategic-goods.ts.

export const STRATEGIC_RULE = "전략물자수출입고시";
/** 변경 내역 줄 field(추가 = 별표에 새로 나옴, 삭제 = 빠짐, 값 변경 = 해당↔조건부) */
export const STRATEGIC_FIELD = "전략물자 해당(전략물자수출입고시 별표)";
export const isStrategicField = (field: string) => field.replace(/^\[과거 이력\] /, "") === STRATEGIC_FIELD;
/** 별표를 못 읽었을 때 "고시 개정" 줄 둘째 줄과 상세 안내(law-note.ts 가 둘째 줄로 알아본다) */
export const STRATEGIC_OPEN_FAIL_NOTE = "별표를 자동으로 확인하지 못했어요. 원문에서 우리 품목을 확인해 주세요.";

export type StrategicAnnex = "별표 2" | "별표 2의2" | "별표 3";
/** 해당 = 통제 목록에 나옴(수출할 때 허가 대상), 조건부 = 주석(통제 제외 조건 등)에만 나옴 → 확인 필요 */
export type StrategicStatus = "해당" | "조건부";
export type StrategicHit = { no: number; nameKo: string; annex: StrategicAnnex; ctrl: string; status: StrategicStatus; via: string; evidence: string };

/** 별표 1(색인)을 못 읽어 별표 2 통제번호를 모를 때 통제번호 자리 글자 */
export const CTRL_UNKNOWN = "번호 확인 못 함 · 원문 확인";

/** 마지막으로 읽은 별표 결과(실행 기록 collection_runs 출처 STRATEGIC_RUN_SOURCE 의 note 에 JSON 으로, migration 없음) */
export const STRATEGIC_RUN_SOURCE = "regulation-strategic";
export type StrategicState = {
  versionNo: string; // 발령번호 "2026-101"
  promulgatedOn: string | null;
  hits: Omit<StrategicHit, "evidence">[];
  unreadable: string[]; // 못 읽은 별표(2·2의2·3). 있으면 화면은 수동 값 + 원문 확인
  indexMissing: boolean; // 별표 1(색인)을 못 읽음(별표 2 통제번호 = CTRL_UNKNOWN)
};
const STATE_PREFIX = "별표 결과 ";
export const stateNote = (s: StrategicState) => `${STATE_PREFIX}${JSON.stringify(s)}`;
export function parseStateNote(note: string | null | undefined): StrategicState | null {
  const i = (note ?? "").indexOf(STATE_PREFIX);
  if (i < 0) return null;
  try {
    const s = JSON.parse((note ?? "").slice(i + STATE_PREFIX.length)) as StrategicState;
    return Array.isArray(s.hits) ? s : null;
  } catch {
    return null;
  }
}

/** 11/26 수동 확인 값(제38차 제2026-101호). 별표를 아직 읽지 않았거나 못 읽은 판이면 이 값을 보여 준다 */
export const STRATEGIC_MANUAL: Readonly<Record<number, string>> = {
  18: "별표 3 ML8 · 조건부(주석): 주1 f항 '통제 제외'에 이름이 나옴 — 에너지 물질과 섞이지 않으면 비해당(2026-11-26 수동 확인)",
};

/** 품목 상세 한 줄(없으면 null). note = 원문 확인 안내 */
export function strategicItemLine(state: StrategicState | null, itemNo: number): { text: string; note: string | null } | null {
  if (state && state.unreadable.length === 0) {
    const hs = state.hits.filter((h) => h.no === itemNo);
    if (!hs.length) return null;
    const parts = hs.map((h) => `${h.annex} ${h.ctrl} · ${h.status === "조건부" ? "조건부(주석): 확인 필요" : "해당: 수출할 때 허가 대상"}`);
    return { text: `수출할 때 전략물자 ${parts.join(" / ")} (제${state.versionNo}호 별표 기준)`, note: hs.some((h) => h.ctrl === CTRL_UNKNOWN) ? STRATEGIC_OPEN_FAIL_NOTE : null };
  }
  const manual = STRATEGIC_MANUAL[itemNo];
  if (!manual) return null; // 못 읽은 판의 원문 확인 안내는 변경 내역 "고시 개정" 줄에 붙는다(28종 모두에 띄우지 않음)
  return { text: `수출할 때 전략물자 ${manual}`, note: state ? STRATEGIC_OPEN_FAIL_NOTE : null };
}

/** "18. 질산칼륨 — 별표 3 ML8 · 조건부(주석) · CAS" */
export function strategicHitText(h: Pick<StrategicHit, "no" | "nameKo" | "annex" | "ctrl" | "status" | "via">): string {
  return `${h.no}. ${h.nameKo} — ${h.annex} ${h.ctrl} · ${h.status === "조건부" ? "조건부(주석)" : "해당"} · ${h.via}`;
}
