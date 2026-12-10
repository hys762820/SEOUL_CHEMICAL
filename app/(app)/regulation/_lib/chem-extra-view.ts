// 품목 상세의 유독물 GHS(D)·해상 위험물(E) 줄 글자(2026-12-05, 42단계). 화면만 쓴다. 저장된 줄(regulation_chem_facts)에서 만든다.
// API 가 준 물질 이름은 저장하지 않으므로 화면에도 나오지 않는다(이름은 늘 우리 품목 이름: 상세 제목).

import { GHS_HAZARD_PREFIX, NOT_FOUND } from "./chem-baseline";
import type { ChemSource } from "./chem-baseline";

type ChemRow = { source: ChemSource; category: string; value: string; noticeInfo: string };

/** GHS 그림문자 코드 → 쉬운 이름 */
const PICTOGRAM_NAME: Record<string, string> = {
  GHS01: "폭발성",
  GHS02: "인화성",
  GHS03: "산화성",
  GHS04: "고압가스",
  GHS05: "부식성",
  GHS06: "급성 독성",
  GHS07: "유해·자극",
  GHS08: "건강 유해성",
  GHS09: "수생 환경 유해성",
};

export type GhsView = {
  /** 첫 줄: "신호어 위험 · 그림문자 부식성, 유해·자극 · M계수 10" */
  headline: string;
  /** 펼치면 보이는 분류: [항목, "구분 1B (H314)"] */
  hazards: [string, string][];
};

/** 분류가 있는 품목만. 분류가 없거나(해당 없음) 저장된 줄이 없으면 null(줄을 보이지 않는다). */
export function ghsView(chem: ChemRow[]): GhsView | null {
  const rows = chem.filter((r) => r.source === "D");
  const hazards = rows
    .filter((r) => r.category.startsWith(GHS_HAZARD_PREFIX))
    .map((r): [string, string] => [r.category.slice(GHS_HAZARD_PREFIX.length), r.value]);
  if (hazards.length === 0) return null;
  const val = (c: string) => rows.find((r) => r.category === c)?.value ?? "";
  const signal = val("신호어");
  const pictos = val("그림문자")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((c) => PICTOGRAM_NAME[c] ?? c);
  const m = val("M계수");
  const parts = [signal && `신호어 ${signal}`, pictos.length > 0 && `그림문자 ${pictos.join(", ")}`, m && `M계수 ${m}`].filter(Boolean);
  return { headline: parts.join(" · ") || "공식 GHS 분류 있음", hazards };
}

/** 종류 "8 - 부식성 물질(Corrosive substances)" → "부식성 물질"(영어 괄호와 앞 숫자를 뗀다) */
function kindKo(v: string): string {
  return v
    .split(" / ")
    .map((x) => x.replace(/^\s*[\d.]+\s*-\s*/, "").replace(/\(.*$/, "").trim())
    .filter(Boolean)
    .join(", ");
}

/**
 * 해상 운송 한 줄: "해상 운송(IMDG): 등급 8(부식성 물질) · 포장등급 II · 비상조치 F-A, S-B".
 * 5.1 은 "등급 5.1(산화성 물질 및 유기과산화물)"(종류는 API 가 묶음 이름으로 준다).
 * 부위험성이 P 면 "해양오염물질"을 붙인다. 저장된 줄이 없거나(UN 번호 없음) 찾지 못했으면 null.
 */
export function imdgLine(chem: ChemRow[]): string | null {
  const rows = chem.filter((r) => r.source === "E");
  if (rows.length === 0 || rows.every((r) => r.value === NOT_FOUND)) return null;
  const val = (c: string) => rows.find((r) => r.category === c)?.value ?? "";
  const sub = val("부위험성")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const kind = kindKo(val("종류"));
  const parts = [
    val("IMDG 등급") && `등급 ${val("IMDG 등급")}${kind ? `(${kind})` : ""}`,
    ...sub.filter((s) => s !== "P").map((s) => `부위험성 ${s}`),
    val("포장등급") && `포장등급 ${val("포장등급")}`,
    val("비상조치(EmS)") && `비상조치 ${val("비상조치(EmS)")}`,
    sub.includes("P") && "해양오염물질",
    // 49단계: 소방청 자료에 없는 품목은 MSDS UN 번호로 찾았다(notice_info "UN 2693 (MSDS)")
    rows.some((r) => r.category === "IMDG 등급" && (r.noticeInfo ?? "").includes("MSDS")) && "UN 번호는 MSDS 기준",
  ].filter(Boolean);
  return parts.length ? `해상 운송(IMDG): ${parts.join(" · ")}` : null;
}

/** 식품첨가물 기준(F, 2026-12-08 60단계): 품목 상세 칸. 시험 항목(앞머리 "식품첨가물 기준 > " 뺌) → 기준값. 공전 이름(notice_info). 없으면 null */
export function foodSpecView(chem: ChemRow[]): { names: string; rows: [string, string][] } | null {
  const f = chem.filter((r) => r.source === "F");
  if (!f.length) return null;
  // 더 건 공전 이름의 줄은 category 가 "식품첨가물 기준 > 수산화나트륨액 > 함량"처럼 공전 이름으로 시작한다(food-additive.ts foodFactRows) → 첫 공전 이름 줄 뒤에
  const isExtra = (r: ChemRow) => Boolean(r.noticeInfo) && r.category.startsWith(`식품첨가물 기준 > ${r.noticeInfo} > `);
  // 공전 이름마다 "함량" 줄을 맨 위에(2026-12-08, 담당자 요청), 나머지는 가나다순
  const testOf = (r: ChemRow) => (isExtra(r) ? r.category.slice(`식품첨가물 기준 > ${r.noticeInfo} > `.length) : r.category.replace(/^식품첨가물 기준 > /, ""));
  const isContent = (test: string) => test === "함량" || test.startsWith("함량 > ");
  const rows = f
    .map((r) => ({ extra: isExtra(r), content: isContent(testOf(r)), name: r.category.replace(/^식품첨가물 기준 > /, ""), value: r.value }))
    .sort((a, b) => Number(a.extra) - Number(b.extra) || Number(b.content) - Number(a.content) || a.name.localeCompare(b.name, "ko"));
  const main = f.filter((r) => !isExtra(r)).map((r) => r.noticeInfo);
  const more = f.filter(isExtra).map((r) => r.noticeInfo);
  return {
    names: [...new Set([...main, ...more].filter(Boolean))].join("·"),
    rows: rows.map((r) => [r.name, r.value] as [string, string]),
  };
}
