// 111단계(2026-12-11): "화학물질 전반" 줄의 말 맞추기. 해외 목록 품목 칸·해외 상세 관련 품목 칸·메일이 같은 판단과 같은 말을 쓴다.
// 화학물질 전반 줄 = 우리 품목 이름은 없지만 화학물질 전반에 적용되는 규제(그래서 보여 주는 줄):
//   일본 후생성(91)·대만 화학물질관리서(96)·영국 HSE(99)·캐나다 감시 법령(104)의 품목 없는 줄,
//   화학 규제로 걸린 베트남 법령 초안(11), 인도 관보 MSIHC·화학사고 규칙 이름으로만 걸린 줄(87).
// 58단계 "화학 전반" 숨김 줄(matched_terms 에 "화학 전반", DB 에만)은 화면에 나오지 않으므로 여기와 상관없다(DB 값도 그대로).

import { isVisibleRuleOnly } from "./india-rules";
import { draftItemWord } from "./vn-drafts";

/** 목록 품목 칸 */
export const ALL_CHEM = "화학물질 전반";
/** 상세 관련 품목 칸 */
export const ALL_CHEM_DETAIL = "화학물질 전반(참고)";
/** 상세 (i) 설명 */
export const ALL_CHEM_NOTE = "우리 품목 이름은 없지만 화학물질 전반에 적용되는 규제라 참고로 보여 드려요. 품목을 추가하면 해당 품목과 다시 맞춰 봐요.";

/** 품목이 없으면 화학물질 전반으로 보이는 출처 */
const NO_ITEM_ALL_CHEM_SOURCES: readonly string[] = ["jp-mhlw", "tw-cha", "uk-hse", "ca-justice"];

/** 화학물질 전반 줄인지(품목이 걸린 줄은 아니다) */
export function isAllChemRow(r: { source: string; itemNos: readonly number[]; matchedTerms: readonly string[]; draft?: boolean }): boolean {
  if (r.itemNos.length > 0) return false;
  if (NO_ITEM_ALL_CHEM_SOURCES.includes(r.source)) return true;
  if (r.draft && draftItemWord(0, r.matchedTerms) === "화학 전반") return true;
  return isVisibleRuleOnly(r.itemNos, r.matchedTerms);
}
