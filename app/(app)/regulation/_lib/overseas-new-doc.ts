// 111단계(2026-12-11): "새 해외 문서"로 세는 줄인지(isNewOverseasDoc)와 참고 줄 판단(isReferenceDoc, 예전 overseas-screen.ts 에서 옮김).
// 카드(loadOverseasSummary)·카드를 눌러 가는 목록(?new=1)·메일(loadOverseasAlertDocs)이 같은 함수를 쓴다. DB·공용 코드를 부르지 않아 바로 시험한다.
import { reviewSignal, searchSources } from "./chemical-match";
import { matchEvidence } from "./match-evidence";
import { isKotraSource } from "../_adapters/overseas/kotra/types";
import { normDocNo } from "../_adapters/overseas/vn-congbao/parse";
import { FSANZ_SOURCE, fsanzIsReference } from "./au-fsanz-view";
import { isBroadTerms } from "./chem-broad";
import { EUFA_LABEL, EUFA_SOURCE } from "./eu-food-additives-view";
import { JP_CAA_LABEL, JP_CAA_SOURCE } from "./jp-caa-view";
import { CUSTOMS_SOURCE, customsIsReference } from "./jp-customs-view";
import { MHLW_LABEL, MHLW_SOURCE } from "./jp-mhlw-view";
import { NITE_LABEL, NITE_SOURCE } from "./jp-nite-view";
import { TW_CHA_LABEL, TW_CHA_SOURCE } from "./tw-cha-view";
import { TW_CUSTOMS_LABEL, TW_CUSTOMS_SOURCE } from "./tw-customs-view";
import { TW_TRADE_LABEL, TW_TRADE_SOURCE } from "./tw-trade-view";
import { UK_HSE_SOURCE, ukHseIsReference } from "./uk-hse-view";
import { DRAFT_SOURCE, draftAlertable } from "./vn-drafts";

/** 전자관보 doc_type "번호 · 종류"의 번호(vn-congbao.ts congbaoNumberOf 와 같음, 여기서 DB 쪽 파일을 부르지 않으려고 같은 한 줄) */
const congbaoNo = (docType: string): string => docType.split(" · ")[0]?.trim() ?? "";

/** 111단계: "새 해외 문서" 판단에 쓰는 줄 모양(표 regulation_overseas_docs 의 칸 몇 개) */
export type NewDocRow = { id: unknown; source: unknown; title?: unknown; doc_type?: unknown; item_nos?: unknown; matched_terms?: unknown };
/** 111단계: 같이 보는 값(인도 BIS 겹침 줄, vn-vanban 에 같은 번호가 있는 전자관보 번호) */
export type NewDocContext = { hiddenBis: ReadonlySet<number>; vanbanNos: ReadonlySet<string> };

/**
 * 111단계(2026-12-11): "새 해외 문서"로 세는 줄인지. 카드(loadOverseasSummary)·카드를 눌러 가는 목록(?new=1, loadOverseasPage)·메일(loadOverseasAlertDocs)이 같이 쓴다.
 * 빼는 줄: 화학 전반 줄(58단계) · 인도 BIS 겹침 줄(86단계) · vn-vanban 에 같은 번호가 있는 전자관보 줄(63단계) · 참고 줄(isReferenceDoc: 기준 등록, KOTRA 무관 글 등).
 * 처음 본 날(기간)은 부르는 쪽이 DB 에서 거른다.
 */
export const isNewOverseasDoc = (r: NewDocRow, ctx: NewDocContext): boolean => overseasDocClass(r, ctx) === "new";

/** new = 알림 대상(카드·메일), reference = 목록에만 보이는 참고, hidden = 목록에도 없음(화학 전반·겹침 줄). 카드의 "참고 N건"도 이것으로 센다(2026-12-12) */
export function overseasDocClass(r: NewDocRow, ctx: NewDocContext): "new" | "reference" | "hidden" {
  const terms = Array.isArray(r.matched_terms) ? (r.matched_terms as string[]) : null;
  if (isBroadTerms(terms)) return "hidden";
  if (ctx.hiddenBis.has(Number(r.id))) return "hidden";
  if (String(r.source) === "vn-congbao" && ctx.vanbanNos.has(normDocNo(congbaoNo(String(r.doc_type ?? ""))))) return "hidden";
  if (searchSources.has(String(r.source)) && typeof r.title === "string" && r.title.trim() && Array.isArray(r.item_nos) && r.item_nos.length && terms?.length) {
    const evidence = matchEvidence({source:String(r.source), title:r.title, itemNos:r.item_nos, matchedTerms:terms});
    if (!evidence.confirmed && !reviewSignal(r.title)) return "reference";
  }
  return isReferenceDoc(String(r.source), Array.isArray(r.item_nos) ? r.item_nos.length : 0, terms) ? "reference" : "new";
}

