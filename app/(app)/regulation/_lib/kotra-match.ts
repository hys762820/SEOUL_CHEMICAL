// KOTRA 동향(참고, 중국·일본) 고르기 규칙(2026-12-04, 32·33단계 담당자 결정). 서버·실행 파일에서만 쓴다. 나라는 source 값으로만 나눈다.
//
// - 제목 + 요약(요약이 비면 제목만)에서 공백을 모두 지운 글자로 단어를 맞춘다(HTML 글자는 어댑터가 이미 풀었다).
// - 넣는 단어: 두 나라 같이(KOTRA_WORDS) + 나라마다 더하는 단어(KOTRA_EXTRA_WORDS, 일본 33단계). "관세" 단독은 쓰지 않는다.
// - "제재"는 공백을 지운 글자에서 "경제재정"의 일부로만 나오면 아니다(33단계, "경제재정 운영방침"이 걸렸음).
// - 관세부과·관세인상·상호관세·제재로만 걸렸고 제목에 미국·對美·대미·美·미중·트럼프 중 하나가 있으면 뺀다(미중 관세 공방 소식).
//   수출통제·이중용도·수출관리로 걸린 글은 남긴다(다른 단어와 같이 걸리면 빼지 않는다).
// - 품목 한글 이름(기본 28종 nameKo + 추가 품목 + 감시 고시에서 사람이 확인한 이름 ruleItemNames)이 직접 나오면 그 품목을 붙인다.
//   두 글자 이하 이름("요소", "인산")은 앞이나 뒤에 다른 한글이 바로 붙으면 아니다("불안요소", "기술 요소로"). 단 SHORT_NAME_KEEP
//   ("요소수", "요소비료")처럼 품목을 뜻하는 말은 남긴다(33단계). 영문 약자(MAP·DAP·CMC 등)는 앞뒤가 영문·숫자가 아닐 때만.
//   품목 이름은 공백을 지우지 않은 글자에서 찾는다(띄어 쓴 "불안 요소"가 붙지 않게).
//   세 글자 이상 이름은 이름 안 띄어쓰기는 무시하되, 바로 앞에 한글이 붙으면 아니다(70단계, "니트로글리세린" 속 "글리세린").
//   단 앞에 붙어도 품목을 뜻하는 꾸밈말(NAME_PREFIX_KEEP: 고체·액체·액상·정제·공업용·식품용·농업용)이면 건다("고체수산화나트륨").
//   이 꾸밈말 규칙은 두 글자 이하 이름에도 같이 쓴다("공업용요소").
// - 품목 이름만 걸려도 넣는다. 품목이 없으면 관련 품목 "-"(참고, 카드·메일에 넣지 않음).
// - (2026-12-07, 50단계 2 담당자 결정) 중국: 새 단어 수출제한·수출중단·수출검사·수출쿼터(KOTRA_ITEM_ONLY_WORDS)는
//   우리 품목 이름(지금 품목 목록 전체)이 같은 글에 있을 때만 남긴다. 이 단어들로만 걸리고 품목이 없는 글은 남기지 않는다.
//   기존 수출통제 계열(수출통제·수출관리·이중용도·수출허가·수출금지·两用物项·出口管制)은 예전처럼 단독으로도 남긴다.

import type { KotraSource } from "../_adapters/overseas/kotra";
import type { ListItem } from "./item-list";
import { ruleItemNames } from "./law-items";

export const KOTRA_WORDS: readonly string[] = [
  "수출통제", "수출관리", "이중용도", "관세법", "통상법규", "통상정책", "제재", "금수", "수출허가", "수출금지",
  "관세부과", "관세인상", "상호관세", "반덤핑", "화학품", "위험화학품", "전구물질", "易制毒", "两用物项", "出口管制",
  "통관", "수입규제", "수출입관리",
];

/** 나라마다 더하는 단어(공백 없이 적는다). 일본: 2026-12-04 66건에서 모두 0건이었지만 법령 이름이라 넣음("독물"·"극물" 단독, "외국환", "비료"는 넣지 않음) */
export const KOTRA_EXTRA_WORDS: Readonly<Partial<Record<KotraSource, readonly string[]>>> = {
  "kr-kotra-jp": ["외환법", "수출무역관리령", "안전보장무역", "화심법", "독물및극물", "노동안전위생법", "식품위생법"],
  // 중국(2026-12-07, 50단계 2): 요소 수출 검사 강화 같은 소식. 품목 이름이 같이 있을 때만(KOTRA_ITEM_ONLY_WORDS)
  "kr-kotra-cn": ["수출제한", "수출중단", "수출검사", "수출쿼터"],
};

/** 품목 이름이 같은 글에 있을 때만 남기는 단어(나라마다). 이 단어로만 걸린 글은 남기지 않는다 */
export const KOTRA_ITEM_ONLY_WORDS: Readonly<Partial<Record<KotraSource, readonly string[]>>> = {
  "kr-kotra-cn": ["수출제한", "수출중단", "수출검사", "수출쿼터"],
};

