// 매점매석·긴급수급조정 고시 감시(2026-12-09, 84단계) 화면·메일이 같이 쓰는 이름과 글자. 서버·브라우저 어디서나 쓸 수 있다(DB 없음). 받기·비교는 supply-watch.ts.

export const SUPPLY_RUN_SOURCE = "regulation-supply";
/** 새 고시를 잡는 제목 낱말(국가법령정보 행정규칙 현행 검색) */
export const SUPPLY_KEYWORDS = ["매점매석", "긴급수급조정"] as const;
/** 변경 내역 줄 field: 키워드로 처음 본 고시 / 감시 고시 별표의 우리 품목 추가·해제 */
export const SUPPLY_NEW_FIELD = "새 고시(매점매석·긴급수급조정)";
export const SUPPLY_ANNEX_FIELD = "매점매석·긴급수급조정 대상(별표)";
export const isSupplyField = (f: string) => {
  const x = f.replace(/^\[과거 이력\] /, "");
  return x === SUPPLY_NEW_FIELD || x === SUPPLY_ANNEX_FIELD;
};

/** 감시 중인 매점매석 고시(law-watch.ts lawKey)와 우리 품목. 새로 잡힌 고시의 품목은 상태(items)에 */
export const SUPPLY_WATCHED: readonly { lawKey: string; name: string; items: number[] }[] = [
  { lawKey: "98059", name: "석유화학제품 원료등의 매점매석 금지 및 긴급수급조정에 관한 규정", items: [] },
  { lawKey: "96549", name: "촉매제(요소수) 및 그 원료인 요소 매점매석행위 금지 등에 관한 고시", items: [2] },
];
/** 2026-12-09 확인한 적용시한(부칙). 상태가 아직 없을 때 쓴다 */
const CHECKED_ENDS: Readonly<Record<string, string>> = { "96549": "2026-10-31", "98059": "2027-01-27" };

/** 실행 기록 note 에 남기는 상태: 본 적 있는 고시 ID(현행·연혁, 첫날 기준) + 고시별 적용시한·품목 */
export type SupplyState = {
  knownIds: string[];
  rules: Record<string, { name: string; versionNo: string; endsOn: string | null; items: number[] }>;
};
const PREFIX = "매점매석 고시 ";
export const supplyStateNote = (s: SupplyState) => `${PREFIX}${JSON.stringify(s)}`;
export function parseSupplyNote(note: string | null | undefined): SupplyState | null {
  const i = (note ?? "").indexOf(PREFIX);
  if (i < 0) return null;
  try {
    const s = JSON.parse((note ?? "").slice(i + PREFIX.length)) as SupplyState;
    return Array.isArray(s.knownIds) && s.rules ? s : null;
  } catch {
    return null;
  }
}

export function supplyEndOf(state: SupplyState | null, lawKey: string): string | null {
  return state?.rules[lawKey]?.endsOn ?? CHECKED_ENDS[lawKey] ?? null;
}

/** "적용 끝남(2026-10-31)" / "2027-01-27까지 적용". 적용시한을 모르면 null */
export function supplyEndText(state: SupplyState | null, lawKey: string, today: string): string | null {
  const e = supplyEndOf(state, lawKey);
  if (!e) return null;
  return e < today ? `적용 끝남(${e})` : `${e}까지 적용`;
}

/** 품목 상세 "수입할 때 필요한 것" 아래 줄들: 이 품목이 걸린 매점매석 고시(끝난 고시는 "적용 끝남", 지금 적용 중으로 보이지 않게) */
export function supplyItemLines(state: SupplyState | null, itemNo: number, today: string): { text: string; ended: boolean }[] {
  const rules = new Map<string, { name: string; items: number[] }>();
  for (const w of SUPPLY_WATCHED) rules.set(w.lawKey, { name: w.name, items: w.items });
  for (const [k, r] of Object.entries(state?.rules ?? {})) rules.set(k, { name: r.name, items: [...new Set([...(rules.get(k)?.items ?? []), ...r.items])] });
  const out: { text: string; ended: boolean }[] = [];
  for (const [k, r] of rules) {
    if (!r.items.includes(itemNo)) continue;
    const e = supplyEndOf(state, k);
    const ended = Boolean(e && e < today);
    out.push({ text: `매점매석 금지 고시 「${r.name}」: ${ended ? `적용 끝남(${e})` : e ? `${e}까지 적용 중` : "적용 중(적용시한 원문 확인)"}`, ended });
  }
  return out;
}
