// 추가 품목의 해외 검색 이름(외국어 품목 이름)을 CAS 번호로 자동으로 찾는다(2026-12-04, 23단계).
// 기본 28종은 overseas-names.ts 를 그대로 쓰고, 이 파일은 화면에서 더한 품목(regulation_custom_items)에만 쓴다.
// 규칙은 기본 28종을 만들 때(overseas-names.ts 머리말)와 같다. 이름은 지어내지 않는다:
// - Wikidata 에서 CAS(P231)를 가진 항목이 정확히 1개일 때만 그 항목의 이름표를 쓴다. 0개 = "못 찾음", 2개 이상 = "항목 여러 개"(모든 언어 비움).
// - 중국어는 zh-hans → zh-cn → zh 순으로 있는 것. 중국어·일본어 이름이 한 글자면 쓰지 않는다(다른 물질 제목에도 걸림, 기본 28종 요소 '脲'과 같은 이유).
// - 영어: Wikidata 이름 + 한국환경공단 영문명(품목 추가 때 이미 받은 값, ; 로 나뉜 것은 하나씩)이 다르면 둘 다(기본 28종 enAlt 와 같은 규칙).
// - 베트남어: Wikidata 이름표 + 같은 이름의 다른 표기(viSpellings, overseas-names.ts VI_ALT 설명의 규칙만 기계적으로 적용).
// - 조회 실패(네트워크·Wikidata 오류)면 "조회 실패": 품목 저장은 막지 않고, 해외 매일 확인 시작 때 다시 찾는다(하루 5품목).

import type { WikidataAdapter, WikidataEntity } from "../_adapters/wikidata";
import { foldVi } from "../_adapters/overseas/common";

export type OverseasNameStatus = "조회 전" | "찾음" | "항목 여러 개" | "못 찾음" | "조회 실패";
export const OVERSEAS_NAME_STATUSES: readonly OverseasNameStatus[] = ["조회 전", "찾음", "항목 여러 개", "못 찾음", "조회 실패"];
/** 해외 매일 확인 시작 때 다시 찾는 상태(조회 전 = 이 기능 전에 추가한 품목) */
export const RETRY_STATUSES: readonly OverseasNameStatus[] = ["조회 실패", "조회 전"];
/** 매일 다시 찾는 품목 수 상한 */
export const DAILY_RETRY_MAX = 5;

/** 언어별 이름(빈 글자 = 그 언어 이름 없음 → 그 언어 사이트에서 이름 검색 빠짐) */
export type OverseasNameSet = { en: string; zh: string; ja: string; vi: string; de: string; sv: string };

export type FoundOverseasNames = OverseasNameSet & {
  enAlt: string[]; // 영어 다른 이름(한국환경공단 영문명)
  viAlt: string[]; // 베트남어 다른 표기
  source: string; // 근거 글자(화면에는 쉬운 말로만): "Wikidata Q… (CAS …, YYYY-MM-DD)"
  status: OverseasNameStatus;
  checkedAt: string; // ISO
  error: string; // 조회 실패 이유(기록용)
};

export const EMPTY_NAMES: OverseasNameSet = { en: "", zh: "", ja: "", vi: "", de: "", sv: "" };

/** 서울 날짜 YYYY-MM-DD */
function seoulDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
}

/** 한 글자 이름은 쓰지 않는다(중국어·일본어) */
const notSingle = (s: string | undefined) => (s && [...s.trim()].length > 1 ? s.trim() : "");

/** 항목 하나의 이름표 → 언어별 이름 */
export function namesFromEntity(e: WikidataEntity): OverseasNameSet {
  const zh = e.labels["zh-hans"] ?? e.labels["zh-cn"] ?? e.labels.zh;
  return {
    en: e.labels.en?.trim() ?? "",
    zh: notSingle(zh),
    ja: notSingle(e.labels.ja),
    vi: e.labels.vi?.trim() ?? "",
    de: e.labels.de?.trim() ?? "",
    sv: e.labels.sv?.trim() ?? "",
  };
}

