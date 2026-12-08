// 규제 화면 검색창(2026-12-08, 61단계): 검색 규칙 하나. 목록 읽기(서버)와 목록 줄의 굵게 표시(서버 컴포넌트)가 같이 쓴다.
// - 검색어(?q=)를 띄어쓰기로 나눈 단어가 모두 들어 있는 줄만(AND). 대소문자 무시.
// - 비교할 때 공백·가운뎃점(·ㆍ)·괄호·점·하이픈·쉼표 등을 모두 빼고 본다. 그래서 "3102.10" = "310210", "7722-64-7" = "7722647",
//   "식품의기준" = "식품의 기준" 이 같다.
// - 어떤 글자를 찾는지는 목록마다 정한다(_components/search-text.ts). 이 파일은 규칙과 품목 이름(별칭·CAS·HS)만.
// DB 는 읽지 않는다.

import { itemOverseasTerms } from "./overseas-names";
import type { OverseasLang } from "./overseas-names";
import { ruleItemNames } from "./law-items";
import type { ListItem } from "./item-list";

/** 비교에서 빼는 글자: 공백, 가운뎃점, 괄호, 점, 하이픈·대시, 쉼표, 따옴표, 슬래시 */
const IGNORE = /[\s·ㆍ•‧()[\]{}<>「」『』〈〉《》【】（）.\-‐‑‒–—―,，、'"‘’“”/]/u;

/** 한 글자를 비교용으로(무시하는 글자면 빈 글자). 영어 대소문자 무시 */
function foldChar(ch: string): string {
  return IGNORE.test(ch) ? "" : ch.toLowerCase();
}

/** 글자 전체를 비교용으로 */
export function foldText(s: string): string {
  let out = "";
  for (const ch of s) out += foldChar(ch);
  return out;
}

/** 검색어 → 비교용 단어들(빈 단어·겹친 단어 뺌). 단어가 없으면 [] = 검색 없음 */
export function searchTerms(q: string | null | undefined): string[] {
  const words = (q ?? "")
    .split(/\s+/)
    .map(foldText)
    .filter(Boolean);
  return [...new Set(words)];
}

/** 줄의 글자들(여러 칸) → 비교용 한 덩어리. 칸 사이를 넘어 맞지 않게 칸마다 따로 둔다 */
export type SearchHaystack = string[];
export function haystackOf(parts: readonly (string | null | undefined | false)[]): SearchHaystack {
  return parts.filter((p): p is string => typeof p === "string" && p.length > 0).map(foldText).filter(Boolean);
}

/**
 * 같은 뜻 말 묶음(2026-12-08, 61단계 뒤 추가). 검색어 단어 하나가 묶음 안 말과 같으면(비교용 글자로) 묶음 안 아무 말이 들어 있어도 걸린 것으로 본다.
 * 단어마다 따로 본다(AND 규칙 그대로). 품목 이름(가성소다 = 수산화나트륨, 소다회 = 탄산나트륨 등)은 품목 다른 이름(itemSearchWords)으로 이미 걸려서 넣지 않는다.
 */
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["반덤핑", "덤핑방지", "anti-dumping"],
  ["상계관세", "countervailing"],
  ["세이프가드", "긴급수입제한", "safeguard"],
];
const SYNONYMS = new Map<string, string[]>();
for (const g of SYNONYM_GROUPS) {
  const folded = g.map(foldText);
  for (const w of folded) SYNONYMS.set(w, folded);
}

/** 검색 단어 하나 → 찾을 말들(같은 뜻 말 묶음이면 묶음 전체, 아니면 그 단어 하나) */
export function termAlternatives(term: string): readonly string[] {
  return SYNONYMS.get(term) ?? [term];
}

/** 모든 단어가(어느 칸에든) 들어 있으면 true. 단어는 같은 뜻 말 중 하나만 있어도 된다. 단어가 없으면 늘 true */
export function matchesAll(hay: SearchHaystack, terms: readonly string[]): boolean {
  return terms.every((t) => termAlternatives(t).some((a) => hay.some((h) => h.includes(a))));
}

/** 굵게 보일 조각: 원문 글자를 걸린 부분(hit)과 아닌 부분으로 나눈다. 단어가 없거나 안 걸리면 한 조각 */
export function highlightSegments(text: string, terms: readonly string[]): { text: string; hit: boolean }[] {
  if (!text || terms.length === 0) return [{ text, hit: false }];
  // 비교용 글자 하나하나가 원문 몇 번째 글자(코드포인트)에서 왔는지
  const chars = [...text];
  let folded = "";
  const from: number[] = [];
  chars.forEach((ch, i) => {
    const f = foldChar(ch);
    for (let k = 0; k < f.length; k++) {
      folded += f[k];
      from.push(i);
    }
  });
  const hit = new Array<boolean>(chars.length).fill(false);
  for (const t of terms.flatMap((x) => termAlternatives(x))) {
    for (let at = folded.indexOf(t); at >= 0; at = folded.indexOf(t, at + 1)) {
      // 걸린 비교용 글자 범위 → 원문 첫 글자 ~ 끝 글자(사이에 낀 무시 글자도 같이 굵게)
      for (let i = from[at]; i <= from[at + t.length - 1]; i++) hit[i] = true;
    }
  }
  const out: { text: string; hit: boolean }[] = [];
  chars.forEach((ch, i) => {
    const last = out[out.length - 1];
    if (last && last.hit === hit[i]) last.text += ch;
    else out.push({ text: ch, hit: hit[i] });
  });
  return out;
}

const NAME_LANGS: OverseasLang[] = ["en", "zh", "ja", "vi"];

/**
 * 품목 하나가 검색에 쓰는 글자: 한글 품명, 고시에서 확인한 다른 한글 이름(예: 가성소다 → 수산화나트륨), 해외 이름(영어 다른 이름 포함),
 * CAS, HS 6자리, HSK 10자리 후보. 품목 탭 목록과, 품목이 걸린 변경 내역·해외 문서 줄이 같이 쓴다.
 */
export function itemSearchWords(item: ListItem, extraCodes: readonly string[] = []): string[] {
  const rule = ruleNames().get(item.no) ?? [];
  return [
    item.nameKo,
    ...rule,
    ...NAME_LANGS.flatMap((l) => itemOverseasTerms(item, l)),
    item.cas,
    item.hs6,
    ...item.hsk10.map((h) => h.code),
    ...extraCodes,
  ].filter(Boolean);
}

let ruleCache: Map<number, string[]> | null = null;
function ruleNames(): Map<number, string[]> {
  ruleCache ??= ruleItemNames();
  return ruleCache;
}

/** 품목 번호 → 검색 글자(품목 목록 한 번으로 만든다) */
export function itemWordsMap(items: readonly ListItem[]): Map<number, string[]> {
  return new Map(items.map((it) => [it.no, itemSearchWords(it)]));
}