/**
 * 참고(카드·"새 문서"·메일에 세지 않음, 목록에는 보임): KOTRA 동향(중국·일본) 중 품목 이름이 걸리지 않은 글(2026-12-04, 32·33단계),
 * 베트남 정부 포털 법령 초안 중 알림 대상이 아닌 것(11단계: 우리 품목·화학 규제와 관련 없음, 또는 처음 기준 등록, vn-drafts.ts draftAlertable)
 */
export function isReferenceDoc(source: string, itemCount: number, matchedTerms?: readonly string[] | null): boolean {
  if (source === DRAFT_SOURCE) return !draftAlertable(itemCount, matchedTerms);
  // 88단계 일본 세관: 처음 기준 등록 줄과 e-Gov 에 같은 정령이 이미 잡힌 줄은 카드·메일·"새 문서"에 넣지 않는다(목록에는 보임)
  if (source === CUSTOMS_SOURCE) return customsIsReference(matchedTerms);
  // 91단계 일본 후생성: 처음 기준 등록 줄은 카드·메일·"새 문서"에 넣지 않는다(목록에는 보임)
  if (source === MHLW_SOURCE) return Boolean(matchedTerms?.includes(MHLW_LABEL.baseline));
  // 92단계 일본 NITE: 기준 등록 줄(올해 이력·운영 1회)은 카드·메일·"새 문서"에 넣지 않는다
  if (source === NITE_SOURCE) return Boolean(matchedTerms?.includes(NITE_LABEL.baseline));
  // 93단계 대만 국제무역서: 올해 이력 기준 등록 줄은 카드·메일·"새 문서"에 넣지 않는다
  // 94단계: 같은 반덤핑 사건을 대만 세관이 먼저 알렸으면 메일은 한 번만(같은 사건 줄은 참고)
  if (source === TW_TRADE_SOURCE) return Boolean(matchedTerms?.includes(TW_TRADE_LABEL.baseline) || matchedTerms?.includes(TW_TRADE_LABEL.sameCase));
  // 94단계 대만 세관: 기준 등록 줄, 국제무역서가 먼저 알린 같은 반덤핑 사건은 카드·메일·"새 문서"에 넣지 않는다
  if (source === TW_CUSTOMS_SOURCE) return Boolean(matchedTerms?.includes(TW_CUSTOMS_LABEL.baseline) || matchedTerms?.includes(TW_CUSTOMS_LABEL.sameCase));
  // 96단계 대만 화학물질관리서: 기준 등록 줄, 환경부 공고로 이미 알린 같은 지정 소식은 카드·메일·"새 문서"에 넣지 않는다
  if (source === TW_CHA_SOURCE) return Boolean(matchedTerms?.includes(TW_CHA_LABEL.baseline) || matchedTerms?.includes(TW_CHA_LABEL.sameCase));
  // 97단계 일본 소비자청: 기준 등록 줄, 같은 무렵 e-Gov 같은 개정 줄이 있으면 카드·메일·"새 문서"에 넣지 않는다(메일 한 번)
  if (source === JP_CAA_SOURCE) return Boolean(matchedTerms?.includes(JP_CAA_LABEL.baseline) || matchedTerms?.includes(JP_CAA_LABEL.sameEgov));
  // 98단계 EU 식품첨가물 DB: 같은 근거 규정의 eu-cellar 개정 줄이 있으면 카드·메일·"새 문서"에 넣지 않는다(메일 한 번)
  if (source === EUFA_SOURCE) return Boolean(matchedTerms?.includes(EUFA_LABEL.baseline) || matchedTerms?.includes(EUFA_LABEL.sameCase));
  // 99단계 영국 HSE 화학물질 목록: 기준 등록 줄만 카드·메일·"새 문서"에 넣지 않는다(목록에는 보임). 목록 갱신 줄은 알린다
  if (source === UK_HSE_SOURCE) return ukHseIsReference(matchedTerms);
  // 102단계 호주·뉴질랜드 식품기준청: 기준 등록 줄만 카드·메일·"새 문서"에 넣지 않는다(목록에는 보임)
  if (source === FSANZ_SOURCE) return fsanzIsReference(matchedTerms);
  return isKotraSource(source) && itemCount === 0;
}
