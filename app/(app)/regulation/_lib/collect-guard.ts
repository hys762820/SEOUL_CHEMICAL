// 허위 변경 알림 막기(2026-12-12, 정확성 1.5단계). 값 비교 전에 쓰는 순수 함수. DB·요청 없음.
// 1. sameText: 공백·줄바꿈·전각 글자처럼 뜻이 같은 표기 차이는 바뀐 것으로 보지 않는다. 낱말·숫자·문장부호가 다르면 바뀐 것이다(무시하지 않음).
// 2. guardBlanks: 조회는 성공했는데 어제까지 있던 값이 비어 온 경우(통째로 빔, 칸 하나가 빔, 같은 고시인데 함량만 빠짐).
//    공식 자료가 정말 지운 것인지 응답이 덜 온 것인지 알 수 없으므로 삭제·비해당으로 바꾸지 않고 지난 값을 지키며 "실패"로 남긴다.
//    3일 이어지면 화면 팝업·메일의 "오래 불러오지 못한 출처"에 나와 사람이 확인한다(조용히 묻히지 않음).

import type { ChemSource } from "./chem-baseline";
import type { Fact } from "./regulation-check";

// 화면·기준표 글자와 같아야 한다(chem-baseline.ts). 서로 불러오면 실행 파일에서 고리가 생겨 글자로 둔다
const NOT_APPLICABLE = "해당 없음";
const NOT_FOUND = "검색 결과 없음";
const NO_DATA = "자료없음";
/** 그 출처에 분류가 하나도 없을 때 만드는 자리 줄 */
const PLACEHOLDER = new Set(["물질분류", "법적 규제현황", "GHS 분류"]);

/** 비교용 글자: 전각→반각, 보이지 않는 글자 없앰, 공백은 숫자 사이에만 하나 남김("1 0" ≠ "10"). 위첨자(10²)는 건드리지 않는다 */
export function normText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[​-‍﻿­]/g, "")
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/㎏/g, "kg")
    .replace(/㎎/g, "mg")
    .replace(/[ㆍ․‧・]/g, "·")
    .replace(/(\d)\s+(?=\d)/g, "$1\u0001")
    .replace(/\s+/g, "")
    .replace(/\u0001/g, " ");
}
export const sameText = (a: string, b: string): boolean => a === b || normText(a) === normText(b);

export type HeldFailure = { no: number; nameKo: string; cas: string; source: ChemSource; error: string };
type OldFact = Fact & { isActive: boolean };

const isReal = (f: Fact): boolean => {
  const v = f.compare.value ?? "";
  if (v === "" || v === NOT_FOUND || v === NO_DATA) return false;
  return !(v === NOT_APPLICABLE && (PLACEHOLDER.has(f.row.category) || f.row.category === "UN 번호"));
};
const contentOf = (v: string) => v.match(/· 함량 (.+?)(?= · 예외 |$)/)?.[1] ?? null;
const numberOf = (v: string) => v.match(/· 고유번호 (\S+)/)?.[1] ?? "";

/**
 * 비어 온 값 지키기. blanks = 원본 칸이 비어 있던 자리("CAS|출처|분류", chem-baseline.ts ChemBaseline.blanks).
 * 돌려주는 값: facts = 비교에 쓸 새 줄(지킨 자리는 뺌), held = 삭제로 보지 않을 지난 줄의 key, failures = 실행 기록에 남길 실패.
 */
