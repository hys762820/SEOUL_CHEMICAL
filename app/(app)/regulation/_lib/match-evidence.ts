// 해외 문서가 왜 우리 품목에 걸렸는지(2026-12-12, 정확성 1단계). 저장된 걸린 말(matched_terms)과 제목만으로 만든다. DB·요청 없음.
// 법령 본문 전체를 찾는 출처는 다른 목적의 법령에 물질 이름이 한 번 나와도 걸린다
// (예: 일본 중소기업신용보험법 시행규칙 — 설비 별표의 "염화마그네슘을 전기분해하는 전해로"). 지우지 않고 "본문에만 나옴 · 관련성 확인 필요"로 알린다.

import { HS6_ONLY_LABEL, bodyMentions } from "./match-labels";

/**
 * 검색형 출처: 품목의 이름·CAS·HS 를 한꺼번에 물어 걸린 문서를 받는다. 저장된 말은 "검색한 말"이지 "본문에서 찾은 말"이 아니다
 * (2026-12-12 원문 대조로 확인. 어느 말이 실제로 나오는지는 저장돼 있지 않다). 제목에 있는 말만 확실하다.
 */
const SEARCHED: ReadonlySet<string> = new Set(["jp-egov", "us-fr", "uk-leg", "at-ris", "se-riksdag", "uk-govuk"]);

/** 본문까지 찾는 출처(제목에 없어도 걸릴 수 있음) */
const FULL_TEXT: ReadonlySet<string> = new Set(["jp-egov", "us-fr", "uk-leg", "at-ris", "se-riksdag", "au-frl", "eu-cellar", "uk-govuk", "cn-gov", "cn-mem", "vn-congbao"]);

export type MatchEvidence = {
  /** title 제목에 품목 이름·CAS / body 본문에만 / hs HS 코드로만 / none 품목으로 걸린 것이 아님 */
  where: "title" | "body" | "hs" | "none";
  /** 저장된 말이 실제로 나온 말인지. false = 검색에 쓴 말이라 어느 것이 나왔는지 모름 */
  confirmed: boolean;
  names: string[];
  cas: string[];
  hs: string[];
  /** 화면 한 줄 */
  text: string;
};

const CAS = /^\d{2,7}-\d{2}-\d$/;
const HS = /^HS\s*[\d.]+$/;
const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ");

export function matchEvidence(r: { source: string; title: string; itemNos: readonly number[]; matchedTerms: readonly string[] }): MatchEvidence {
  const terms = [...new Set(r.matchedTerms)];
  const cas = terms.filter((t) => CAS.test(t));
  const hs = terms.filter((t) => HS.test(t));
  const mentioned = bodyMentions(terms);
  const names = [...new Set([...mentioned, ...terms.filter((t) => !CAS.test(t) && !HS.test(t) && t !== HS6_ONLY_LABEL && !/^본문/.test(t))])];
  const base = { names, cas, hs, confirmed: !SEARCHED.has(r.source) };
  if (r.itemNos.length === 0) return { ...base, where: "none", text: "" };
  if (terms.includes(HS6_ONLY_LABEL) || (names.length === 0 && cas.length === 0 && hs.length > 0))
    return { ...base, where: "hs", text: `HS 코드로만 걸림: ${hs.join(", ") || "6자리 일치"} · 관련성 확인 필요` };
  const title = flat(r.title);
  const inTitle = [...names, ...cas].filter((t) => title.includes(flat(t)));
  if (inTitle.length) return { ...base, confirmed: true, where: "title", text: `제목에서 찾음: ${inTitle.join(", ")}` };
  if (FULL_TEXT.has(r.source)) {
    const shown = [...names, ...cas];
    const list = `${shown.slice(0, 5).join(", ")}${shown.length > 5 ? ` 외 ${shown.length - 5}` : ""}`;
    return {
      ...base,
      where: "body",
      text: base.confirmed ? `제목에는 없고 본문에서 찾음: ${list} · 관련성 확인 필요` : `제목에는 없고 본문 검색으로 걸림(검색한 말: ${list}) · 관련성 확인 필요`,
    };
  }
  return { ...base, where: "title", text: names.length ? `걸린 말: ${names.slice(0, 5).join(", ")}` : "" };
}