/** 영어 다른 이름: 한국환경공단 영문명(; 로 나뉜 것은 하나씩) 중 Wikidata 영어 이름과 다른 것(대소문자 무시, 겹친 것 빼기) */
export function enAltFrom(en: string, kecoNames: string[]): string[] {
  const seen = new Set([en.trim().toLowerCase()].filter(Boolean));
  const out: string[] = [];
  for (const raw of kecoNames) {
    for (const part of raw.split(";")) {
      const t = part.trim();
      if (!t || seen.has(t.toLowerCase())) continue;
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

/**
 * 베트남어 같은 이름의 다른 표기(overseas-names.ts VI_ALT 설명의 규칙만, 단어 단위):
 * - 옛 베트남식 ↔ 국제식 어미: clorua ↔ clorid, sunfat ↔ sulfat, photphat ↔ phosphat, hiđroxit ↔ hydroxid
 *   (sunfit ↔ sulfit, thiosunfat ↔ thiosulfat 처럼 이 어미로 끝나는 단어도 같은 규칙).
 * - 위 어미 규칙에 걸리는 단어 안의 "hiđr"는 정부 문서 제목처럼 "hydr"로도 쓴다(Natri hiđroxit → natri hydroxit, 38/2026/TT-BCT 제목 근거). 단어 첫 "đi"는 "di".
 *   어미 규칙에 걸리지 않는 단어(예: "Hiđrô" 수소)는 바꾸지 않는다.
 * 만든 표기: (1) đ 만 바꾼 것, (2) 모두 국제식, (3) 모두 옛 베트남식. 이름표와 표시만 다른 것은 뺀다(검색 결과가 같다).
 * 이 규칙에 맞는 단어가 없으면 빈 목록(Wikidata 이름표만 쓴다).
 */
export function viSpellings(vi: string): string[] {
  const words = vi.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const ENDINGS: [string, string][] = [
    ["clorua", "clorid"],
    ["sunfat", "sulfat"],
    ["sunfit", "sulfit"],
    ["photphat", "phosphat"],
    ["hidroxit", "hydroxid"],
  ];
  const dRule = (w: string) => w.replace(/hiđr/gi, "hydr").replace(/^đi/i, "di");
  const toIntl = (w: string) => {
    const f = foldVi(dRule(w));
    for (const [old, intl] of ENDINGS) if (f.endsWith(old)) return f.slice(0, -old.length) + intl;
    if (f.endsWith("hydroxit")) return f.slice(0, -"hydroxit".length) + "hydroxid";
    return null;
  };
  const toOld = (w: string) => {
    const f = foldVi(w);
    for (const [old, intl] of ENDINGS) if (f.endsWith(intl) && intl !== "hydroxid") return f.slice(0, -intl.length) + old;
    return null;
  };
  const variants: string[] = [];
  // đ 바꾸기는 어미 규칙에 걸리는 단어(hiđroxit, đihiđrophotphat 등)에만. "Hiđrô"(수소)처럼 근거가 없는 단어는 그대로 둔다
  const dOnly = words.map((w) => (toIntl(w) ? dRule(w) : w)).join(" ");
  if (dOnly !== words.join(" ")) variants.push(dOnly.toLowerCase());
  if (words.some((w) => toIntl(w))) variants.push(words.map((w) => toIntl(w) ?? foldVi(dRule(w))).join(" "));
  if (words.some((w) => toOld(w))) variants.push(words.map((w) => toOld(w) ?? foldVi(w)).join(" "));
  const seen = new Set([foldVi(vi)]);
  return variants.filter((v) => (seen.has(foldVi(v)) ? false : (seen.add(foldVi(v)), true)));
}

/**
 * CAS 번호로 외국어 이름 찾기(요청: 검색 1번 + 항목이 1개면 이름표 1번). 실패해도 throw 하지 않고 status "조회 실패".
 * kecoNames: 한국환경공단 영문명(없으면 빈 목록).
 */
export async function lookupOverseasNames(adapter: WikidataAdapter, cas: string, kecoNames: string[], now = new Date()): Promise<FoundOverseasNames> {
  const day = seoulDate(now);
  const base = { ...EMPTY_NAMES, enAlt: [] as string[], viAlt: [] as string[], checkedAt: now.toISOString(), error: "" };
  let qids: string[];
  try {
    qids = await adapter.findByCas(cas);
  } catch (e) {
    return { ...base, status: "조회 실패", source: "", error: errText(e) };
  }
  if (qids.length === 0) return { ...base, status: "못 찾음", source: `Wikidata 항목 없음 (CAS ${cas}, ${day})` };
  if (qids.length > 1) return { ...base, status: "항목 여러 개", source: `비움: Wikidata 항목 ${qids.length}개(${qids.join(", ")}) (CAS ${cas}, ${day})` };
  let entity: WikidataEntity | undefined;
  try {
    entity = (await adapter.getEntities(qids))[0];
  } catch (e) {
    return { ...base, status: "조회 실패", source: "", error: errText(e) };
  }
  if (!entity) return { ...base, status: "조회 실패", source: "", error: "이름표를 받지 못함" };
  return { ...fromEntity(entity, kecoNames), status: "찾음", source: `Wikidata ${entity.qid} (CAS ${cas}, ${day})`, checkedAt: now.toISOString(), error: "" };
}

/** 이름표 → 저장할 이름 전부(언어별 + 영어 다른 이름 + 베트남어 다른 표기) */
export function fromEntity(e: WikidataEntity, kecoNames: string[]): OverseasNameSet & { enAlt: string[]; viAlt: string[] } {
  const n = namesFromEntity(e);
  return { ...n, enAlt: n.en ? enAltFrom(n.en, kecoNames) : [], viAlt: n.vi ? viSpellings(n.vi) : [] };
}

/** 화면에 보일 언어 이름(한국어) */
export const OVERSEAS_LANG_KO: Readonly<Record<keyof OverseasNameSet, string>> = {
  en: "영어",
  zh: "중국어",
  ja: "일본어",
  vi: "베트남어",
  de: "독일어",
  sv: "스웨덴어",
};

/** 언어마다 그 이름으로 찾는 나라(화면 "없음 → 그 나라는 이름 검색에서 빠짐") */
export const OVERSEAS_LANG_COUNTRIES: Readonly<Record<keyof OverseasNameSet, string>> = {
  en: "호주(미국·영국은 번호로도 찾음)",
  zh: "중국",
  ja: "일본",
  vi: "베트남",
  de: "오스트리아",
  sv: "스웨덴",
};

function errText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 200);
}