export function guardBlanks(existing: readonly OldFact[], fresh: readonly Fact[], blanks: ReadonlySet<string>): { facts: Fact[]; held: Set<string>; failures: HeldFailure[] } {
  const group = (f: Fact) => `${f.keyValue}|${f.source}`;
  const old = new Map<string, OldFact[]>();
  for (const f of existing) if (f.isActive && f.source !== "F" && f.source !== "customs") old.set(group(f), [...(old.get(group(f)) ?? []), f]);
  const now = new Map<string, Fact[]>();
  for (const f of fresh) now.set(group(f), [...(now.get(group(f)) ?? []), f]);

  const held = new Set<string>();
  const dropGroups = new Set<string>();
  const dropRows = new Set<Fact>();
  const why = new Map<string, { f: Fact; text: string }>();
  const holdGroup = (g: string, rows: OldFact[], text: string) => {
    dropGroups.add(g);
    for (const r of rows) held.add(r.key);
    if (rows[0]) why.set(g, { f: rows[0], text });
  };

  for (const [g, rows] of old) {
    const news = now.get(g);
    if (!news) continue; // 조회 실패이거나 그날 묻지 않음(부르는 쪽이 따로 처리)
    const isBlank = (f: Fact) => blanks.has(`${f.keyValue}|${f.source}|${f.row.category}`);
    if (rows.some(isReal) && news.every((f) => isBlank(f) || !isReal(f))) {
      holdGroup(g, rows, "조회는 됐지만 결과가 비어 있음(지난 값을 그대로 둠)");
      continue;
    }
    const byCategory = new Map(news.map((f) => [normText(f.row.category), f]));
    const lost: string[] = [];
    for (const r of rows) {
      if (!isReal(r)) continue;
      const f = byCategory.get(normText(r.row.category));
      const blank = blanks.has(g + "|" + r.row.category) && (!f || isBlank(f));
      // 같은 고시·같은 고유번호인데 함량 글자만 사라짐: 조건이 없어진 것이 아니라 칸이 빠진 것으로 본다(고시가 바뀌면 진짜 변경)
      const contentLost =
        f != null && r.source === "A" && contentOf(r.compare.value) !== null && contentOf(f.compare.value) === null &&
        numberOf(r.compare.value) === numberOf(f.compare.value) && sameText(r.compare.notice_info ?? "", f.compare.notice_info ?? "");
      if (!blank && !contentLost) continue;
      held.add(r.key);
      if (f) dropRows.add(f);
      lost.push(r.row.category);
    }
    // 칸이 모두 비어 자리 줄("법적 규제현황: 해당 없음")이 새로 생긴 것은 추가로 보지 않는다
    if (lost.length) for (const f of news) if (PLACEHOLDER.has(f.row.category) && f.compare.value === NOT_APPLICABLE) dropRows.add(f);
    if (lost.length) why.set(g, { f: rows[0], text: `일부 칸이 비어 옴(${[...new Set(lost)].slice(0, 3).join(", ")}, 지난 값을 그대로 둠)` });
  }

  // 소방청 UN 번호가 비어 오면 해상 위험물(E)은 물을 수 없다 → E 도 지난 값을 지킨다(거짓 "해상 위험물 해제" 막기)
  for (const [g, { f }] of [...why]) {
    if (f.source !== "C") continue;
    const un = (old.get(g) ?? []).find((r) => r.row.category === "UN 번호");
    if (!un || !held.has(un.key) || !isReal(un)) continue;
    const e = `${f.keyValue}|E`;
    const rows = old.get(e);
    if (rows?.length) holdGroup(e, rows, "소방청 UN 번호가 비어 와 확인하지 못함(지난 값을 그대로 둠)");
  }

  return {
    facts: fresh.filter((f) => !dropGroups.has(group(f)) && !dropRows.has(f)),
    held,
    failures: [...why.values()].map(({ f, text }) => ({ no: f.itemNo ?? 0, nameKo: f.nameKo ?? "", cas: f.keyValue, source: f.source as ChemSource, error: text })),
  };
}

/** 세관장확인: 어제까지 여러 코드에 요건이 있었는데 오늘 성공 응답이 전부 비었으면 폐지가 아니라 응답 이상으로 본다 */
export function customsAllBlank(existing: readonly OldFact[], fresh: readonly Fact[]): boolean {
  return fresh.length === 0 && new Set(existing.filter((f) => f.isActive).map((f) => f.keyValue)).size >= 3;
}