/** 공백을 지운 글자에서 이 말의 일부로만 나오면 그 단어로 세지 않는다 */
const WORD_NOT_IN: Readonly<Record<string, RegExp>> = { 제재: /경제재정/g };

/** 두 글자 이하 품목 이름 뒤에 붙어도 품목을 뜻하는 말 */
const SHORT_NAME_KEEP: Readonly<Record<string, readonly string[]>> = { 요소: ["수", "비료"] };

/** 이 단어로만 걸렸고 제목이 미국 관련이면 뺀다 */
const US_ONLY_WORDS = new Set(["관세부과", "관세인상", "상호관세", "제재"]);
const US_TITLE = /미국|對美|대미|美|미중|트럼프/;

export type KotraName = { no: number; name: string };

/** 품목 한글 이름들(번호마다 nameKo + 고시에서 확인한 이름, 겹치면 하나) */
export function kotraItemNames(items: Pick<ListItem, "no" | "nameKo">[]): KotraName[] {
  const rule = ruleItemNames();
  const out: KotraName[] = [];
  for (const it of items) {
    for (const name of new Set([it.nameKo, ...(rule.get(it.no) ?? [])])) if (name.trim()) out.push({ no: it.no, name: name.trim() });
  }
  return out;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 품목 이름 앞에 바로 붙어도 품목을 뜻하는 꾸밈말(70단계): "고체수산화나트륨", "공업용요소" */
const NAME_PREFIX_KEEP: readonly string[] = ["고체", "액체", "액상", "정제", "공업용", "식품용", "농업용"];
/** 이름 바로 앞: 한글이 아니거나, 꾸밈말로 끝남 */
const BEFORE_OK = `(?:(?<![가-힣])|(?<=${NAME_PREFIX_KEEP.map(esc).join("|")}))`;

/** 품목 이름이 글에 있는지(위 규칙) */
export function kotraNameHit(text: string, name: string): boolean {
  if (/^[A-Za-z0-9-]+$/.test(name)) return new RegExp(`(?<![A-Za-z0-9])${esc(name)}(?![A-Za-z0-9])`).test(text);
  if ([...name].length <= 2) {
    const keep = (SHORT_NAME_KEEP[name] ?? []).map(esc).join("|");
    const after = keep ? `(?:(?![가-힣])|(?=${keep}))` : "(?![가-힣])";
    return new RegExp(`${BEFORE_OK}${esc(name)}${after}`).test(text);
  }
  // 세 글자 이상(2026-12-08, 70단계): 이름 안 띄어쓰기는 무시하되, 앞에 한글이 바로 붙으면 다른 말의 일부("니트로글리세린" 속 "글리세린")
  const flexible = [...name.replace(/\s+/g, "")].map(esc).join("\\s*");
  return new RegExp(`${BEFORE_OK}${flexible}`).test(text);
}

export type KotraDecision = { kept: boolean; itemNos: number[]; words: string[]; names: string[]; why: string };

export function kotraMatch(source: KotraSource, title: string, summary: string | null, names: KotraName[]): KotraDecision {
  const text = summary?.trim() ? `${title}\n${summary}` : title;
  const compact = text.replace(/\s+/g, "");
  const words = [...KOTRA_WORDS, ...(KOTRA_EXTRA_WORDS[source] ?? [])].filter((w) => {
    const not = WORD_NOT_IN[w];
    return (not ? compact.replace(not, "") : compact).includes(w);
  });
  // "위험화학품"이 걸리면 그 안의 "화학품"은 따로 세지 않는다(같은 말)
  const shown = words.filter((w) => !(w === "화학품" && words.includes("위험화학품")));
  const hitNames = names.filter((n) => kotraNameHit(text, n.name));
  const itemNos = [...new Set(hitNames.map((n) => n.no))].sort((a, b) => a - b);
  const nameList = [...new Set(hitNames.map((n) => n.name))];
  if (itemNos.length) return { kept: true, itemNos, words: shown, names: nameList, why: `품목 ${nameList.join(", ")}` };
  if (!shown.length) return { kept: false, itemNos: [], words: [], names: [], why: "걸린 단어 없음" };
  const itemOnly = KOTRA_ITEM_ONLY_WORDS[source] ?? [];
  if (itemOnly.length && shown.every((w) => itemOnly.includes(w))) {
    return { kept: false, itemNos: [], words: shown, names: [], why: `수출 제한 단어만, 우리 품목 없음(${shown.join(", ")})` };
  }
  if (shown.every((w) => US_ONLY_WORDS.has(w)) && US_TITLE.test(title)) {
    return { kept: false, itemNos: [], words: shown, names: [], why: `미국 관련 관세·제재만(${shown.join(", ")})` };
  }
  return { kept: true, itemNos: [], words: shown, names: [], why: shown.join(", ") };
}
