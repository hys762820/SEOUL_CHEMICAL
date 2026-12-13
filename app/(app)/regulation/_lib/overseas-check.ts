// 해외 규제 확인: 해외 9곳에서 우리 품목과 관련된 규제·법령 문서를 찾아 regulation_overseas_docs 와 비교·저장한다.
// 실행 파일 run-overseas-check.mjs 가 쓴다(한국 쪽 매일 비교 run-check.ts 와 따로 돈다. 해외 실패가 한국 비교를 멈추지 않는다).
//
// - 수집 기준(2026-12-03): 사이트마다 since(서울 날짜) 이후 문서 전부. 품목당 건수 제한은 없고 사이트별 요청 상한(maxRequests)만 있다.
//   매일 실행은 since = 오늘부터 30일 전, 올해 이력 불러오기(--load-history)는 since = 2026-01-01 처럼 준다.
// - 사이트 9곳은 동시에, 한 사이트 안에서는 사이트 규칙(간격·요청 상한)대로 하나씩 묻는다(../_adapters/overseas/common.ts).
// - 품목 이름은 overseas-names.ts(언어마다, 영어는 한국환경공단 영문명 포함). 이름이 없는 언어의 사이트에서는 그 품목을 건너뛴다.
//   추가 품목은 품목을 더할 때 Wikidata 에서 찾아 DB 에 저장한 이름(2026-12-04, itemOverseasTerms). 시작 때 "조회 실패"·"조회 전" 품목은
//   하루 5품목까지 다시 찾는다(custom-item-names.ts). 이름이 새로 생긴 품목의 첫 검색 결과는 공포일 기준으로 저장해 "새 문서"로 몰리지 않게 하고,
//   검색을 마치면 names_searched_at 을 적는다. 품목을 줄인 올해 이력(--load-history --item=N)은 다른 품목 줄을 끄지 않고 관련 품목을 합친다.
//   미국·영국은 이름이 없어도 CAS(미국은 HS 6자리도)로 찾는다. 사이트별로 이름을 쓰지 않는 품목은 overseas-names.ts NAME_SEARCH_OFF.
// - 목록형(중국 2곳, 호주): 목록 제목에 품목 이름이 있는 것. 중국어는 글자 포함, 영어는 단어 단위(앞뒤가 글자·숫자가 아닐 때, 대소문자 무시).
//   검색형(나머지 6곳): 사이트 검색 결과 전부(일본은 부분 일치뿐인 품목을 뺀다, jp-egov/real.ts).
//   베트남은 사이트 검색이 글자 일부도 맞춰 제목에 검색어가 단어 단위로 있는 줄만 남긴다(vn-vanban/real.ts, viTitleHas).
// - 제목 규제 단어(2026-12-04, 베트남): 제목에 "tiền chất"(전구물질)·"hóa chất"(화학물질)이 있는 2026-01-01 이후 문서도 남긴다(TITLE_RULE_WORDS).
//   품목 이름이 없으면 관련 품목은 비워 두고(화면 "확인 필요 (i)") matched_terms 에 걸린 단어를 적는다. 본문은 받지 않는다.
// - 처음 본 날(first_seen_at) 하나로 화면 카드·기간 버튼·"새 문서"를 센다(국내 load-history 와 같은 규칙. 기준 저장 예외는 없앴다).
//   매일 실행: 새 문서 = 찾은 시각. 이미 있는 줄은 last_seen_at 만 고친다(꺼진 줄이 다시 걸리면 켜고 찾은 시각을 처음 본 날로).
//   올해 이력: 새 문서 = 공포일 09:00(서울). 공포일이 없거나 사이트가 올해 날짜를 주지 않으면(스웨덴 개정) 불러온 시각.
//     이미 있는 줄 중 이번에 걸린 줄은 같은 규칙으로 처음 본 날·공포일·시행일·품목을 고치고 켠다(스웨덴은 처음 본 날을 그대로 둔다),
//     걸리지 않은 줄은 끈다(is_active=false, 지우지 않는다). 그 사이트가 실패 없이 끝났을 때만 끈다.
// - EU(eu-cellar, 2026-12-04 29단계): 목록형. 제목에 품목 영어 이름(euTitleMatch: 앞이 글자·숫자·괄호 닫힘·대괄호·하이픈이면 아님 →
//   "…propyl]ammonium chloride" 같은 긴 화합물 이름 속 일치는 뺌). "mixtures of … urea …"처럼 혼합물로 나오면 관련 품목 없이 "확인 필요"(matched_terms "urea (혼합물)").
//   제목 규제 단어(좁은 단어만, TITLE_RULE_PATTERNS): REACH·CLP·dual-use·drug precursors·explosives precursors·food additives → "확인 필요". 본문 검색은 하지 않는다.
// - 캐나다(ca-justice, 2026-12-04 29단계): 법령 묶음 감시(compareLaws). 정해 둔 법령 XML 의 마지막 개정일을 regulation_overseas_laws 와 비교한다.
//   처음 저장은 기준만(해외 문서 줄 없음). 그 뒤 개정일이 바뀌면 regulation_overseas_docs 에 "법령 개정" 한 줄(doc_key "<법령 ID>@<개정일>",
//   공포일 = 개정일, 처음 본 날 = 찾은 시각 → "새 해외 문서" 카드). 올해 이력(--load-history)은 개정일이 since 이후인 법령마다 한 줄(처음 본 날 = 개정일 09:00).
// - KOTRA 동향(kr-kotra-cn 중국 32단계, kr-kotra-jp 일본 33단계, 2026-12-04): 목록형(공공데이터포털 API, 한 어댑터를 나라 값으로). 법령 원문이 아니라 무역관 이슈 글(참고 동향).
//   제목+요약의 규제 단어·품목 한글 이름으로 고른다(kotra-match.ts). 품목 이름이 걸린 글만 "새 해외 문서" 카드에 센다(overseas-screen.ts).
//   요약은 summary 칸에 원문 그대로. 제목 번역은 하지 않는다(한국어).
// - 미국 무역위원회 조사(us-itc, 2026-12-06 46단계): 파일 하나(IDS)를 받아 수입 피해 조사 제목에서 품목을 찾는다(us-itc.ts). 조사 표
//   regulation_overseas_cases 와 비교해 새 조사·상태·단계·결정일·표결일이 바뀌면 해외 문서 한 줄(제목 한국어). 올해 이력 없음.
// - 영국 정부 안내(uk-govuk, 46단계): 검색형. GOV.UK search API 를 품목 이름마다(기본 영어 이름 하나 + 영국식 이름) 묻고
//   문서 종류·제목 주제어 두 단계로 거른다(uk-govuk/real.ts). 매일은 최근 30일, 올해 이력은 --load-history.
// - regulation_changes 에는 넣지 않는다. 원문 제목 그대로(번역은 title_ko 에 따로, overseas-translate.ts).
// - 실행 기록: 사이트마다 collection_runs 한 줄(regulation-overseas-<사이트>). 실패해도 남긴다. dry-run 이면 쓰지 않는다.

import { BROAD_LABEL, broadJudge, broadJudgeVi, broadKeepIndiaChemList, isBroadTerms } from "./chem-broad";
import { checkVietnamDate } from "./vn-effective-check";
import { CONGBAO_LAST_ID_NOTE, congbaoAnnexHits, congbaoItemHits, congbaoNumberOf, isCongbaoBodyTitle, loadCongbaoLastId, loadVanbanRows, vanbanDateFromGazette, vanbanPatchFromAnnex, planCongbaoBackfill } from "./vn-congbao";
import { HS6_ONLY_LABEL, bodyNoneTerms, enWordIn, euBodyHits, isHsTerm } from "./body-read";
import { congbaoListPage, normDocNo } from "../_adapters/overseas/vn-congbao/parse";
import { isBisUpcomingKey, markEnforcementChange } from "../_adapters/overseas/in-bis/real";
import { indiaRuleHits } from "./india-rules";
import { clpAnnexHits, clpSeenNote, loadClpSeen } from "./eu-clp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordCollectionRun } from "@/lib/shared/collection-runs";
import {
  PoliteClient,
  SITES,
  SiteStopError,
  bulkWindowBlock,
  SITE_TIME_LIMIT_MS,
  siteTimeLimitMs,
  getOverseasAdapter,
  seoulDaysAgo,
  viTitleHas,
  type EffectiveInfo,
  type ListOptions,
  type OverseasDoc,
  type OverseasSiteAdapter,
  type OverseasSource,
  type SiteInfo,
} from "../_adapters/overseas";
import { OVERSEAS_RUN_PREFIX } from "./failure-streak";
import type { ListItem } from "./item-list";
import { docKindInfo, unnamedKinds } from "./overseas-doc-kinds";
import { TRANSLATE_RUN_SOURCE, translateOverseasTitles } from "./overseas-translate";
import { abstractPrefix, chemicalIn } from "./chemical-match";
import { NAME_SEARCH_OFF, TITLE_NAME_OR_CAS, itemOverseasTerms, siteExtraTerms, type OverseasLang } from "./overseas-names";
import { markNamesSearched, refreshPendingNames } from "./custom-item-names";
import { applyBroadRematch, planBroadRematch } from "./broad-rematch";
import { matchCnBody } from "./cn-body";
import { kotraItemNames, kotraMatch } from "./kotra-match";
import { isKotraSource } from "../_adapters/overseas/kotra";
import { collectEuMeasures, compareEuMeasures, loadMeasureState, measureNote, saveCelexOnly, type MeasureCollect, type MeasurePlan, type MeasureState } from "./eu-measures";
import { ORIGIN_KO, measureKo } from "./eu-measures-view";
import { collectItc, compareItc, itcNote, loadItcState, type ItcCollect, type ItcPlan, type ItcState } from "./us-itc";
import { itcCaseKo, itcStatusKo } from "./us-itc-view";
import { VBPL_RUN_SOURCE, runVbplCheck, type VbplRunResult } from "./vn-vbpl";
import { createVbplReal } from "../_adapters/overseas/vn-vbpl";
import { CUSTOMS_RUN_SOURCE, runCustomsCheck, type CustomsRunResult } from "./jp-customs";
import { createCustomsReal } from "../_adapters/overseas/jp-customs";
import { MAFF_RUN_SOURCE, runMaffCheck, type MaffRunResult } from "./jp-maff";
import { createMaffReal } from "../_adapters/overseas/jp-maff";
import { MHLW_RUN_SOURCE, runMhlwCheck, type MhlwRunResult } from "./jp-mhlw";
import { createMhlwReal } from "../_adapters/overseas/jp-mhlw";
import { NITE_RUN_SOURCE, runNiteCheck, type NiteRunResult } from "./jp-nite";
import { createNiteReal } from "../_adapters/overseas/jp-nite";
import { TW_TRADE_RUN_SOURCE, runTwTradeCheck, type TwTradeRunResult } from "./tw-trade";
import { createTwTradeReal } from "../_adapters/overseas/tw-trade";
import { TWC_RUN_SOURCE, runTwCustomsCheck, type TwCustomsRunResult } from "./tw-customs";
import { createTwCustomsReal } from "../_adapters/overseas/tw-customs";
import { TW_CHA_RUN_SOURCE, runTwChaCheck, type TwChaRunResult } from "./tw-cha";
import { createTwChaReal } from "../_adapters/overseas/tw-cha";
import { JP_CAA_RUN_SOURCE, runJpCaaCheck, type JpCaaRunResult } from "./jp-caa";
import { createJpCaaReal } from "../_adapters/overseas/jp-caa";
import { EUFA_RUN_SOURCE, runEufaCheck, type EufaRunResult } from "./eu-food-additives";
import { createEufaReal } from "../_adapters/overseas/eu-food-additives";
import { UK_HSE_RUN_SOURCE, runHseCheck, type HseRunResult } from "./uk-hse";
import { createHseReal } from "../_adapters/overseas/uk-hse";
import { FSANZ_RUN_SOURCE, runFsanzCheck, type FsanzRunResult } from "./au-fsanz";
import { createFsanzReal } from "../_adapters/overseas/au-fsanz";
import { FIRST_PUBLISHED_RUN_SOURCE, FIRST_PUBLISHED_SOURCE, fillFirstPublished, firstPublishedNote } from "./first-published";
import { DRAFT_RUN_SOURCE, DRAFT_TIME_LIMIT_MS, runDraftCheck, type DraftRunResult } from "./vn-drafts";
import { createDraftReal } from "../_adapters/overseas/vn-chinhphu";

export const OVERSEAS_TABLE = "regulation_overseas_docs";

/** 매일 실행이 다시 보는 기간(일) */
export const DAILY_LOOKBACK_DAYS = 30;

/**
 * 제목에 이 단어가 있으면 품목 이름이 없어도 남기는 사이트(2026-12-04, 베트남). 사이트 검색으로 단어마다 1번 묻고(첫 쪽, 최신 순),
 * 제목에 단어 단위로 있는 줄만 남긴다. 관련 품목은 비워 두고(화면 "확인 필요 (i)") matched_terms 에 단어를 적는다. ko 는 화면 (i)의 한국어 뜻.
 */
export const TITLE_RULE_WORDS: Readonly<Partial<Record<OverseasSource, readonly { word: string; ko: string }[]>>> = {
  "us-fr": [
    { word: "potassium phosphate salts", ko: "인산칼륨염 품목군 · 개별 물질 구분 필요" },
    { word: "phosphate fertilizers", ko: "인산비료 품목군 · 적용 품목 확인 필요" },
  ],
  "vn-vanban": [
    { word: "tiền chất", ko: "전구물질" },
    { word: "hóa chất", ko: "화학물질" },
  ],
  // EU(2026-12-04, 29단계): 좁은 단어만. 제목에 있는지는 TITLE_RULE_PATTERNS 로 본다(목록형이라 따로 묻지 않음)
  "eu-cellar": [
    { word: "REACH", ko: "화학물질 등록·평가·허가·제한 규칙(REACH)" },
    { word: "CLP", ko: "화학물질 분류·표시·포장 규칙(CLP)" },
    { word: "dual-use", ko: "이중용도 품목(수출 통제)" },
    { word: "drug precursors", ko: "마약 전구물질" },
    { word: "explosives precursors", ko: "폭발물 전구물질" },
    { word: "food additives", ko: "식품첨가물" },
  ],
  // 인도 관보(2026-12-06, 48단계, 47단계 시험 목록): 걸린 이유 표시용만(품목 이름·HS 코드가 걸린 줄에 덧붙임). 규제 단어만으로는 남기지 않는다
  "in-egazette": [
    { word: "import policy", ko: "수입 정책" },
    { word: "export policy", ko: "수출 정책" },
    { word: "ITC(HS)", ko: "인도 수출입 품목 분류(ITC(HS))" },
    { word: "prohibited", ko: "금지 품목" },
    { word: "restricted", ko: "제한 품목" },
    { word: "safeguard", ko: "세이프가드" },
    { word: "Quality Control Order", ko: "품질관리명령(QCO)" },
    { word: "hazardous chemical", ko: "유해 화학물질" },
    { word: "precursor", ko: "전구물질" },
    { word: "minimum import price", ko: "최저 수입 가격(MIP)" },
    { word: "Chapter 28/29/31", ko: "화학·비료 품목 장(제28·29·31장)" },
  ],
};

/** 목록형 사이트의 제목 규제 단어 찾기(EU). word 는 TITLE_RULE_WORDS 의 word 와 같다 */
export const TITLE_RULE_PATTERNS: Readonly<Partial<Record<OverseasSource, readonly { word: string; re: RegExp }[]>>> = {
  "eu-cellar": [
    { word: "REACH", re: /\bREACH\b|Regulation \(EC\) No 1907\/2006/ },
    // "harmonised classification" 은 넣지 않는다(2026-12-04: 32026R0250 비스페놀 A 정정이 그 말로만 걸려 담당자가 잘못 걸린 것으로 정함)
    { word: "CLP", re: /\bCLP\b|Regulation \(EC\) No 1272\/2008/ },
    { word: "dual-use", re: /dual-use/i },
    { word: "drug precursors", re: /drug precursors?/i },
    { word: "explosives precursors", re: /explosives? precursors?/i },
    { word: "food additives", re: /food additives?|Regulation \(EC\) No 1333\/2008/i },
  ],
  "in-egazette": [
    { word: "import policy", re: /import policy/i },
    { word: "export policy", re: /export policy/i },
    // 아래 4줄의 \b 는 단어 경계
    { word: "ITC(HS)", re: new RegExp(String.raw`\bITC\s*\(?HS\)?`, "i") },
    { word: "Quality Control Order", re: new RegExp(String.raw`quality control (?:\w+ )*order|\bQCO\b`, "i") },
    { word: "minimum import price", re: new RegExp(String.raw`minimum import price|\bMIP\b`, "i") },
    { word: "Chapter 28/29/31", re: new RegExp(String.raw`\bChapter (?:28|29|31)\b`, "i") },
    { word: "prohibited", re: /prohibit/i },
    { word: "restricted", re: /restrict/i },
    { word: "safeguard", re: /safeguard/i },
    { word: "hazardous chemical", re: /hazardous (?:chemical|substance|waste)/i },
    { word: "precursor", re: /precursor/i },
  ],
};

/**
 * 인도 관보(48단계, 2026-12-06 수정): 제목에 걸린 품목. 품목 목록은 부르는 쪽이 넘긴 지금 목록(DB, 추가 품목 포함).
 * - 이름: itemOverseasTerms(item, "en") + 고정 품목의 IN_ALT(siteExtraTerms). 맞추기는 euTitleMatch 의 "name"(혼합물 구절은 아님).
 * - HS 코드: 제목의 6자리 이상 숫자("31021010") 또는 띄어 쓴 코드("0713 60 00")가 품목 HS 6자리로 시작하면. 걸린 말은 "HS 31021010".
 * 규제 단어만 걸린 줄은 남기지 않는다(반덤핑·세이프가드·QCO·수출입 정책 모두).
 */
export function egazetteItemHits(title: string, items: readonly ListItem[]): { no: number; terms: string[] }[] {
  const codes = new Set<string>();
  for (const m of title.matchAll(/(?<!\d)\d{6,10}(?!\d)/g)) codes.add(m[0]);
  for (const m of title.matchAll(/(?<!\d)(\d{4})[ .](\d{2})(?:[ .](\d{2}))?(?![\d])/g)) codes.add(`${m[1]}${m[2]}${m[3] ?? ""}`);
  const out: { no: number; terms: string[] }[] = [];
  for (const it of items) {
    const names = [...itemOverseasTerms(it, "en"), ...(it.custom ? [] : siteExtraTerms("in-egazette", it.no))];
    const terms = names.filter((t, i) => names.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i && euTitleMatch(title, t) === "name");
    if (/^\d{6}$/.test(it.hs6)) for (const c of codes) if (c.startsWith(it.hs6)) terms.push(`HS ${c}`);
    if (terms.length) out.push({ no: it.no, terms });
  }
  return out;
}

/**
 * 인도 관보 문서 하나를 남길지(남기면 품목·걸린 말). collectSite 와 시험이 같이 쓴다.
 * - 48단계: 품목 이름 또는 품목 HS 코드가 제목에 있으면 품목 줄. 규제 단어는 걸린 이유 표시용. 70단계: HS 로만 걸렸으면 "HS 6자리만 일치".
 * - 87단계: 환경부 화학물질 규칙 이름(MSIHC·화학사고 규칙, india-rules.ts). 규칙 이름만으로는 품목을 정하지 않는다(2026-12-10 담당자 결정).
 *   제목에 우리 품목 이름·HS 가 있으면 그 품목 줄이고 규칙 이름은 걸린 말에 더한다.
 *   품목이 없고 화면에 보이는 규칙(MSIHC·화학사고 규칙)이면 관련 품목 없이 보이는 줄(숨김 딱지 없음, 화면 관련 품목 "화학 전반") → 목록·카드·메일.
 * - 58단계 화학 전반: 품목이 없어도 반덤핑·세이프가드·위험물 등 화학 제품 고시는 관련 품목 없이 남긴다(chem-broad.ts, DB 에만).
 *   보이지 않는 규칙(visible=false, 지금은 없음)만 걸린 줄은 화학 전반으로 남긴다(제목 단어 판단과 상관없이).
 * 같은 관보가 여러 말로 걸려도 결과는 문서 하나(docKey = 관보 번호).
 */
export function egazetteDocMatch(doc: OverseasDoc, items: readonly ListItem[]): FoundDoc | null {
  const found = new Map<string, FoundDoc>();
  const gzHits = egazetteItemHits(doc.title, items);
  for (const h of gzHits) addFound(found, doc, h.no, [...h.terms, ...egazetteRuleWords(doc.title)]);
  markHsOnly(found.get(doc.docKey), gzHits.flatMap((h) => h.terms));
  const rules = indiaRuleHits(doc.title);
  const cur = found.get(doc.docKey);
  if (cur) {
    for (const r of rules) if (!cur.matchedTerms.includes(r.label)) cur.matchedTerms.push(r.label);
    return cur;
  }
  const b = broadJudge(doc.title);
  if (rules.some((r) => r.visible)) return { ...doc, itemNos: [], matchedTerms: [...rules.map((r) => r.label), ...b.words] };
  return b.keep || rules.length ? { ...doc, itemNos: [], matchedTerms: [BROAD_LABEL, ...rules.map((r) => r.label), ...b.words] } : null;
}

/** 인도 관보 제목의 규제 단어(걸린 이유 표시용) */
export function egazetteRuleWords(title: string): string[] {
  return (TITLE_RULE_PATTERNS["in-egazette"] ?? []).filter((r) => r.re.test(title)).map((r) => r.word);
}

/** 혼합물로만 나온 품목 이름의 matched_terms 표시(EU): "urea (혼합물)" */
export const MIXTURE_MARK = " (혼합물)";
/** 제목 규제 단어로 남기는 문서의 가장 이른 공포일(매일 실행은 since 가 이보다 늦으면 since) */
export const TITLE_RULE_FROM = "2026-01-01";

/** 공포일이 바뀐 기존 줄(켜진 줄)도 시행일을 다시 묻는 사이트(2026-12-04, 베트남: 상세 화면 1번). 다른 사이트는 새 문서·다시 걸린 줄·새 개정만 */
const REFETCH_ON_DATE_CHANGE: readonly OverseasSource[] = ["vn-vanban"];

const NAME_LANGS: readonly OverseasLang[] = ["en", "zh", "ja", "vi", "de", "sv"];
/** 품목에 이름 검색어가 하나라도 있는지(어느 언어든) */
const hasAnyName = (it: ListItem) => NAME_LANGS.some((l) => itemOverseasTerms(it, l).length > 0);

export type OverseasRunOptions = {
  dryRun: boolean;
  sample: boolean; // 샘플 구현(사이트에 요청하지 않음, DB 읽기·쓰기 없음)
  db: SupabaseClient | null; // null 이면 DB 없이(비교 없이) 찾기만
  items: ListItem[]; // 지금 품목 목록
  sources?: OverseasSource[]; // 이 사이트만
  itemNos?: number[]; // 이 품목만(dry-run 시험, 또는 --load-history 로 추가 품목 하나의 올해 이력)
  /** 이 날(YYYY-MM-DD, 서울) 이후 문서. 없으면 매일 실행 기준(오늘부터 30일 전) */
  since?: string;
  /** 올해 이력 불러오기: 처음 본 날을 공포일로, 걸리지 않은 기존 줄은 끈다. 오스트리아·호주는 현지 시간을 확인한다 */
  loadHistory?: boolean;
  /** 본문 확인 기억(regulation_overseas_body_checks)을 무시하고 본문을 다시 받는다(품목 이름·규제 단어가 바뀌었을 때, --recheck-body) */
  recheckBody?: boolean;
  /**
   * 106단계: 해외 확인 전체 시간 상한(ms, 시작부터). 넘으면 남은 사이트의 비교·저장과 제목 번역을 건너뛰고 실행 기록에 "시간 부족, 다음 날 이어서"(실패).
   * 없으면 매일 실행은 OVERSEAS_TIME_LIMIT_MS(270초), 올해 이력은 상한 없음. null 이면 상한 없음.
   */
  timeLimitMs?: number | null;
  log: (line: string) => void;
};

/** 106단계: 해외 확인 전체 270초 상한(예약 경로 maxDuration 300초 안에서 기록·응답할 여유 30초) */
export const OVERSEAS_TIME_LIMIT_MS = 270_000;
/** 비교·저장 단계에서 사이트 하나가 시행일·본문을 더 묻는 시간 상한(2026-12-12) */
const SAVE_PHASE_LIMIT_MS = 30_000;
/** 최초 게시일 채우기를 시작해도 되는 마지막 시각(실행 시작부터). 넘으면 오늘은 건너뛴다(번역·전체 상한에 자리를 남김) */
const FIRST_PUBLISHED_START_LIMIT_MS = 220_000;
/** 시간 부족으로 건너뛴 사이트·번역의 실행 기록 글자 */
export const OVERSEAS_TIME_SKIP_NOTE = "시간 부족, 다음 날 이어서";

/**
 * 111단계(2026-12-11): 별도 작업의 시간 상한(기본 SITE_TIME_LIMIT_MS 60초). 최근 06:30 시간보다 넉넉하게:
 * 대만 국제무역서는 많은 날 하루 30번 요청(약 95초) → 120초, EU 식품첨가물은 월요일 12.6MB 받기(안쪽 받기 상한 120초) → 150초.
 */
export const JOB_TIME_LIMIT_MS: Readonly<Record<string, number>> = { "tw-trade": 120_000, "eu-food-additives": 150_000 };

/** 찾은 문서 하나 + 걸린 품목·말 */
export type FoundDoc = OverseasDoc & { itemNos: number[]; matchedTerms: string[] };

/** 올해 이력 불러오기에서 이미 있던 줄을 어떻게 했는지 */
export type HistoryChanges = {
  refreshed: number; // 이번에 걸려 처음 본 날 등을 고친 줄
  publishedChanged: number; // 그중 공포일이 바뀐 줄
  itemsChanged: number; // 그중 관련 품목이 바뀐 줄
  offOld: number; // 공포일이 since 전이라 끈 줄
  offNotFound: number; // 공포일은 since 이후지만 이번 검색에 걸리지 않아 끈 줄(일본 부분 일치 등)
  offOldYear: number; // 스웨덴: 올해 개정이 아니라 끈 줄(공포일은 처음 제정일)
  offExamples: string[];
};

export type SiteRun = {
  /** 106단계: 전체 시간 상한으로 비교·저장을 건너뜀(실행 기록은 실패 "시간 부족, 다음 날 이어서") */
  timeSkipped?: boolean;
  /** 111단계: 이 사이트의 수집 시간 상한을 넘어 비교·저장을 건너뜀(실행 기록은 실패 "시간 초과(출처 상한 N초), 다음 날 다시", 상태 그대로) */
  siteTimedOut?: boolean;
  site: SiteInfo;
  mode: "sample" | "real";
  calls: number;
  retries: number;
  seconds: number;
  queriedItems: number; // 물어본(또는 제목을 맞춰 본) 품목 수
  skippedItems: number[]; // 이름이 없어 건너뛴 품목
  listSize: number | null; // 목록형: 받은 목록 줄 수(since 이후)
  found: FoundDoc[];
  errors: string[]; // 실패 줄(품목 번호: 오류 또는 사이트 전체 오류)
  capNote: string; // 요청 상한에 닿았으면 그 말
  newDocs: FoundDoc[] | null; // DB와 비교한 결과(비교 못 했으면 null)
  reactivated: number; // 꺼져 있다가 다시 걸려 켠 줄(매일 실행)
  revised: number; // 개정 표시(스웨덴 부제)가 바뀌어 새 개정으로 본 줄(매일 실행)
  redated: number; // 공포일이 바뀌어 시행일을 다시 물은 켜진 줄(베트남)
  history: HistoryChanges | null; // 올해 이력 불러오기에서 기존 줄 처리
  skippedReason: string; // 현지 시간 때문에 이 사이트를 건너뛴 이유(빈 글자면 실행함)
  bodyFetches: number; // 본문을 받은 문서 수(중국 2곳)
  bodyFromMemory: number; // 기억 표 결과를 다시 쓴 문서 수(본문을 받지 않음)
  bodyNotFound: number; // 본문 영역을 못 찾은 문서 수
  bodyChecks: BodyCheckRow[]; // 기억 표에 넣을 줄(이번에 본문을 받은 문서, 실패한 문서는 빼고)
  bodyHits: { date: string | null; title: string; reasons: string[]; effective: string | null }[]; // 본문·제목으로 남긴 문서(실행 출력)
  /** KOTRA 중국 동향(32단계): 받은 글마다 넣음/뺌과 이유(실행 출력, 저장 전 확인용). 다른 사이트는 빈 배열 */
  refLog: { date: string | null; title: string; kept: boolean; why: string }[];
  saved: boolean;
  effectiveFetches: number; // 새 문서 시행일을 따로 물은 수(영국·호주)
  adapter: OverseasSiteAdapter; // 시행일을 따로 물을 때 같은 사이트 규칙(client)으로 쓴다
  client: PoliteClient;
  /** 법령 묶음 감시(캐나다): 받은 법령마다 지금 판. 다른 사이트는 null */
  laws: LawCheck[] | null;
  /** 법령 묶음 감시 비교 결과(기준 저장 수, 개정일이 바뀐 법령 수). 비교 못 했으면 null */
  lawPlan: { baseline: number; changed: number; history: number } | null;
  /** EU 수입 조치(44단계, eu-a2m): 조회 결과. 다른 사이트는 null */
  measures: MeasureCollect | null;
  /** EU 수입 조치 비교 결과(비교 못 했거나 갱신 없음이면 null) */
  measurePlan: MeasurePlan | null;
  /** 미국 무역위원회 조사(46단계, us-itc): 조회 결과. 다른 사이트는 null */
  itc: ItcCollect | null;
  /** 미국 무역위원회 조사 비교 결과(비교 못 했거나 갱신 없음이면 null) */
  itcPlan: ItcPlan | null;
  /** 미국 무역위원회 조사: 해외 문서 표에 넣을(넣은) 바뀜 줄(실행 출력용) */
  itcDocs?: Record<string, unknown>[];
  /** 베트남 전자관보(63단계): vn-vanban 에 같은 문서 번호가 있어 넣지 않은 문서 수(한 줄로 보이게) */
  dupSkipped?: number;
  /** 베트남 전자관보(65단계): 부속표(상세 + DOCX)를 연 수출 문서 수 */
  annexOpened?: number;
  /** 베트남 전자관보(65단계): 다음 매일 실행에 넘길 마지막 문서 번호(실행 기록 note). 부속표 받기가 실패하면 올리지 않는다 */
  congbaoLastId?: number;
  /** 베트남 전자관보 시행일 처리 결과(9단계, 실행 기록 note) */
  effectiveNote?: string;
  /** 베트남 전자관보: 시행일이 빈 기존 줄 중 이번에 시행일만 채운 줄 수(9단계) */
  effectiveFilled?: number;
  /** EU CLP 부속서 VI 감시(68단계, eu-cellar): 다음 실행에 넘길 이미 본 CLP 개정 CELEX(실행 기록 note). 감시하지 않은 실행은 없음 */
  clpSeen?: string[];
  /** EU CLP: 새 개정 수 / 본문을 연 수 / 첫날 "이미 본 것"으로 채움 */
  clpNew?: number;
  clpOpened?: number;
  clpBaseline?: boolean;
  /** 베트남 전자관보(70단계): 부속표 결과로 고친(dry-run 은 고칠) 같은 번호 vn-vanban 줄 수 */
  vanbanPatched?: number;
  /** 인도 표준국 시행 예정 줄 중 시행일이 바뀐 줄(86단계, "docKey 이전 시행일 → 새 시행일 (종류)") */
  bisEnforcementChanges?: string[];
  /** EU(70단계): 규제 단어로만 걸린 새 문서 본문 읽기 결과(연 수 / 품목 줄로 / 숨김 / 못 읽음 / 상한으로 안 엶) */
  euBody?: { opened: number; items: number; none: number; failed: number; skipped: number };
  /** EU(70단계): 본문 맞추기에 쓸 품목 목록(collectSite 가 받은 것) */
  bodyItems?: ListItem[];
};

/** 106단계: 수집(사이트 동시) · 비교·저장(사이트마다 차례) · 별도 작업 기다림 · 번역 시간(초). 번역을 하지 않았으면 null */
export type OverseasStages = { collect: number; save: number; extraWait: number; translate: number | null; timeLimit: number | null; timeSkipped: string[]; translateSkipped: string | null };
export type OverseasRunResult = { runs: SiteRun[]; seconds: number; startedAt: Date; since: string; /** 베트남 국가 법률 DB 보조 확인(12단계). 돌지 않았으면 null */ vbpl?: VbplRunResult | null; /** 일본 세관(88단계). 돌지 않았으면 null */ customs?: CustomsRunResult | null; /** 일본 농림수산성 비료 고시(90단계) */ maff?: MaffRunResult | null; /** 일본 후생노동성 직장 화학물질(91단계) */ mhlw?: MhlwRunResult | null; /** 일본 NITE-CHRIP(92단계) */ nite?: NiteRunResult | null; /** 대만 국제무역서 공고(93단계) */ twTrade?: TwTradeRunResult | null; /** 대만 關務署(94단계) */ twCustoms?: TwCustomsRunResult | null; /** 대만 화학물질관리서(96단계) */ twCha?: TwChaRunResult | null; /** 일본 소비자청 식품첨가물(97단계) */ jpCaa?: JpCaaRunResult | null; /** EU 식품첨가물 DB(98단계) */ eufa?: EufaRunResult | null; /** 106단계: 단계별 시간(초)과 시간 부족으로 건너뛴 것 */ stages?: OverseasStages; /** 영국 HSE 화학물질 목록(99단계) */ ukHse?: HseRunResult | null; /** 호주·뉴질랜드 식품기준청(102단계) */ fsanz?: FsanzRunResult | null; /** 베트남 정부 포털 법령 초안(105단계) */ vnDrafts?: DraftRunResult | null };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 목록 제목에 품목 이름이 있는지. 중국어·일본어는 글자 포함, 그 밖에는 단어 단위(대소문자 무시). */
export function titleHas(title: string, term: string, lang: string): boolean {
  if (lang === "zh" || lang === "ja") return chemicalIn(title, term);
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{N}])`, "iu").test(title);
}

/**
 * EU 제목 맞추기(2026-12-04): 단어 경계에 더해 앞 글자가 ) ] - , 이거나 뒤 글자가 - ( 이면 아니다(긴 화합물 이름 속 일치를 뺀다).
 * "mixtures of …" 구절 안에서 나오면 "mixture"(관련 품목 없이 확인 필요). 없으면 null.
 */
export function euTitleMatch(title: string, term: string): "name" | "mixture" | null {
  if (!chemicalIn(title, term) && !chemicalIn(title, term + "s")) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{N})\\]\\-,])${escapeRe(term)}s?(?![\\p{L}\\p{N}\\-(])`, "iu");
  const m = re.exec(title);
  if (!m) return null;
  const before = title.slice(0, m.index);
  return /\bmixtures?\s+of\b[^;:]*$/i.test(before) ? "mixture" : "name";
}

/** 법령 묶음 감시(캐나다) 한 법령의 지금 판과 걸린 품목·원문 조각 */
export type LawCheck = { lawId: string; title: string; titleKo?: string; url: string; lastAmendedOn: string | null; hits: { no: number; term: string; snippet: string }[] };

/** 본문에서 품목 이름이 처음 나온 곳부터 다음 번호 항목(" 17 Pseudo…") 전까지의 원문 조각(160자 이내). 없으면 null */
export function lawSnippet(text: string, term: string): string | null {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term)}(?![\\p{L}\\p{N}])`, "iu");
  const m = re.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index, m.index + 200);
  const cut = rest.slice(m[0].length).search(/\s\d{1,3}\s+\p{Lu}/u);
  const piece = cut >= 0 ? rest.slice(0, m[0].length + cut) : rest;
  return piece.trim().slice(0, 160);
}

type ItemQuery = { no: number; terms: string[]; cas: string; hs6: string };

/** 그 사이트에서 물어볼 품목들(이름이 없으면 건너뜀. 미국·영국은 CAS로도 찾는다). */
function itemQueries(site: SiteInfo, items: ListItem[]): { queries: ItemQuery[]; skipped: number[] } {
  const queries: ItemQuery[] = [];
  const skipped: number[] = [];
  for (const it of items) {
    const nameOff = NAME_SEARCH_OFF[site.source]?.includes(it.no) ?? false; // 그 사이트에서는 이름 없이 CAS·HS만
    // 그 사이트에서만 더 쓰는 이름(인도 IN_ALT, 2026-12-04)은 기본 이름 뒤에(겹치면 빼고)
    const allBase = !nameOff ? itemOverseasTerms(it, site.lang as OverseasLang) : []; // 한국어 출처(ko)는 이 함수를 부르지 않는다(collectSite)
    // 영국 정부 안내(46단계): 기본 영어 이름 첫 번째 하나 + 영국식 이름(UK_GOVUK_ALT)만(45단계 시험과 같은 조건, 하루 요청 32번)
    const base = site.source === "uk-govuk" ? allBase.slice(0, 1) : allBase;
    const extra = siteExtraTerms(site.source, it.no).filter((t) => !base.some((b) => b.toLowerCase() === t.toLowerCase()));
    const terms = [...base, ...extra];
    const byCode = site.source === "us-fr" || site.source === "uk-leg";
    if (terms.length === 0 && !(byCode && it.cas)) {
      skipped.push(it.no);
      continue;
    }
    queries.push({ no: it.no, terms, cas: byCode ? it.cas : "", hs6: site.source === "us-fr" && it.hs6 !== "283524" ? it.hs6 : "" });
  }
  return { queries, skipped };
}

/** 검색에 보낼 이름: 같은 품목의 다른 이름을 단어로 품은 이름은 뺀다(70단계, "urea solution" 은 "urea" 검색에 이미 들어 있음) */
export function searchTermsOf(terms: readonly string[]): string[] {
  return terms.filter((t) => !terms.some((o) => o !== t && o.length < t.length && enWordIn(t, o)));
}

/** 70단계: 품목으로 걸린 말이 모두 HS 코드이면(이름·CAS 없음) 걸린 말에 "HS 6자리만 일치"를 더한다(화면 관련 품목 "확인 필요") */
function markHsOnly(doc: FoundDoc | undefined, itemTerms: readonly string[]): void {
  if (!doc || doc.itemNos.length === 0 || itemTerms.length === 0 || !itemTerms.every(isHsTerm)) return;
  if (!doc.matchedTerms.includes(HS6_ONLY_LABEL)) doc.matchedTerms.push(HS6_ONLY_LABEL);
}

function addFound(map: Map<string, FoundDoc>, doc: OverseasDoc, itemNo: number, terms: string[]): void {
  const cur = map.get(doc.docKey) ?? { ...doc, itemNos: [], matchedTerms: [] };
  if (!cur.itemNos.includes(itemNo)) cur.itemNos.push(itemNo);
  const abstract = doc.officialAbstract;
  const confirmed = abstract
    ? terms.filter(t => !isHsTerm(t) && chemicalIn(abstract, t)).map(t => abstractPrefix + t)
    : [];
  for (const t of [...terms, ...confirmed]) if (!cur.matchedTerms.includes(t)) cur.matchedTerms.push(t);
  map.set(doc.docKey, cur);
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 200);

/** 본문 확인 기억 표 한 줄(regulation_overseas_body_checks) */
export type BodyCheckRow = {
  source: string;
  doc_key: string;
  checked_at?: string;
  found_body: boolean;
  name_hits: string[]; // "번호:중국어 이름"
  rule_hits: string[];
  snippets: Record<string, string>;
  effective_on: string | null;
  effective_on_multi: boolean;
  effective_source: string | null;
};
export const BODY_CHECKS_TABLE = "regulation_overseas_body_checks";

/** 사이트 하나 찾기(DB 없음). bodyMemory: 본문 확인 기억(중국 2곳, 없으면 null = 본문을 보지 않음) */
async function collectSite(
  site: SiteInfo,
  items: ListItem[],
  sample: boolean,
  since: string,
  skippedReason: string,
  bodyMemory: Map<string, BodyCheckRow> | null,
  recheckBody: boolean,
  measureState: MeasureState | null,
  itcState: ItcState | null,
  listOpts: ListOptions = {},
  allItems: ListItem[] = items, // 54단계: --item 으로 품목을 줄여도 KOTRA 이름 목록은 품목 전체로
  timeLimitMs: number | null = null, // 111단계: 이 사이트의 수집 시간 상한(매일 실행만, null 이면 없음)
): Promise<SiteRun> {
  const adapter = getOverseasAdapter(site.source, sample);
  const client = new PoliteClient(site, { timeLimitMs });
  // 한국어 출처(KOTRA)는 외국어 이름 대신 품목 한글 이름으로 맞춘다(kotra-match.ts). EU 수입 조치는 이름 없이 HS6 로 묻는다.
  // 미국 무역위원회 조사(46단계)는 파일 하나를 받아 제목을 맞춘다(us-itc.ts)
  const byName = site.lang !== "ko" && !adapter.fetchMeasures && !adapter.fetchCases;
  let itc: ItcCollect | null = null;
  const { queries, skipped } = byName ? itemQueries(site, items) : { queries: [] as ItemQuery[], skipped: [] as number[] };
  let measures: MeasureCollect | null = null;
  const refLog: SiteRun["refLog"] = [];
  const found = new Map<string, FoundDoc>();
  const errors: string[] = [];
  let annexOpened = 0; // 베트남 전자관보 부속표를 연 문서 수(65단계)
  const effectiveLog: string[] = []; // 베트남 전자관보 시행일(9단계)
  let annexFailed = false;
  let congbaoLastId: number | undefined;
  let clpSeenOut: string[] | undefined; // EU CLP(68단계)
  let clpNew = 0;
  let clpOpened = 0;
  let clpBaseline = false;
  let capNote = "";
  let listSize: number | null = null;
  const body = { fetches: 0, fromMemory: 0, notFound: 0, checks: [] as BodyCheckRow[], hits: [] as SiteRun["bodyHits"] };
  let laws: LawCheck[] | null = null;
  if (skippedReason) {
    // 현지 시간 때문에 건너뜀: 요청하지 않는다
  } else if (adapter.fetchMeasures) {
    // EU 수입 조치(44단계): 갱신 시각이 같으면 묻지 않는다. 비교·저장은 eu-measures.ts compareEuMeasures
    try {
      measures = await collectEuMeasures(adapter, client, items, measureState);
      listSize = measures.measures.length;
      errors.push(...measures.failedCombos);
    } catch (e) {
      errors.push(errText(e));
    }
  } else if (adapter.fetchCases) {
    // 미국 무역위원회 조사(46단계): Last-Modified 가 같으면 파일을 받지 않는다. 비교·저장은 us-itc.ts compareItc
    try {
      itc = await collectItc(adapter, client, items, itcState);
      listSize = itc.skipped ? null : itc.injury;
    } catch (e) {
      errors.push(errText(e));
    }
  } else if (adapter.watchLaws) {
    // 법령 묶음 감시(캐나다): 법령마다 본문에서 품목 이름과 원문 조각을 찾는다(비교·저장은 compareLaws)
    try {
      laws = (await adapter.watchLaws(client)).map((l) => ({
        lawId: l.lawId,
        title: l.title,
        ...(l.titleKo ? { titleKo: l.titleKo } : {}),
        url: l.url,
        lastAmendedOn: l.lastAmendedOn,
        hits: queries.flatMap((q) => {
          for (const t of q.terms) {
            const snippet = lawSnippet(l.text, t);
            if (snippet) return [{ no: q.no, term: t, snippet }];
          }
          return [];
        }),
      }));
      listSize = laws.length;
    } catch (e) {
      errors.push(errText(e));
    }
  } else if (adapter.listRecent) {
    try {
      // 9단계: 베트남 전자관보 시행일 처리 결과(목록 1쪽 연결 수·실패 원인)는 실행 기록 note 에(오류로 세지 않음)
      const list = await adapter.listRecent(client, since, site.source === "vn-congbao" ? { ...listOpts, effectiveLog } : listOpts);
      listSize = list.length;
      const rulePatterns = TITLE_RULE_PATTERNS[site.source];
      // KOTRA 동향(중국 32단계·일본 33단계): 제목+요약의 규제 단어 또는 품목 한글 이름(kotra-match.ts). 품목이 없으면 관련 품목 없이(참고)
      const kotraSource = isKotraSource(site.source) ? site.source : null;
      // 54단계: --item 으로 줄여도 이름 목록은 품목 전체(다른 품목 이름과 함께 걸린 글이 빠지지 않게)
      const kotraNames = kotraSource ? kotraItemNames(allItems) : null;
      for (const doc of list) {
        if (kotraSource && kotraNames) {
          const m = kotraMatch(kotraSource, doc.title, doc.summary ?? null, kotraNames);
          refLog.push({ date: doc.publishedOn, title: doc.title, kept: m.kept, why: m.why });
          if (m.kept) found.set(doc.docKey, { ...doc, itemNos: m.itemNos, matchedTerms: [...m.names, ...m.words] });
          continue;
        }
        if (site.source === "in-egazette") {
          const m = egazetteDocMatch(doc, items);
          if (m) found.set(doc.docKey, m);
          continue;
        }
        if (site.source === "vn-congbao") {
          // 베트남 정부 전자관보(63단계): 제목(+번호)의 베트남어·영어 이름·HS 가 걸린 문서만 품목 줄(vn-congbao.ts)
          const itemTerms: string[] = []; // 품목으로 걸린 말(HS 만인지 보려고, 70단계)
          for (const h of congbaoItemHits(doc.title, congbaoNumberOf(doc.docType), items)) {
            addFound(found, doc, h.no, h.terms);
            itemTerms.push(...h.terms);
          }
          // 부속표(65단계): 제목에 품목이 없는 수출 문서(xuất khẩu 등), 70단계부터 hóa chất·tiền chất 문서도. 새 문서(지난 실행의 마지막 번호보다
          // 큰 번호, 올해 이력은 모두)면 상세 1번 + DOCX 1번. 표에서 우리 HS·베트남어 이름·CAS 가 걸리면 품목 줄(걸린 말 "부속표 HS …").
          // 읽었는데 품목이 없으면 숨김(화학 전반 + "본문 확인: 품목 없음"). 못 읽었으면(DOCX 없음·오류) 예전처럼. 본문·첨부는 저장하지 않는다
          let annexNone = false;
          if (
            !found.has(doc.docKey) &&
            adapter.fetchAnnexLines &&
            isCongbaoBodyTitle(doc.title) &&
            (listOpts.fill || Number(doc.docKey) > (listOpts.afterId ?? 0)) &&
            !client.stopped
          ) {
            try {
              const lines = await adapter.fetchAnnexLines(client, doc);
              annexOpened += 1;
              const hits = lines ? congbaoAnnexHits(lines, items) : [];
              for (const h of hits) {
                addFound(found, doc, h.no, h.terms);
                itemTerms.push(...h.terms);
              }
              annexNone = Boolean(lines) && hits.length === 0;
            } catch (e) {
              annexFailed = true;
              if (e instanceof SiteStopError) client.stopped ??= e.message;
              errors.push(`부속표 ${congbaoNumberOf(doc.docType)}: ${errText(e)}`);
            }
          }
          // 화학 전반(58단계와 같음): 우리 품목이 없어도 베트남어 화학 단어가 있으면 관련 품목 없이 DB 에만(화면 숨김, 품목 추가 때 재매칭)
          if (!found.has(doc.docKey)) {
            const b = broadJudgeVi(doc.title);
            if (annexNone) found.set(doc.docKey, { ...doc, itemNos: [], matchedTerms: bodyNoneTerms(b.words) });
            else if (b.keep) found.set(doc.docKey, { ...doc, itemNos: [], matchedTerms: [BROAD_LABEL, ...b.words] });
          }
          markHsOnly(found.get(doc.docKey), itemTerms);
          continue;
        }
        if (site.source === "in-bis") {
          // 인도 표준국(86단계): 명령 이름 + 제품 이름(summary "IS 번호 · 제품")에서 영어 이름·IN_ALT(단어 단위). 안 걸리면 저장하지 않는다
          const text = `${doc.title} ${doc.summary ?? ""}`;
          for (const q of queries) {
            const hit = q.terms.filter((t) => titleHas(text, t, "en"));
            if (hit.length) addFound(found, doc, q.no, hit);
          }
          continue;
        }
        if (rulePatterns) {
          // EU: 이름은 euTitleMatch(혼합물은 관련 품목 없이), 이름이 없으면 좁은 규제 단어
          const mixtures: string[] = [];
          for (const q of queries) {
            const names: string[] = [];
            for (const t of q.terms) {
              const m = euTitleMatch(doc.title, t);
              if (m === "name") names.push(t);
              else if (m === "mixture") mixtures.push(`${t}${MIXTURE_MARK}`);
            }
            if (names.length) addFound(found, doc, q.no, names);
          }
          if (!found.has(doc.docKey)) {
            const words = [...new Set(mixtures), ...rulePatterns.filter((r) => r.re.test(doc.title)).map((r) => r.word)];
            if (words.length && (doc.publishedOn ?? "") >= TITLE_RULE_FROM) found.set(doc.docKey, { ...doc, itemNos: [], matchedTerms: words });
          }
          continue;
        }
        for (const q of queries) {
          const hit = q.terms.filter((t) => titleHas(doc.title, t, site.lang));
          if (hit.length) addFound(found, doc, q.no, hit);
        }
        // 화학 전반(58단계): 인도 화학석유화학부 QCO 목록은 목록이 화학이라 우리 품목이 없어도 남긴다(포대·실·섬유 같은 비화학 제품은 뺌)
        if (site.source === "in-dcpc" && !found.has(doc.docKey) && broadKeepIndiaChemList(doc.title).keep) {
          found.set(doc.docKey, { ...doc, itemNos: [], matchedTerms: [BROAD_LABEL] });
        }
      }
      // EU CLP 부속서 VI(68단계): CLP 를 고치는 법령 목록 1번 → 이미 본 CELEX 가 아닌 새 개정만 본문 1번 → 표 행에서 우리 CAS·영어 이름.
      // 첫날(기록 없음)은 목록을 모두 "이미 본 것"으로 채우고 본문은 열지 않는다. 올해 이력(fill)·감시 옵션이 없으면 하지 않는다.
      if (site.source === "eu-cellar" && listOpts.clpSeen !== undefined && adapter.clpAmendments && !client.stopped) {
        try {
          const amendments = await adapter.clpAmendments(client);
          const before = new Set(listOpts.clpSeen ?? []);
          clpBaseline = listOpts.clpSeen === null;
          const fresh = clpBaseline ? [] : amendments.filter((a) => !before.has(a.docKey));
          clpNew = fresh.length;
          const failed = new Set<string>();
          for (const a of fresh) {
            if (client.stopped) {
              failed.add(a.docKey);
              continue;
            }
            try {
              const lines = adapter.fetchActLines ? await adapter.fetchActLines(client, a.docKey) : null;
              clpOpened += 1;
              const hits = lines ? clpAnnexHits(lines, items) : [];
              if (hits.length) {
                const cur = found.get(a.docKey);
                if (cur) found.set(a.docKey, { ...cur, matchedTerms: cur.matchedTerms.filter((t) => t !== BROAD_LABEL) });
                for (const h of hits) addFound(found, a, h.no, h.terms);
              } else {
                // 우리 품목이 없는 개정: 제목 "CLP" 단어로 잡혔어도 화학 전반(DB 에만, 화면에 안 보임)
                const cur = found.get(a.docKey);
                if (!cur || cur.itemNos.length === 0) found.set(a.docKey, { ...(cur ?? a), itemNos: [], matchedTerms: [BROAD_LABEL, "CLP 부속서 개정"] });
              }
            } catch (e) {
              failed.add(a.docKey); // 다음 날 다시 연다
              if (e instanceof SiteStopError) client.stopped ??= e.message;
              errors.push(`CLP ${a.docKey}: ${errText(e)}`);
            }
          }
          clpSeenOut = [...new Set([...before, ...amendments.map((a) => a.docKey).filter((c) => !failed.has(c))])];
        } catch (e) {
          if (e instanceof SiteStopError) client.stopped ??= e.message;
          errors.push(`CLP 개정 목록: ${errText(e)}`);
          clpSeenOut = listOpts.clpSeen ?? undefined; // 지난 값 그대로
        }
      }
      // 베트남 전자관보(65단계): 다음 매일 실행이 새 문서로 볼 기준 번호. 부속표 받기가 실패했으면 지난 값 그대로(다음 날 다시 연다)
      if (site.source === "vn-congbao") {
        const ids = list.map((d) => Number(d.docKey)).filter((n) => Number.isFinite(n));
        congbaoLastId = annexFailed ? listOpts.afterId : Math.max(listOpts.afterId ?? 0, ...ids);
      }
      // 중국 2곳: 본문에서 품목 이름·규제 단어·시행일(cn-body.ts). 이미 본 문서는 기억 표 결과를 다시 쓴다.
      if (adapter.fetchBody && bodyMemory) {
        const names = queries.flatMap((q) => q.terms.map((zh) => ({ no: q.no, zh })));
        for (const doc of list) {
          let row = recheckBody ? undefined : bodyMemory.get(doc.docKey);
          if (row) body.fromMemory += 1;
          else {
            if (client.stopped) continue; // 막혀서 멈춘 사이트(53단계): 남은 본문은 받지 않는다(기억 표 결과는 계속 쓴다)
            if (client.capReached) {
              capNote = `요청 상한 ${site.maxRequests}번에 닿아 본문을 다 보지 못함`;
              errors.push(capNote);
              break;
            }
            try {
              const b = await adapter.fetchBody(client, doc);
              body.fetches += 1;
              if (!b.found) body.notFound += 1;
              const m = b.found ? matchCnBody(doc.title, b.text, names) : matchCnBody(doc.title, "", names);
              row = {
                source: site.source,
                doc_key: doc.docKey,
                found_body: b.found,
                name_hits: m.nameHits.map((n) => `${n.no}:${n.zh}`),
                rule_hits: m.ruleHits,
                snippets: m.snippets,
                effective_on: b.effective.date,
                effective_on_multi: Boolean(b.effective.multi && b.effective.date),
                effective_source: b.effective.date ? (b.effective.source ?? null) : null,
              };
              body.checks.push(row);
            } catch (e) {
              if (e instanceof SiteStopError) client.stopped ??= e.message;
              errors.push(`본문 ${doc.docKey}: ${errText(e)}`); // 기억 표에 넣지 않고 다음 실행에서 다시
              continue;
            }
          }
          const nameHits = row.name_hits
            .map((h) => ({ no: Number(h.split(":")[0]), zh: h.slice(h.indexOf(":") + 1) }))
            .filter((h) => queries.some((q) => q.no === h.no));
          for (const h of nameHits) addFound(found, doc, h.no, [h.zh]);
          if (!found.has(doc.docKey) && row.rule_hits.length) {
            // 품목 이름은 없고 규제 단어만: 문서는 남기고 관련 품목은 비워 둔다(화면 "확인 필요")
            found.set(doc.docKey, { ...doc, itemNos: [], matchedTerms: [...row.rule_hits] });
          }
          const f = found.get(doc.docKey);
          if (f) {
            f.effectiveOn = row.effective_on;
            f.effectiveMulti = row.effective_on_multi;
            f.effectiveSource = row.effective_source;
            const reasons = [
              ...nameHits.map((h) => `품목 ${h.no}. ${h.zh}`),
              ...row.rule_hits,
              ...(f.itemNos.length && !nameHits.length ? ["제목에 품목 이름"] : []),
            ];
            body.hits.push({ date: doc.publishedOn, title: doc.title, reasons, effective: row.effective_on ? `${row.effective_on}${row.effective_on_multi ? " 외" : ""}` : null });
          }
        }
      }
    } catch (e) {
      errors.push(errText(e));
    }
  } else if (adapter.search) {
    // 품목을 하나씩 묻는다(동시 요청 없음, 간격·상한은 client 가 지킨다).
    for (let i = 0; i < queries.length; i++) {
      const q = queries[i];
      // 막혀서 멈춘 사이트(53단계): 남은 품목은 묻지 않는다
      if (client.stopped) {
        errors.push(`멈춤(${client.stopped}): 품목 ${queries.length - i}개를 묻지 않음`);
        break;
      }
      if (client.capReached) {
        capNote = `요청 상한 ${site.maxRequests}번에 닿아 품목 ${queries.length - i}개를 묻지 못함`;
        errors.push(capNote);
        break;
      }
      if (TITLE_NAME_OR_CAS[site.source]?.includes(q.no)) {
        // 86단계: CMC·포도당(미국 연방관보·영국 법령)은 CAS 로 1번(본문에 있으면 남김) + 이름으로 1번(제목에 이름이 있을 때만 남김). HS 는 쓰지 않는다
        // 88단계: 일본 e-Gov 도 같게(CAS 없음 → 이름으로 1번, 제목에 일본어 이름이 있을 때만). 제목 비교는 사이트 언어로
        try {
          if (q.cas) for (const d of await adapter.search(client, { terms: [], cas: q.cas, hs6: "" }, since)) addFound(found, d, q.no, [q.cas]);
          const names = searchTermsOf(q.terms);
          if (names.length && !client.stopped) {
            for (const d of await adapter.search(client, { terms: names, cas: "", hs6: "" }, since)) {
              const inTitle = q.terms.filter((t) => titleHas(d.title, t, site.lang));
              if (inTitle.length) addFound(found, d, q.no, inTitle);
            }
          }
        } catch (e) {
          if (e instanceof SiteStopError) client.stopped ??= e.message;
          errors.push(`${q.no}: ${errText(e)}`);
        }
        continue;
      }
      try {
        // 70단계: 같은 품목의 다른 이름을 단어로 품은 이름("urea solution" ⊃ "urea")은 검색에 쓰지 않는다(그 검색 결과에 이미 들어 있어 요청만 늘어남)
        const docs = await adapter.search(client, { terms: searchTermsOf(q.terms), cas: q.cas, hs6: q.hs6 }, since);
        const used = searchTermsOf(q.terms);
        if (q.cas) used.push(q.cas);
        if (q.hs6) used.push(`HS ${q.hs6.slice(0, 4)}.${q.hs6.slice(4)}`);
        // 베트남: 그 문서 제목에 실제로 있는 이름만(어댑터가 이미 단어 단위로 거른 줄)
        for (const d of docs) addFound(found, d, q.no, site.lang === "vi" ? q.terms.filter((t) => viTitleHas(d.title, t)) : used);
      } catch (e) {
        if (e instanceof SiteStopError) client.stopped ??= e.message;
        errors.push(`${q.no}: ${errText(e)}`);
      }
    }
    // 베트남 규제 단어·미국 인산염 품목군. 개별 물질로 확정하지 않는다.
    const ruleSince = since > TITLE_RULE_FROM ? since : TITLE_RULE_FROM;
    for (const { word } of TITLE_RULE_WORDS[site.source] ?? []) {
      if (client.stopped) break; // 위에서 이미 "멈춤" 한 줄을 남겼다
      if (client.capReached) {
        capNote = `요청 상한 ${site.maxRequests}번에 닿아 규제 단어 "${word}"를 묻지 못함`;
        errors.push(capNote);
        break;
      }
      try {
        for (const d of await adapter.search(client, { terms: [word], cas: "", hs6: "" }, ruleSince)) {
          if (!(site.source === "us-fr" ? titleHas(d.title, word, "en") : viTitleHas(d.title, word))) continue;
          const cur = found.get(d.docKey);
          if (!cur) found.set(d.docKey, { ...d, itemNos: [], matchedTerms: [word] });
          else if (cur.itemNos.length === 0 && !cur.matchedTerms.includes(word)) cur.matchedTerms.push(word);
        }
      } catch (e) {
        if (e instanceof SiteStopError) client.stopped ??= e.message;
        errors.push(`규제 단어 ${word}: ${errText(e)}`);
      }
    }
  }
  return {
    site,
    mode: adapter.mode,
    calls: client.calls,
    retries: client.retries,
    seconds: client.seconds(),
    queriedItems: skippedReason ? 0 : !byName ? items.length : queries.length,
    skippedItems: skipped,
    listSize,
    found: [...found.values()],
    errors,
    capNote,
    newDocs: null,
    reactivated: 0,
    revised: 0,
    redated: 0,
    history: null,
    bodyFetches: body.fetches,
    bodyFromMemory: body.fromMemory,
    bodyNotFound: body.notFound,
    bodyChecks: body.checks,
    bodyHits: body.hits,
    refLog,
    ...(site.source === "vn-congbao" ? { annexOpened, congbaoLastId, effectiveNote: effectiveLog.join("; ") } : {}),
    ...(site.source === "eu-cellar" && clpSeenOut ? { clpSeen: clpSeenOut, clpNew, clpOpened, clpBaseline } : {}),
    ...(site.source === "eu-cellar" ? { bodyItems: items } : {}),
    skippedReason,
    saved: false,
    effectiveFetches: 0,
    adapter,
    client,
    laws,
    lawPlan: null,
    measures,
    measurePlan: null,
    itc,
    itcPlan: null,
  };
}

/** fetchEffective 결과(날짜 글자 또는 EffectiveInfo)를 문서 칸으로 */
export function applyEffective(d: OverseasDoc, r: string | null | EffectiveInfo): void {
  if (r === null || typeof r === "string") {
    d.effectiveOn = r;
    d.effectiveMulti = false;
    d.effectiveSource = null;
  } else {
    d.effectiveOn = r.date;
    d.effectiveMulti = Boolean(r.multi && r.date);
    d.effectiveSource = r.date ? (r.source ?? null) : null;
  }
}

/** 시행일 칸 3개(새 줄·고칠 줄 공통) */
const effectiveCols = (d: OverseasDoc) => ({
  effective_on: d.effectiveOn ?? null,
  effective_on_multi: Boolean(d.effectiveMulti && d.effectiveOn),
  effective_source: d.effectiveOn ? (d.effectiveSource ?? null) : null,
});

/**
 * 새 문서·새 개정 중 시행일을 목록·검색에서 받지 못한 것(effectiveOn 이 빈 값: 영국·호주·오스트리아·스웨덴)만 문서마다 한 번씩 묻는다.
 * 같은 사이트 client 를 써서 간격·요청 상한을 지킨다. 실패한 문서는 시행일 없이(null) 두고 실패 줄로 남긴다.
 * 사이트가 멈춤 신호(SiteStopError: 오스트리아 403·503·사람 확인 화면)를 주면 그 사이트의 남은 시행일 요청을 하지 않는다.
 */
/** EU 본문 읽기(70단계) 하루 상한. 넘친 문서는 열지 않고 그대로 둔다(숨기지 않음) */
export const EU_BODY_MAX = 10;

/**
 * EU 새 문서 중 품목 없이 규제 단어로만 걸린 것(숨김 줄 아님)만 CELLAR 영어 본문 1번(eu-cellar fetchActLines, 같은 주소·간격·멈춤 규칙).
 * 품목이 있으면 관련 품목과 "본문에 ○○ 언급", 없으면 숨김(화학 전반 + "본문 확인: 품목 없음"). 못 읽으면 그대로. 고친 값은 docs 에 바로 쓴다.
 * CLP 부속서 VI(68단계)로 이미 품목이 붙었거나 숨김이 된 문서는 대상이 아니다(겹치면 CLP 쪽 하나만).
 */
async function readEuBodies(run: SiteRun, docs: FoundDoc[]): Promise<NonNullable<SiteRun["euBody"]>> {
  const out = { opened: 0, items: 0, none: 0, failed: 0, skipped: 0 };
  const targets = docs.filter((d) => d.itemNos.length === 0 && !isBroadTerms(d.matchedTerms));
  for (const d of targets) {
    if (out.opened >= EU_BODY_MAX || run.client.stopped || !run.adapter.fetchActLines) {
      out.skipped += 1;
      continue;
    }
    try {
      out.opened += 1;
      const lines = await run.adapter.fetchActLines(run.client, d.docKey);
      if (!lines || lines.length === 0) {
        out.failed += 1;
        continue;
      }
      const hits = euBodyHits(lines, run.bodyItems ?? []);
      if (hits.length) {
        d.itemNos = hits.map((h) => h.no).sort((a, b) => a - b);
        d.matchedTerms = [...new Set([...hits.flatMap((h) => h.terms), ...d.matchedTerms])];
        out.items += 1;
      } else {
        d.matchedTerms = bodyNoneTerms(d.matchedTerms);
        out.none += 1;
      }
    } catch (e) {
      // 본문 하나를 못 받아도 사이트 실행은 실패로 세지 않는다(그 문서는 그대로 화면에 남는다). 막힘이면 남은 본문은 열지 않는다
      out.failed += 1;
      if (e instanceof SiteStopError || /HTTP (403|412|429|503)/.test(errText(e))) run.client.stopped ??= errText(e);
    }
  }
  return out;
}

async function fillNewEffective(run: SiteRun, docs: FoundDoc[]): Promise<void> {
  const fetchEffective = run.adapter.fetchEffective;
  if (!fetchEffective) return;
  const t0 = Date.now();
  const before = run.client.calls;
  let stopped = "";
  for (const d of docs) {
    if (d.effectiveOn !== undefined) continue;
    if (stopped || run.client.capReached) {
      if (!stopped) run.capNote = `요청 상한 ${run.site.maxRequests}번에 닿아 시행일을 다 묻지 못함`;
      d.effectiveOn = null;
      continue;
    }
    try {
      applyEffective(d, await fetchEffective.call(run.adapter, run.client, d));
      run.effectiveFetches += 1;
    } catch (e) {
      d.effectiveOn = null;
      if (e instanceof SiteStopError) stopped = e.message;
      run.errors.push(`시행일 ${d.docKey}: ${errText(e)}`);
    }
  }
  run.calls = run.client.calls;
  run.retries = run.client.retries;
  // 찾기에 쓴 시간 + 시행일 조회에 쓴 시간만(다른 사이트를 기다린 시간은 빼고)
  if (run.client.calls > before) run.seconds = Math.round((run.seconds + (Date.now() - t0) / 1000) * 10) / 10;
}

/** 올해 이력 불러오기의 처음 본 날: 공포일(올해 날짜가 따로 있으면 그것) 09:00 서울, 날짜가 없으면 불러온 시각. */
export function historyFirstSeen(d: Pick<OverseasDoc, "publishedOn" | "historyDate">, loadedAt: string): string {
  const day = d.historyDate === undefined ? d.publishedOn : d.historyDate;
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T09:00:00+09:00`).toISOString() : loadedAt;
}

/** 처음 본 날: 사이트가 반영 시각(seenAt, 스웨덴 riksdagen publicerad)을 주면 그것, 아니면 올해 이력은 공포일 09:00, 매일은 찾은 시각 */
export function firstSeenFor(d: OverseasDoc, loadHistory: boolean, foundAt: string): string {
  if (d.seenAt) return d.seenAt;
  return loadHistory ? historyFirstSeen(d, foundAt) : foundAt;
}

/** 처음 제정일을 따로 주는 사이트(스웨덴)는 공포일·처음 제정일·개정 표시 칸을 그 값대로 고친다 */
function dateCols(d: OverseasDoc): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (d.enactedOn !== undefined) {
    out.published_on = d.publishedOn ?? null;
    out.enacted_on = d.enactedOn;
  } else if (d.publishedOn) out.published_on = d.publishedOn;
  if (d.versionLabel !== undefined) out.version_label = d.versionLabel;
  return out;
}

type ExistingRow = {
  id: number;
  doc_key: string;
  is_active: boolean;
  published_on: string | null;
  first_seen_at: string;
  item_nos: number[] | null;
  matched_terms: string[] | null;
  version_label: string | null;
  effective_on: string | null;
};

const sameItems = (a: number[] | null, b: number[]) => JSON.stringify([...(a ?? [])].sort((x, y) => x - y)) === JSON.stringify([...b].sort((x, y) => x - y));

async function updateRows(db: SupabaseClient, ids: number[], patch: Record<string, unknown>, what: string): Promise<void> {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await db.from(OVERSEAS_TABLE).update(patch).in("id", ids.slice(i, i + 200));
    if (error) throw new Error(`${what} 실패: ${error.message}`);
  }
}

export const OVERSEAS_LAWS_TABLE = "regulation_overseas_laws";
/** 캐나다 법령 개정 줄의 문서 종류(doc_type) */
export const LAW_AMENDMENT_KIND = "법령 개정";

/**
 * 법령 묶음 감시(캐나다): regulation_overseas_laws 와 비교하고(dry-run 이 아니면) 저장한다.
 * - 표에 그 법령이 없으면 기준만 넣는다(해외 문서 줄 없음). 올해 이력이면 개정일이 since 이후인 법령은 문서 한 줄도(처음 본 날 = 개정일 09:00).
 * - 있으면 개정일이 바뀐 법령만 문서 한 줄(처음 본 날 = 찾은 시각). 올해 이력이면 개정일이 since 이후인 법령마다(이미 있는 줄은 건너뜀).
 * - 걸린 품목·원문 조각·제목은 매번 표에 고친다.
 */
async function compareLaws(db: SupabaseClient, run: SiteRun, opts: { dryRun: boolean; loadHistory: boolean; since: string; seenAt: string }): Promise<void> {
  const source = run.site.source;
  const laws = run.laws ?? [];
  const { data, error } = await db.from(OVERSEAS_LAWS_TABLE).select("id, law_id, last_amended_on").eq("source", source);
  if (error) throw new Error(`법령 표 읽기 실패: ${error.message}`);
  const rows = new Map((data ?? []).map((r) => [String(r.law_id), { id: Number(r.id), last: r.last_amended_on ? String(r.last_amended_on).slice(0, 10) : null }]));
  const docs: FoundDoc[] = [];
  const titleKoOf = new Map<string, string>(); // 104단계: 화면 한국어 이름이 정해진 법령(캐나다 추가 4개)은 title_ko 로 넣는다(번역하지 않음)
  let baseline = 0;
  let changed = 0;
  for (const l of laws) {
    const row = rows.get(l.lawId);
    if (source === "ca-justice" && row?.last && (!l.lastAmendedOn || l.lastAmendedOn < row.last)) {
      throw new Error("캐나다 공개 XML 개정일이 기존보다 오래되거나 누락됨: " + l.lawId);
    }
    if (!row) baseline += 1;
    const isChange = Boolean(row && l.lastAmendedOn && row.last !== l.lastAmendedOn);
    if (isChange) changed += 1;
    const isHistory = opts.loadHistory && Boolean(l.lastAmendedOn && l.lastAmendedOn >= opts.since);
    if ((isChange || isHistory) && l.lastAmendedOn) {
      if (l.titleKo) titleKoOf.set(`${l.lawId}@${l.lastAmendedOn}`, l.titleKo);
      docs.push({
        docKey: `${l.lawId}@${l.lastAmendedOn}`,
        title: l.title,
        docType: LAW_AMENDMENT_KIND,
        issuer: "",
        publishedOn: l.lastAmendedOn,
        effectiveOn: null,
        url: l.url,
        itemNos: [...new Set(l.hits.map((h) => h.no))],
        matchedTerms: [...new Set(l.hits.map((h) => h.term))],
      });
    }
  }
  // 이미 있는 문서 줄(같은 개정)은 다시 넣지 않는다
  const keys = docs.map((d) => d.docKey);
  const have = new Set<string>();
  if (keys.length) {
    const { data: ex, error: e2 } = await db.from(OVERSEAS_TABLE).select("doc_key").eq("source", source).in("doc_key", keys);
    if (e2) throw new Error(`표 읽기 실패: ${e2.message}`);
    for (const r of ex ?? []) have.add(String(r.doc_key));
  }
  run.found = docs;
  run.newDocs = docs.filter((d) => !have.has(d.docKey));
  run.lawPlan = { baseline, changed, history: opts.loadHistory ? run.newDocs.length : 0 };
  if (opts.dryRun) return;
  const docRows = run.newDocs.map((d) => ({
    source,
    country: run.site.country,
    doc_key: d.docKey,
    title: d.title,
    title_ko: titleKoOf.get(d.docKey) ?? null,
    doc_type: d.docType,
    issuer: d.issuer,
    published_on: d.publishedOn,
    effective_on: null,
    url: d.url,
    item_nos: [...d.itemNos].sort((a, b) => a - b),
    matched_terms: d.matchedTerms,
    first_seen_at: opts.loadHistory ? historyFirstSeen(d, opts.seenAt) : opts.seenAt,
    last_seen_at: opts.seenAt,
  }));
  if (docRows.length) {
    const { error: e3 } = await db.from(OVERSEAS_TABLE).insert(docRows);
    if (e3) throw new Error(`법령 개정 줄 저장 실패: ${e3.message}`);
  }
  for (const l of laws) {
    const row = rows.get(l.lawId);
    const cols = { title: l.title, url: l.url, last_amended_on: l.lastAmendedOn, item_hits: l.hits, last_seen_at: opts.seenAt };
    const res = row
      ? await db.from(OVERSEAS_LAWS_TABLE).update(cols).eq("id", row.id)
      : await db.from(OVERSEAS_LAWS_TABLE).insert({ ...cols, source, law_id: l.lawId, first_seen_at: opts.seenAt });
    if (res.error) throw new Error(`법령 표 저장 실패(${l.lawId}): ${res.error.message}`);
  }
  run.saved = true;
}

/** DB와 비교하고(dry-run이 아니면) 저장한다. */
async function compareAndSave(
  db: SupabaseClient,
  run: SiteRun,
  opts: { dryRun: boolean; loadHistory: boolean; since: string; seenAt: string; firstSearch: Set<number>; partialItems: boolean; crossCheck?: boolean },
): Promise<void> {
  const source = run.site.source;
  const { dryRun, loadHistory, since, seenAt, firstSearch, partialItems } = opts;
  /** 처음 검색하는 추가 품목으로만 찾은 문서(매일 실행에서도 공포일 기준 처음 본 날) */
  const onlyFirstSearch = (d: FoundDoc) => d.itemNos.length > 0 && d.itemNos.every((n) => firstSearch.has(n));
  // 이 사이트의 기존 줄 전부(줄 수가 많지 않다). 올해 이력에서는 걸리지 않은 줄을 끄는 데도 쓴다.
  const existing = new Map<string, ExistingRow>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(OVERSEAS_TABLE)
      .select("id, doc_key, is_active, published_on, first_seen_at, item_nos, matched_terms, version_label, effective_on")
      .eq("source", source)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`표 읽기 실패: ${error.message}`);
    for (const r of data ?? []) existing.set(String(r.doc_key), r as ExistingRow);
    if ((data ?? []).length < 1000) break;
  }
  // 베트남 정부 전자관보(63단계): vn-vanban 에 같은 문서 번호가 켜진 줄로 있으면 넣지 않는다(한 줄로 보이게, 화면도 같은 번호면 숨김)
  // 70단계: 같은 번호 문서를 부속표까지 읽었으면 그 결과로 vn-vanban 줄(단어로만 걸린 줄)을 고친다(vanbanPatchFromAnnex)
  const vanbanDates = new Map<number, string | null>();
  const vanbanPatches: { id: number; patch: { item_nos: number[]; matched_terms: string[] } }[] = [];
  if (source === "vn-congbao") {
    const vanban = await loadVanbanRows(db);
    const before = run.found.length;
    run.found = run.found.filter((d) => {
      const row = vanban.get(normDocNo(congbaoNumberOf(d.docType)));
      if (!row) return true;
      const date = vanbanDateFromGazette(row, d.docType, d.effectiveOn);
      if (date && !opts.crossCheck) vanbanDates.set(row.id, vanbanDates.has(row.id) && vanbanDates.get(row.id) !== date ? null : date);
      const patch = vanbanPatchFromAnnex(row, d);
      if (patch) vanbanPatches.push({ id: row.id, patch });
      return false;
    });
    run.dupSkipped = before - run.found.length;
    run.vanbanPatched = vanbanPatches.length;
  }
  // 70단계: EU 새 문서 중 규제 단어로만 걸린 것은 본문을 1번 읽어 품목 줄로 바꾸거나 숨긴다(dry-run 에서도 읽어 보여 준다)
  if (source === "eu-cellar" && !loadHistory) {
    run.euBody = await readEuBodies(run, run.found.filter((d) => !existing.has(d.docKey)));
  }
  run.newDocs = run.found.filter((d) => !existing.has(d.docKey));
  const back = loadHistory ? [] : run.found.filter((d) => existing.get(d.docKey)?.is_active === false); // 꺼져 있다가 다시 걸린 줄
  // 새 개정(매일): 켜진 줄인데 개정 표시(스웨덴 부제)가 바뀐 줄
  const revised = loadHistory
    ? []
    : run.found.filter((d) => {
        const row = existing.get(d.docKey);
        return row?.is_active && d.versionLabel !== undefined && (d.versionLabel ?? null) !== (row.version_label ?? null);
      });
  // 공포일이 바뀐 켜진 줄(베트남만): 시행일을 다시 묻고 공포일·시행일을 고친다
  const redated = REFETCH_ON_DATE_CHANGE.includes(source)
    ? run.found.filter((d) => {
        const row = existing.get(d.docKey);
        return row?.is_active && d.publishedOn && row.published_on && d.publishedOn !== row.published_on;
      })
    : [];
  run.reactivated = back.length;
  run.revised = revised.length;
  // 86단계: 인도 표준국 시행 예정 줄의 시행일이 바뀜 → 종류(늦춰지면 시행일 연기, 당겨지면 시행일 변경)·이전 시행일을 적고,
  // 처음 본 날은 바뀐 것을 찾은 시각(공포일이 아니라)이라 카드·메일에 한 번 들어간다. 같은 날짜로 다시 돌면 revised 가 아니라 그대로
  const bisChanged = new Set<string>();
  if (source === "in-bis") {
    for (const d of revised) if (isBisUpcomingKey(d.docKey) && markEnforcementChange(d, existing.get(d.docKey)?.version_label ?? null)) bisChanged.add(d.docKey);
    run.bisEnforcementChanges = revised.filter((d) => bisChanged.has(d.docKey)).map((d) => `${d.docKey} ${d.effectiveSource ?? "-"} → ${d.effectiveOn ?? "-"} (${d.docType})`);
  }
  run.redated = redated.length;
  // 시행일을 따로 묻는 사이트: 새 문서·다시 걸린 줄·새 개정·(베트남) 공포일이 바뀐 줄만(dry-run 에서도 물어 보여 준다)
  await fillNewEffective(run, [...run.newDocs, ...back, ...revised, ...redated]);
  const refetched = new Set(redated.map((d) => d.docKey));

  // 올해 이력: 기존 줄 처리 계획
  const refresh: { row: ExistingRow; doc: FoundDoc }[] = [];
  const off: { row: ExistingRow; why: "old" | "notFound" | "oldYear" }[] = [];
  if (loadHistory) {
    const foundKeys = new Map(run.found.map((d) => [d.docKey, d]));
    for (const row of existing.values()) {
      const doc = foundKeys.get(row.doc_key);
      if (doc) refresh.push({ row, doc });
      else if (row.is_active && !partialItems) {
        // 품목을 줄인 올해 이력(--item)은 다른 품목 줄을 끄지 않는다
        const why = source === "se-riksdag" ? "oldYear" : row.published_on && row.published_on >= since ? "notFound" : "old";
        // 연도와 상관없이 목록 전부를 기준으로 두는 사이트(인도)는 공포일이 since 전이어도 끄지 않는다(목록에서 사라진 줄만 끔)
        if (why === "old" && run.site.allYears) continue;
        off.push({ row, why });
      }
    }
    const canTurnOff = run.errors.length === 0;
    run.history = {
      refreshed: refresh.length,
      publishedChanged: refresh.filter((x) => x.doc.publishedOn && x.doc.publishedOn !== x.row.published_on).length,
      itemsChanged: refresh.filter((x) => !sameItems(x.row.item_nos, x.doc.itemNos)).length,
      offOld: canTurnOff ? off.filter((x) => x.why === "old").length : 0,
      offNotFound: canTurnOff ? off.filter((x) => x.why === "notFound").length : 0,
      offOldYear: canTurnOff ? off.filter((x) => x.why === "oldYear").length : 0,
      offExamples: canTurnOff ? off.filter((x) => x.why === "notFound").slice(0, 5).map((x) => x.row.doc_key) : [],
    };
    if (!canTurnOff) off.length = 0; // 실패가 있으면 끄지 않는다(못 찾은 것이 실패 때문일 수 있다)
  }
  // 9단계: 베트남 전자관보는 기존 시행일을 지우거나 덮지 않는다(빈 칸만, 목록에서 읽은 올바른 날짜로). 처음 본 날은 그대로라 카드·메일에 다시 오르지 않는다
  const congbaoEff = (row: ExistingRow, d: OverseasDoc): Record<string, unknown> => congbaoEffectivePatch(row.effective_on, d);
  const effFill =
    source === "vn-congbao" && !loadHistory && !opts.crossCheck ? congbaoEffectiveFill(run.found, existing, new Set([...back, ...revised].map((d) => d.docKey))) : [];
  if (source === "vn-congbao") run.effectiveFilled = effFill.length;
  if (dryRun) return;

  for (const [id, date] of vanbanDates) {
    if (!date) continue;
    const { data, error } = await db.from(OVERSEAS_TABLE)
      .update({ effective_on: date, effective_source: "베트남 전자관보", effective_on_multi: false })
      .eq("id", id).eq("source", "vn-vanban").eq("is_active", true).is("effective_on", null).select("id");
    if (error) throw new Error("베트남 전자관보 시행일 보완 실패: " + error.message);
    run.effectiveFilled = (run.effectiveFilled ?? 0) + (data?.length ?? 0);
  }
  for (const { id, patch } of vanbanPatches) {
    const { error } = await db.from(OVERSEAS_TABLE).update(patch).eq("id", id);
    if (error) throw new Error(`베트남 법령문서 줄 고치기 실패: ${error.message}`);
  }

  const rows = run.newDocs.map((d) => ({
    source,
    country: run.site.country,
    doc_key: d.docKey,
    title: d.title,
    doc_type: d.docType,
    issuer: d.issuer,
    published_on: d.publishedOn,
    enacted_on: d.enactedOn ?? null,
    version_label: d.versionLabel ?? null,
    date_basis: d.dateBasis ?? null,
    ...(d.summary !== undefined ? { summary: d.summary } : {}), // KOTRA 요약(다른 사이트는 칸을 건드리지 않음)
    ...effectiveCols(d),
    url: d.url,
    item_nos: [...d.itemNos].sort((a, b) => a - b),
    matched_terms: d.matchedTerms,
    // 처음 본 날: 올해 이력·처음 검색하는 추가 품목·연도 상관없는 사이트(인도)는 공포일 09:00, 그 밖(매일)은 찾은 시각
    first_seen_at: firstSeenFor(d, loadHistory || onlyFirstSearch(d) || Boolean(run.site.allYears), seenAt),
    last_seen_at: seenAt,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db.from(OVERSEAS_TABLE).insert(rows.slice(i, i + 200));
    if (error) throw new Error(`새 문서 저장 실패: ${error.message}`);
  }
  if (loadHistory) {
    // 걸린 기존 줄: 처음 본 날·공포일·시행일·품목을 이번 기준으로, 켜기.
    for (const { row, doc } of refresh) {
      // 품목을 줄인 올해 이력(--item)은 관련 품목·걸린 말을 기존 줄과 합친다(다른 품목을 지우지 않게)
      const itemNos = partialItems ? [...new Set([...(row.item_nos ?? []), ...doc.itemNos])] : doc.itemNos;
      const terms = partialItems ? [...new Set([...(row.matched_terms ?? []), ...doc.matchedTerms])] : doc.matchedTerms;
      const patch: Record<string, unknown> = {
        is_active: true,
        last_seen_at: seenAt,
        item_nos: [...itemNos].sort((a, b) => a - b),
        matched_terms: terms,
        ...dateCols(doc),
        ...(doc.summary !== undefined ? { summary: doc.summary } : {}),
      };
      if (source === "vn-congbao") Object.assign(patch, congbaoEff(row, doc));
      else if (doc.effectiveOn || refetched.has(doc.docKey)) Object.assign(patch, effectiveCols(doc));
      if (doc.seenAt) patch.first_seen_at = doc.seenAt;
      else if (doc.historyDate !== null) patch.first_seen_at = historyFirstSeen(doc, row.first_seen_at);
      const { error } = await db.from(OVERSEAS_TABLE).update(patch).eq("id", row.id);
      if (error) throw new Error(`기존 줄 고치기 실패: ${error.message}`);
    }
    await updateRows(db, off.map((x) => x.row.id), { is_active: false }, "기존 줄 끄기");
  } else {
    const changed = new Set([...back, ...revised, ...redated].map((d) => d.docKey));
    const seen = run.found.filter((d) => existing.get(d.docKey)?.is_active && !changed.has(d.docKey)).map((d) => existing.get(d.docKey)!.id);
    await updateRows(db, seen, { last_seen_at: seenAt }, "last_seen_at 고치기");
    // 9단계: 베트남 전자관보 기존 줄 중 시행일이 빈 줄은 목록 1쪽의 시행일만 채운다(빈 칸일 때만, 처음 본 날은 그대로)
    for (const d of effFill) {
      const row = existing.get(d.docKey)!;
      const { error } = await db.from(OVERSEAS_TABLE).update(effectiveCols(d)).eq("id", row.id).is("effective_on", null);
      if (error) throw new Error(`시행일 채우기 실패: ${error.message}`);
    }
    // 공포일이 바뀐 켜진 줄(베트남): 공포일·시행일만 고친다(처음 본 날은 그대로)
    for (const d of redated.filter((x) => !back.includes(x) && !revised.includes(x))) {
      const row = existing.get(d.docKey)!;
      const { error } = await db
        .from(OVERSEAS_TABLE)
        .update({ last_seen_at: seenAt, published_on: d.publishedOn,
          ...(source === "vn-vanban" && row.effective_on ? {} : effectiveCols(d)) })
        .eq("id", row.id);
      if (error) throw new Error(`공포일이 바뀐 줄 고치기 실패: ${error.message}`);
    }
    // 꺼져 있다가 다시 걸린 줄·새 개정: 켜고, 처음 본 날을 새로(새 문서처럼 보인다). 시행일도 새로 읽은 값.
    for (const d of [...back, ...revised]) {
      const row = existing.get(d.docKey)!;
      const patch: Record<string, unknown> = {
        is_active: true,
        // 86단계: 인도 표준국 시행일 변경은 찾은 시각(카드·메일 한 번)
        first_seen_at: bisChanged.has(d.docKey) ? seenAt : firstSeenFor(d, Boolean(run.site.allYears), seenAt),
        last_seen_at: seenAt,
        item_nos: [...d.itemNos].sort((a, b) => a - b),
        matched_terms: d.matchedTerms,
        ...dateCols(d),
        ...(source === "vn-congbao" ? congbaoEff(row, d) : d.effectiveOn !== undefined ? effectiveCols(d) : {}),
        ...(bisChanged.has(d.docKey) ? { doc_type: d.docType } : {}),
      };
      const { error } = await db.from(OVERSEAS_TABLE).update(patch).eq("id", row.id);
      if (error) throw new Error(`다시 걸린 줄·새 개정 고치기 실패: ${error.message}`);
    }
  }
  // 본문 확인 기억(중국 2곳): 이번에 본문을 받은 문서(걸리지 않은 문서도). 다시 본 문서는 고친다.
  for (let i = 0; i < run.bodyChecks.length; i += 200) {
    const rowsB = run.bodyChecks.slice(i, i + 200).map((r) => ({ ...r, checked_at: seenAt }));
    const { error } = await db.from(BODY_CHECKS_TABLE).upsert(rowsB, { onConflict: "source,doc_key" });
    if (error) throw new Error(`본문 확인 기억 저장 실패: ${error.message}`);
  }
  run.saved = true;
}

/** 9단계: 베트남 전자관보 기존 줄의 시행일 칸 고치기 값. 저장된 시행일이 비었고 새 값이 올바른 날짜일 때만, 아니면 빈 객체(덮거나 지우지 않음) */
export function congbaoEffectivePatch(stored: string | null, d: Pick<OverseasDoc, "effectiveOn">): Record<string, unknown> {
  return !stored && d.effectiveOn ? { effective_on: d.effectiveOn, effective_on_multi: false, effective_source: null } : {};
}

/** 9단계: 매일 확인에서 다시 본 켜진 vn-congbao 줄 중 시행일이 비었고 이번에 목록 1쪽 시행일이 붙은 문서(시행일 칸만 고친다) */
export function congbaoEffectiveFill<T extends Pick<OverseasDoc, "docKey" | "effectiveOn">>(
  found: readonly T[],
  existing: ReadonlyMap<string, { is_active: boolean; effective_on: string | null }>,
  skip: ReadonlySet<string> = new Set(),
): T[] {
  return found.filter((d) => {
    const row = existing.get(d.docKey);
    return Boolean(row?.is_active && !row.effective_on && d.effectiveOn && !skip.has(d.docKey));
  });
}

/** 실행 기록 note: 호출 수·시간·찾은 문서·새 문서 */
export function runNote(run: SiteRun, since: string, loadHistory: boolean): string {
  if (run.skippedReason) return `${loadHistory ? "올해 이력 " : ""}건너뜀: ${run.skippedReason}`;
  // 106단계: 수집은 했지만 시간 상한으로 비교·저장을 건너뜀. 상태 글자(갱신 시각 등)는 넣지 않는다 → 다음 날 지난 성공 기록의 상태로 다시 비교
  if (run.timeSkipped) return `${OVERSEAS_TIME_SKIP_NOTE}(수집 호출 ${run.calls}번·${run.seconds}초는 했지만 비교·저장을 건너뜀)`;
  // 111단계: 이 사이트의 수집 상한을 넘음. 상태 글자는 넣지 않는다(다음 날 지난 성공 기록의 상태로 다시)
  if (run.siteTimedOut) return `${run.client.timedOut ?? "시간 초과"}(수집 호출 ${run.calls}번·${run.seconds}초, 비교·저장을 건너뜀)`;
  const parts = [
    `${loadHistory ? "올해 이력" : "매일"} ${since} 이후`,
    `호출 ${run.calls}번(상한 ${run.site.maxRequests}, 다시 시도 ${run.retries})`,
    `${run.seconds}초`,
    `품목 ${run.queriedItems}개${run.skippedItems.length ? `(이름 없어 건너뜀 ${run.skippedItems.length}개)` : ""}`,
  ];
  if (run.itc) {
    // 미국 무역위원회 조사(46단계): "ITC 갱신 …", "품목목록 …" 은 다음 실행이 읽는다
    parts.push(itcNote(run.itc, run.itcPlan));
    return parts.join(", ");
  }
  if (run.measures) {
    // EU 수입 조치(44단계): "A2M 갱신 …", "HS목록 …" 은 다음 실행이 읽는다
    parts.push(measureNote(run.measures, run.measurePlan));
    if (run.capNote) parts.push(run.capNote);
    return parts.join(", ");
  }
  if (run.laws) {
    parts.push(`법령 ${run.laws.length}개(걸린 품목 ${[...new Set(run.laws.flatMap((l) => l.hits.map((h) => h.no)))].join(",") || "없음"})`);
    if (run.lawPlan) parts.push(`기준 저장 ${run.lawPlan.baseline} · 개정일 바뀜 ${run.lawPlan.changed}${loadHistory ? ` · 올해 개정 줄 ${run.lawPlan.history}` : ""}`);
  } else if (run.listSize !== null) parts.push(`목록 ${run.listSize}줄`);
  parts.push(`찾은 문서 ${run.found.length}건`);
  if (run.newDocs) parts.push(`새 문서 ${run.newDocs.length}건`);
  if (run.reactivated) parts.push(`다시 켠 줄 ${run.reactivated}건`);
  if (run.revised) parts.push(`새 개정 ${run.revised}건`);
  if (run.bisEnforcementChanges?.length) parts.push(`시행일 바뀜 ${run.bisEnforcementChanges.length}건(${run.bisEnforcementChanges.join("; ")})`);
  if (run.redated) parts.push(`공포일 바뀜 ${run.redated}건`);
  if (run.dupSkipped) parts.push(`베트남 법령문서와 같은 번호라 뺌 ${run.dupSkipped}건`);
  if (run.annexOpened) parts.push(`부속표 연 문서 ${run.annexOpened}건`);
  if (run.vanbanPatched) parts.push(`같은 번호 법령문서 줄 ${run.vanbanPatched}건 부속표 결과로 고침`);
  if (run.euBody && (run.euBody.opened || run.euBody.skipped)) {
    const b = run.euBody;
    parts.push(`본문 읽기 ${b.opened}건(품목 ${b.items} · 품목 없음 ${b.none} · 못 읽음 ${b.failed}${b.skipped ? ` · 상한으로 안 엶 ${b.skipped}` : ""})`);
  }
  if (run.congbaoLastId) parts.push(`${CONGBAO_LAST_ID_NOTE} ${run.congbaoLastId}`);
  if (run.effectiveNote) parts.push(run.effectiveNote);
  if (run.effectiveFilled) parts.push(`시행일만 채운 기존 줄 ${run.effectiveFilled}건`);
  if (run.clpSeen) {
    parts.push(run.clpBaseline ? `CLP 개정 첫 기준 ${run.clpSeen.length}건(본문 열지 않음)` : `CLP 새 개정 ${run.clpNew ?? 0}건(본문 ${run.clpOpened ?? 0}번)`);
    parts.push(clpSeenNote(run.clpSeen));
  }
  const h = run.history;
  if (h) {
    parts.push(`기존 줄 고침 ${h.refreshed}건(공포일 ${h.publishedChanged}, 품목 ${h.itemsChanged})`);
    const offs = h.offOld + h.offNotFound + h.offOldYear;
    if (offs) parts.push(`끔 ${offs}건(공포일 ${since} 전 ${h.offOld}, 이번에 안 걸림 ${h.offNotFound}, 올해 개정 아님 ${h.offOldYear})`);
  }
  if (run.effectiveFetches) parts.push(`시행일 조회 ${run.effectiveFetches}번`);
  if (run.bodyFetches || run.bodyFromMemory) {
    parts.push(`본문 받음 ${run.bodyFetches}건(기억 다시 씀 ${run.bodyFromMemory}건${run.bodyNotFound ? `, 본문 못 찾음 ${run.bodyNotFound}건` : ""})`);
  }
  if (run.capNote) parts.push(run.capNote);
  return parts.join(", ");
}

/** 그 사이트의 마지막 성공 실행 날(서울 YYYY-MM-DD). 없으면 null */
async function lastSuccessDay(db: SupabaseClient, source: OverseasSource): Promise<string | null> {
  const { data, error } = await db
    .from("collection_runs")
    .select("started_at")
    .eq("source", OVERSEAS_RUN_PREFIX + source)
    .eq("success", true)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  const at = data?.[0]?.started_at;
  return at ? seoulDaysAgo(0, new Date(String(at))) : null;
}

/** 본문 확인 기억 읽기(그 사이트 전부) */
async function loadBodyMemory(db: SupabaseClient, source: OverseasSource): Promise<Map<string, BodyCheckRow>> {
  const out = new Map<string, BodyCheckRow>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from(BODY_CHECKS_TABLE)
      .select("source, doc_key, found_body, name_hits, rule_hits, snippets, effective_on, effective_on_multi, effective_source")
      .eq("source", source)
      .order("id")
      .range(from, from + 999);
    if (error) throw new Error(`본문 확인 기억 읽기 실패: ${error.message}`);
    for (const r of data ?? []) out.set(String(r.doc_key), r as BodyCheckRow);
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

export async function runOverseasCheck(opts: OverseasRunOptions): Promise<OverseasRunResult> {
  const startedAt = new Date();
  const t0 = Date.now();
  // 111단계: 별도 작업(일본·대만·EU 식품첨가물·영국 HSE·FSANZ·vbpl)의 시간 상한. 넘으면 그 작업만 저장하지 않고 실패 기록(상태 그대로).
  //   opts.timeLimitMs=null(상한 없음)이면 걸지 않는다. 별도 작업은 매일 실행에서만 돈다
  const jobTimeLimitMs = (source: string): number | null => (opts.timeLimitMs === null ? null : (JOB_TIME_LIMIT_MS[source] ?? SITE_TIME_LIMIT_MS));
  const { log } = opts;
  const loadHistory = opts.loadHistory ?? false;
  const since = opts.since ?? seoulDaysAgo(DAILY_LOOKBACK_DAYS);
  const items = opts.itemNos?.length ? opts.items.filter((i) => opts.itemNos!.includes(i.no)) : opts.items;
  const sites = opts.sources?.length ? SITES.filter((s) => opts.sources!.includes(s.source)) : SITES;
  const db = opts.sample ? null : opts.db;
  log(
    `== 해외 규제 ${loadHistory ? "올해 이력 불러오기" : "확인"} (${opts.sample ? "샘플 구현" : "실제 사이트"}${opts.dryRun ? ", dry-run: DB에 쓰지 않음" : ""}) ${since} 이후`,
  );
  log(`사이트 ${sites.length}곳, 품목 ${items.length}개${opts.itemNos?.length ? ` (시험: ${items.map((i) => i.no).join(",")})` : ""}`);
  // 추가 품목 해외 검색 이름: "조회 실패"·"조회 전"만 하루 5품목까지 다시 찾는다(dry-run 이면 찾기만, 표에 쓰지 않음)
  if (db) {
    try {
      const r = await refreshPendingNames({ db, items, dryRun: opts.dryRun, sample: opts.sample, log });
      // 70단계: 이름·다른 이름이 바뀐 품목은 화학 전반으로 남겨 둔 줄을 새 이름으로 다시 맞춘다(품목 추가 때와 같은 broad-rematch, 요청 없음)
      for (const no of r.changedNos) {
        const item = items.find((i) => i.no === no);
        if (!item || opts.dryRun) continue;
        try {
          // 110단계 3번: 기록표에 "화학 전반 맞추기"를 남겨, 그 품목을 빼면 되돌린다(바꾼 사람 = 매일 해외 확인)
          const n = await applyBroadRematch(db, item, await planBroadRematch(db, item), "매일 해외 확인");
          if (n) log(`  ${no}. ${item.nameKo}: 화학 전반 줄 ${n}건에 관련 품목을 채움`);
        } catch (e) {
          log(`  ${no}. ${item.nameKo}: 화학 전반 줄 다시 맞추기 실패(${errText(e)})`);
        }
      }
    } catch (e) {
      log(`해외 검색 이름 다시 찾기 실패: ${errText(e)}`);
    }
  }
  const noNames = items.filter((i) => !hasAnyName(i)).map((i) => `${i.no}. ${i.nameKo}`);
  if (noNames.length) log(`외국어 이름이 없는 품목(미국·영국 CAS 검색만): ${noNames.join(", ")}`);
  // 이름이 새로 생겨 처음 검색하는 추가 품목: 그 품목으로만 찾은 새 문서는 공포일 기준으로 저장(카드·[최근 7일]에 몰리지 않게)
  const firstSearch = new Set(items.filter((i) => i.custom && i.overseasNames && !i.overseasNames.searchedAt && hasAnyName(i)).map((i) => i.no));
  if (firstSearch.size) log(`이름으로 처음 검색하는 추가 품목(지난 문서는 공포일 기준으로 저장): ${[...firstSearch].join(", ")}`);
  const partialItems = Boolean(opts.itemNos?.length);
  // 올해 이력(대량 요청): 오스트리아는 현지 밤에만, 호주는 현지 낮을 피한다. 안 되면 그 사이트만 건너뛰고 알린다.
  const blocked = new Map(
    sites.map((s) => [
      s.source,
      // EU 수입 조치(44단계)는 지금 걸린 조치만 보므로 올해 이력이 없다
      loadHistory && s.source === "eu-a2m"
        ? "EU 수입 조치는 올해 이력이 없음(지금 걸린 조치만 봄)"
        : loadHistory && s.source === "us-itc"
          ? "미국 무역위원회 조사는 올해 이력이 없음(파일 전체를 기준으로 봄)"
          : loadHistory && !opts.sample
            ? bulkWindowBlock(s.source)
            : null,
    ]),
  );
  for (const [s, why] of blocked) if (why) log(`건너뜀 [${s}] ${why}`);

  // 본문 확인 기억(중국 2곳): 표에서 미리 읽는다. dry-run 에서 표가 아직 없으면(새 표 적용 전) 빈 기억으로 본다.
  const memories = new Map<OverseasSource, Map<string, BodyCheckRow> | null>();
  for (const s of sites) {
    const adapter = getOverseasAdapter(s.source, opts.sample);
    if (!adapter.fetchBody) continue;
    if (!db) {
      memories.set(s.source, new Map());
      continue;
    }
    try {
      memories.set(s.source, await loadBodyMemory(db, s.source));
    } catch (e) {
      if (!opts.dryRun) throw e;
      log(`본문 확인 기억을 읽지 못해 빈 기억으로 봅니다(dry-run): ${errText(e)}`);
      memories.set(s.source, new Map());
    }
  }

  // EU 수입 조치(44단계): 지난 성공 실행의 갱신 시각·HS 목록과 확인된 CELEX. 못 읽으면(표 적용 전 등) 전부 묻는다
  let measureState: MeasureState | null = null;
  if (db && sites.some((s) => s.source === "eu-a2m") && !blocked.get("eu-a2m")) {
    try {
      measureState = await loadMeasureState(db);
    } catch (e) {
      log(`EU 수입 조치 지난 상태를 읽지 못해 전부 묻습니다: ${errText(e)}`);
    }
  }

  // 미국 무역위원회 조사(46단계): 지난 성공 실행의 Last-Modified·품목 목록. 못 읽으면 파일을 받는다
  let itcState: ItcState | null = null;
  if (db && sites.some((s) => s.source === "us-itc") && !blocked.get("us-itc")) {
    try {
      itcState = await loadItcState(db);
    } catch (e) {
      log(`미국 무역위원회 지난 상태를 읽지 못해 파일을 받습니다: ${errText(e)}`);
    }
  }

  // 인도 관보(48단계): 매일은 지난 성공 실행 날 하루 전부터(최근 목록이 거기까지 닿지 않으면 검색으로 채움).
  // 지난 성공 실행이 없으면(처음) 최근 목록만. 올해 이력은 since 부터 검색으로 채운다.
  const egazette = { since, fill: loadHistory };
  if (!loadHistory && sites.some((s) => s.source === "in-egazette")) {
    const last = db ? await lastSuccessDay(db, "in-egazette").catch(() => null) : null;
    if (last) {
      egazette.since = seoulDaysAgo(1, new Date(`${last}T12:00:00+09:00`));
      egazette.fill = true;
    }
    log(`인도 관보: ${last ? `지난 성공 ${last} → ${egazette.since} 이후(빠진 날은 검색으로 채움)` : "지난 성공 실행 없음 → 최근 목록만"}`);
  }

  // 베트남 전자관보(65단계): 매일은 지난 성공 실행의 마지막 문서 번호보다 큰 문서만 새 문서로 보고 부속표를 연다(기록이 없으면 그날 RSS 의 수출 문서 모두)
  // EU CLP 부속서 VI(68단계): 매일만. 지난 성공 실행의 이미 본 CLP 개정(없으면 null = 첫날 기준만). 읽지 못하면 감시를 건너뛴다(undefined)
  let clpSeen: string[] | null | undefined;
  if (!loadHistory && db && sites.some((s) => s.source === "eu-cellar")) {
    try {
      clpSeen = await loadClpSeen(db);
      log(`EU CLP: ${clpSeen ? `이미 본 개정 ${clpSeen.length}건` : "기록 없음 → 오늘 목록을 기준으로만 채움"}`);
    } catch (e) {
      log(`EU CLP: 실행 기록을 읽지 못해 오늘은 건너뜀(${errText(e)})`);
    }
  }
  const congbaoAfterId =
    !loadHistory && db && sites.some((s) => s.source === "vn-congbao") ? await loadCongbaoLastId(db).catch(() => null) : null;
  if (congbaoAfterId != null) log(`베트남 전자관보: 지난 성공 실행의 마지막 문서 번호 ${congbaoAfterId} 보다 큰 수출 문서만 부속표를 연다`);

  // 베트남 국가 법률 DB(vbpl.vn, 12단계): 이미 저장한 베트남 문서의 효력 상태·시행일 보조 확인. 사이트들과 동시에 돈다(매일 약 10~15초, 일요일 전체 확인 약 45초).
  // 매일 실행(사이트·품목을 줄이지 않은 실제 실행)에서만. 짝 표가 없으면(migration 전) 실제 실행은 요청 없이 건너뛴다(vn-vbpl.ts).
  const vbplTask: Promise<VbplRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runVbplCheck({
          db,
          timeLimitMs: jobTimeLimitMs("vn-vbpl"), // 111단계
          adapter: createVbplReal(),
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: VBPL_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`베트남 국가 법률 DB 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;
  // 일본 세관(88단계): 새 소식·특수관세·사전교시 회답. 사이트들과 동시에 돈다(매일 약 6~8번, 약 15~20초). 조건은 vbpl 과 같다.
  // 출처 제약(migration 전)에 걸리면 저장하지 않고 실행 기록도 남기지 않는다(jp-customs.ts).
  const customsTask: Promise<CustomsRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runCustomsCheck({
          db,
          timeLimitMs: jobTimeLimitMs("jp-customs"), // 111단계
          adapter: createCustomsReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: CUSTOMS_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`일본 세관 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 일본 농림수산성 비료 고시·통지(90단계): 목록 1번. 조건은 vbpl·세관과 같다. 출처 제약(migration 전)에 걸리면 저장·기록 없이 건너뛴다(jp-maff.ts)
  const maffTask: Promise<MaffRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runMaffCheck({
          db,
          timeLimitMs: jobTimeLimitMs("jp-maff"), // 111단계
          adapter: createMaffReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: MAFF_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`일본 농림수산성 비료 고시 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 일본 후생노동성 직장 화학물질 대책 新着(91단계): 화면 1번 + 남길 새 줄 상세. 조건·migration 전 처리는 농수성과 같다(jp-mhlw.ts)
  const mhlwTask: Promise<MhlwRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runMhlwCheck({
          db,
          timeLimitMs: jobTimeLimitMs("jp-mhlw"), // 111단계
          adapter: createMhlwReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: MHLW_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`일본 후생노동성 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 일본 NITE-CHRIP 업데이트 이력(92단계): 이력 1번 + 새 회차 날만 별지 1번(3.5초 간격). 첫 실행은 상태만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀(jp-nite.ts)
  const niteTask: Promise<NiteRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runNiteCheck({
          db,
          timeLimitMs: jobTimeLimitMs("jp-nite"), // 111단계
          adapter: createNiteReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: NITE_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`일본 NITE-CHRIP 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 대만 국제무역서 공고(93단계): RSS 1번 + 처음 보는 규정·통제·반덤핑 공고만 상세(+ "等N項"이면 明細表 PDF). 첫 실행은 상태만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀(tw-trade.ts)
  const twTradeTask: Promise<TwTradeRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runTwTradeCheck({
          db,
          timeLimitMs: jobTimeLimitMs("tw-trade"), // 111단계
          adapter: createTwTradeReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: TW_TRADE_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`대만 국제무역서 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 대만 關務署(94단계): 반덤핑 목차 1번(+표 날짜가 바뀐 날 표 4개) + 업무 공고 1쪽(새 줄 10줄이면 2쪽) + 규칙 회신 1쪽. 첫 실행은 반덤핑 기억·상태만. migration 전이면 저장·기록 없이 건너뜀(tw-customs.ts)
  const twCustomsTask: Promise<TwCustomsRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runTwCustomsCheck({
          db,
          timeLimitMs: jobTimeLimitMs("tw-customs"), // 111단계
          adapter: createTwCustomsReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: TWC_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`대만 關務署 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 대만 화학물질관리서(96단계): 환경부 실질 법규 1쪽 + 초안 1쪽 + 소식 2 + 57종 목록 1(+ 남길 새 소식 상세). 첫 실행은 57종 기억·상태만. migration 전이면 저장·기록 없이 건너뜀(tw-cha.ts)
  const twChaTask: Promise<TwChaRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runTwChaCheck({
          db,
          timeLimitMs: jobTimeLimitMs("tw-cha"), // 111단계
          adapter: createTwChaReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: TW_CHA_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`대만 화학물질관리서 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 일본 소비자청 식품첨가물(97단계): 첫 화면(통지) 1 + 고시문 화면 1(+ 새 고시마다 신구대조표 PDF 1). 첫 실행은 상태만. migration 전이면 저장·기록 없이 건너뜀(jp-caa.ts)
  const jpCaaTask: Promise<JpCaaRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runJpCaaCheck({
          db,
          timeLimitMs: jobTimeLimitMs("jp-caa"), // 111단계
          adapter: createJpCaaReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: JP_CAA_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`일본 소비자청 식품첨가물 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // EU 식품첨가물 DB(98단계): 월요일(또는 지난번 받은 지 7일·실패 다음 날)만 전체 목록 1요청(상한 120초), 다른 날은 요청 0. migration 전이면 저장·기록 없이 건너뜀(eu-food-additives.ts)
  const eufaTask: Promise<EufaRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runEufaCheck({
          db,
          timeLimitMs: jobTimeLimitMs("eu-food-additives"), // 111단계
          adapter: createEufaReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: EUFA_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`EU 식품첨가물 DB 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 영국 HSE 화학물질 목록 4개(99단계): 목록 화면 4번(2.5초 간격, 엑셀은 받지 않음). 첫 실행은 기억만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀(uk-hse.ts)
  const ukHseTask: Promise<HseRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runHseCheck({
          db,
          timeLimitMs: jobTimeLimitMs("uk-hse"), // 111단계
          adapter: createHseReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: UK_HSE_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`영국 HSE 화학물질 목록 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 호주·뉴질랜드 식품기준청 FSANZ(102단계): RSS 4번(조건부 요청, 안 바뀐 날은 304). 첫 실행은 기억만. 출처 제약(migration 전)이면 저장·기록 없이 건너뜀(au-fsanz.ts)
  const fsanzTask: Promise<FsanzRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runFsanzCheck({
          db,
          timeLimitMs: jobTimeLimitMs("au-fsanz"), // 111단계
          adapter: createFsanzReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          log,
          record: (x) => recordCollectionRun({ source: FSANZ_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`호주·뉴질랜드 식품기준청 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  // 베트남 정부 포털 법령 초안(105단계, 11단계 코드): 목록 첫 화면 1번 + 관련 초안 새 번호 상세(2.5초 간격). 60초 상한(넘으면 그날 건너뛰고 실패 기록), 실패해도 다른 출처는 그대로(vn-drafts.ts)
  const vnDraftsTask: Promise<DraftRunResult | null> | null =
    db && !opts.sample && !loadHistory && !opts.sources?.length && !opts.itemNos?.length
      ? runDraftCheck({
          db,
          adapter: createDraftReal(),
          items: opts.items,
          dryRun: opts.dryRun,
          timeLimitMs: DRAFT_TIME_LIMIT_MS,
          log,
          record: (x) => recordCollectionRun({ source: DRAFT_RUN_SOURCE, ...x }),
        }).catch((e) => {
          log(`베트남 정부 포털 법령 초안 확인 실패: ${errText(e)}`);
          return null;
        })
      : null;

  const runs = await Promise.all(
    sites.map((s) =>
      collectSite(
        s,
        items,
        opts.sample,
        s.source === "in-egazette" ? egazette.since : since,
        blocked.get(s.source) ?? "",
        memories.get(s.source) ?? null,
        Boolean(opts.recheckBody),
        s.source === "eu-a2m" ? measureState : null,
        s.source === "us-itc" ? itcState : null,
        // 베트남 전자관보(63단계): 매일은 RSS 1번, 올해 이력은 게재 문서 목록을 since 까지 쪽 넘김
        s.source === "in-egazette"
          ? { fill: egazette.fill }
          : s.source === "vn-congbao"
            ? { fill: loadHistory, ...(congbaoAfterId != null ? { afterId: congbaoAfterId } : {}) }
            : s.source === "eu-cellar" && !loadHistory
              ? { clpSeen: clpSeen }
              : {},
        opts.items,
        // 111단계: 매일 실행만 사이트마다 수집 시간 상한(올해 이력·opts.timeLimitMs=null 이면 없음)
        !loadHistory && opts.timeLimitMs !== null ? siteTimeLimitMs(s) : null,
      ),
    ),
  );

  const seenAt = new Date().toISOString();
  const today = seoulDaysAgo(0);
  // 106단계: 전체 시간 상한(매일 270초, 올해 이력은 없음)
  const timeLimit = opts.timeLimitMs === undefined ? (loadHistory ? null : OVERSEAS_TIME_LIMIT_MS) : opts.timeLimitMs;
  const outOfTime = () => timeLimit != null && Date.now() - t0 >= timeLimit;
  const stages: OverseasStages = { collect: Math.round((Date.now() - t0) / 100) / 10, save: 0, extraWait: 0, translate: null, timeLimit: timeLimit == null ? null : timeLimit / 1000, timeSkipped: [], translateSkipped: null };
  const tSave = Date.now();
  for (const run of runs) {
    if (run.skippedReason) continue; // 요청하지 않았으니 비교·기록도 하지 않는다
    if (run.client.timedOut) {
      // 111단계: 이 사이트만 수집 상한을 넘었다. 받다 만 결과로 비교·저장하지 않는다(표·상태 그대로 → 다음 날 다시). 다른 사이트는 그대로
      run.siteTimedOut = true;
      run.errors = [run.client.timedOut];
      stages.timeSkipped.push(run.site.source);
    } else if (outOfTime()) {
      // 남은 사이트는 비교·저장하지 않는다(표·상태 그대로 → 다음 날 같은 변경을 다시 잡는다). 실행 기록은 실패로 남겨 상태를 읽는 쪽(성공 기록만)이 지난 상태를 쓰게
      run.timeSkipped = true;
      run.errors.push(OVERSEAS_TIME_SKIP_NOTE);
      stages.timeSkipped.push(run.site.source);
    } else if (db) {
      try {
        if (run.itc) {
          // 미국 무역위원회 조사: 갱신이 없으면 비교하지 않는다(표 그대로)
          if (!run.itc.skipped) {
            const r = await compareItc(db, run.itc, items, { dryRun: opts.dryRun, seenAt, today, partial: partialItems });
            run.itcPlan = r.plan;
            run.newDocs = [];
            run.saved = !opts.dryRun;
            run.itcDocs = r.docs;
          }
        } else if (run.adapter.fetchCases) {
          // 조회가 통째로 실패: 비교하지 않는다(실패는 실행 기록에 남는다)
        } else if (run.measures) {
          // EU 수입 조치: 갱신이 없으면 비교하지 않는다(표 그대로, 이번에 확인된 CELEX 만 적는다)
          if (run.measures.skipped) await saveCelexOnly(db, run.measures, opts.dryRun);
          else {
            const r = await compareEuMeasures(db, run.measures, items, { dryRun: opts.dryRun, seenAt, today, partial: partialItems });
            run.measurePlan = r.plan;
            run.newDocs = [];
            run.saved = !opts.dryRun;
          }
        } else if (run.adapter.fetchMeasures) {
          // EU 수입 조치 조회가 통째로 실패(갱신 시각부터 실패·사이트가 막음): 비교하지 않는다(실패는 실행 기록에 남는다)
        } else if (run.laws) await compareLaws(db, run, { dryRun: opts.dryRun, loadHistory, since, seenAt });
        else {
          // 2026-12-12: 사이트 수집 상한은 수집 시작부터 재므로, 다른 사이트를 기다린 뒤 여기서 묻는 시행일·본문이 늘 시간 초과가 될 수 있었다. 이 단계만의 시간을 새로 준다
          if (timeLimit != null) run.client.startPhase(Math.min(SAVE_PHASE_LIMIT_MS, timeLimit - (Date.now() - t0)));
          // 두 출처가 함께 성공한 정기 실행에서만 기존 문서의 빈 날짜를 교차 확인한다.
          const portal = run.site.source === "vn-congbao" && !loadHistory && !partialItems
            ? runs.find(r => r.site.source === "vn-vanban") : undefined;
          const crossCheck = !!portal && [portal, run].every(r => r.mode === "real" && !r.skippedReason
            && !r.timeSkipped && !r.siteTimedOut && !r.errors.length && !r.client.stopped && !r.client.capReached);
          const recent = crossCheck ? [...run.found] : [];
          await compareAndSave(db, run, { dryRun: opts.dryRun, loadHistory, since, seenAt, firstSearch, partialItems, crossCheck: !!portal && run.mode === "real" });
          if (portal && crossCheck && !outOfTime()) {
            const budget = Math.min(SAVE_PHASE_LIMIT_MS, timeLimit == null ? Infinity : timeLimit - (Date.now() - t0));
            portal.client.startPhase(budget);
            run.client.startPhase(budget);
            const before = portal.client.calls;
            const start = Date.now();
            try {
              const note = await checkVietnamDate(db, OVERSEAS_TABLE, portal.client, run.client, today, opts.dryRun, recent);
              if (note) run.effectiveNote = [run.effectiveNote, note].filter(Boolean).join("; ");
            } catch {
              run.errors.push("베트남 시행일 교차 조회 실패");
            } finally {
              run.calls = run.client.calls;
              run.retries = run.client.retries;
              run.seconds += Math.round((Date.now() - start) / 100) / 10;
              if (portal.client.calls > before) run.effectiveNote = [run.effectiveNote,
                `정부 포털 추가 요청 ${portal.client.calls - before}회`].filter(Boolean).join("; ");
            }
          }
        }
      } catch (e) {
        run.errors.push(`DB: ${errText(e)}`);
      }
    }
    if (db && !opts.dryRun) {
      await recordCollectionRun({
        source: OVERSEAS_RUN_PREFIX + run.site.source,
        startedAt,
        success: run.errors.length === 0,
        error: run.errors.length ? run.errors.join("\n").slice(0, 4000) : undefined,
        itemCount: run.found.length,
        note: runNote(run, since, loadHistory),
      });
    }
  }

  stages.save = Math.round((Date.now() - tSave) / 100) / 10;
  // 출력: 사이트마다
  log("");
  log("== 사이트마다");
  for (const run of runs) {
    log(`${run.site.siteKo} [${run.site.source}] ${run.mode === "sample" ? "(샘플) " : ""}${runNote(run, since, loadHistory)}${run.errors.length ? ` / 실패 ${run.errors.length}줄` : ""}`);
    for (const e of run.errors.slice(0, 5)) log(`    실패: ${e}`);
    if (run.history?.offExamples.length) log(`    이번에 안 걸려 끌 줄(예): ${run.history.offExamples.join(", ")}`);
    for (const h of run.bodyHits) log(`    남김: ${h.date ?? "-"} | ${h.title} | ${h.reasons.join(", ")} | 시행일 ${h.effective ?? "-"}`);
    // KOTRA 동향(중국·일본): 넣는 글과 빠진 글 모두(공개일 | 제목 | 걸린 단어·품목 또는 뺀 이유). 새 글이면 [새]
    if (run.refLog.length) {
      const fresh = new Set((run.newDocs ?? []).map((d) => d.title));
      const kept = run.refLog.filter((x) => x.kept);
      log(`    넣는 글 ${kept.length}건:`);
      for (const x of kept) log(`      ${x.date ?? "-"} | ${x.title} | ${x.why}${fresh.has(x.title) ? " [새]" : ""}`);
      log(`    빠진 글 ${run.refLog.length - kept.length}건:`);
      for (const x of run.refLog.filter((y) => !y.kept)) log(`      ${x.date ?? "-"} | ${x.title} | ${x.why}`);
    }
    for (const l of run.laws ?? []) {
      log(`    법령: ${l.lawId} | ${l.title} | 마지막 개정 ${l.lastAmendedOn ?? "-"} | ${l.hits.map((h) => `${h.no}번 "${h.snippet}"`).join(" / ") || "걸린 품목 없음"}`);
    }
    if (run.laws && run.newDocs) for (const d of run.newDocs) log(`    새 문서(법령 개정): ${d.publishedOn} | ${d.title} | 품목 ${d.itemNos.join(",")} | ${d.url}`);
    // EU 수입 조치(44단계): 조치마다 [기준|신설|종료|변경] HS | 원산지 | 조치 | 세율 | 회사별 | 시작~끝 | 근거 규정 → CELEX(확인됨이면 ✓) | 품목
    for (const m of run.measurePlan?.rows ?? []) {
      log(
        `    조치[${m.change ?? "그대로"}] ${m.hs6} | ${ORIGIN_KO[m.origin] ?? m.origin} | ${measureKo(m.measureName)}(${m.measureType}) | ${m.rate || "-"} | 회사별 ${m.companyRates || "-"}(${m.companyCount}) | ` +
          `${m.startOn ?? ""}~${m.endOn ?? ""} | ${m.regulationId} → ${m.celex || "-"}${m.celexOk ? " ✓" : ""} | 품목 ${m.itemNos.join(",")} | ${m.goodsDesc.slice(0, 60)}${m.before ? ` | 전: ${m.before}` : ""}`,
      );
    }
    // 미국 무역위원회 조사(46단계): 조사마다 [기준|새 조사|상태|일정|그대로] 조사 번호 | 한국어 | 단계·상태 | 시작 | 표결 | 결정 | 품목 | 제목
    {
      const nameOf = new Map(items.map((i) => [i.no, i.nameKo]));
      for (const c of run.itcPlan?.rows ?? []) {
        log(
          `    조사[${c.change ?? "그대로"}] ${c.invNo} | ${itcCaseKo(c, c.itemNos.map((n) => nameOf.get(n) ?? String(n)))} | ${c.phase} · ${itcStatusKo(c.status)} | ` +
            `시작 ${c.startOn ?? "-"} | 표결 ${c.voteOn ?? "-"} | 결정 ${c.determinationOn ?? "-"} | 품목 ${c.itemNos.join(",")} | ${c.title.slice(0, 90)}${c.before ? ` | 전: ${c.before}` : ""}`,
        );
      }
      for (const d of run.itcDocs ?? []) log(`    해외 문서 줄: ${String(d.doc_type)} | ${String(d.title)}`);
      if (run.itcPlan?.off) log(`    끌 조사 ${run.itcPlan.off}건(파일에 없거나 품목이 빠짐)`);
    }
    // 제목 규제 단어 사이트(베트남): 새 문서마다 공포일 | 문서 번호 | 잡힌 이유 | 시행일 | 제목
    if ((TITLE_RULE_WORDS[run.site.source] || run.site.allYears) && run.newDocs && !run.laws) {
      for (const d of run.newDocs) {
        if (run.site.allYears) {
          // 연도 상관없는 사이트(인도): 공포일 | 종류 | 품목·걸린 이름 | 제목 | 원문
          log(`    새 문서: ${d.publishedOn ?? "-"} | ${docKindInfo(run.site.source, d.docType, d.title).ko ?? "-"} | 품목 ${d.itemNos.join(",")}: ${d.matchedTerms.join(", ")} | ${d.title} | ${d.url}`);
          continue;
        }
        const why = d.itemNos.length ? `품목 ${d.itemNos.join(",")}: ${d.matchedTerms.join(", ")}` : `규제 단어: ${d.matchedTerms.join(", ")}`;
        log(`    새 문서: ${d.publishedOn ?? "-"} | ${d.docType || "-"} | ${why} | 시행일 ${d.effectiveOn ?? "-"} | ${d.title}`);
      }
    }
  }

  // 12단계: vbpl 확인이 끝나기를 기다린다(결과 줄은 runVbplCheck 가 이미 남김)
  const tWait = Date.now();
  const vbpl = vbplTask ? await vbplTask : null;
  const customs = customsTask ? await customsTask : null;
  const maff = maffTask ? await maffTask : null;
  const mhlw = mhlwTask ? await mhlwTask : null;
  const nite = niteTask ? await niteTask : null;
  const twTrade = twTradeTask ? await twTradeTask : null;
  const twCustoms = twCustomsTask ? await twCustomsTask : null;
  const twCha = twChaTask ? await twChaTask : null;
  const jpCaa = jpCaaTask ? await jpCaaTask : null;
  const eufa = eufaTask ? await eufaTask : null;
  const ukHse = ukHseTask ? await ukHseTask : null;
  const fsanz = fsanzTask ? await fsanzTask : null;
  const vnDrafts = vnDraftsTask ? await vnDraftsTask : null;
  stages.extraWait = Math.round((Date.now() - tWait) / 100) / 10;
  // 문서 종류 이름 표(overseas-doc-kinds.ts)에 없는 종류: 화면에는 원문만 보인다. 이름은 사람이 정해 표에 더한다
  const unnamed = unnamedKinds(runs.flatMap((r) => r.found.map((d) => ({ source: r.site.source, docType: d.docType, title: d.title }))));
  log(`이름 없는 종류: ${unnamed.length ? unnamed.join(", ") : "없음"}`);
  // 품목마다 건수
  log("");
  log("== 품목마다 찾은 문서 수 (사이트 순서: " + sites.map((s) => s.source).join(" / ") + ")");
  for (const it of items) {
    const per = runs.map((r) => (r.skippedReason || r.skippedItems.includes(it.no) ? "-" : String(r.found.filter((d) => d.itemNos.includes(it.no)).length)));
    const total = runs.reduce((n, r) => n + r.found.filter((d) => d.itemNos.includes(it.no)).length, 0);
    log(`  ${String(it.no).padStart(2)}. ${it.nameKo}: ${per.join(" / ")}  (합 ${total})`);
  }
  log("  (- = 그 언어 이름이 없어 건너뜀, 또는 현지 시간 때문에 사이트를 건너뜀)");
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  log("");
  log(`== 합계: 찾은 문서 ${runs.reduce((n, r) => n + r.found.length, 0)}건, 호출 ${runs.reduce((n, r) => n + r.calls, 0)}번, 걸린 시간 ${seconds}초`);
  if (db) {
    if (opts.dryRun) log("dry-run 이라 표와 collection_runs 에 쓰지 않았습니다(표는 읽기만).");
    else log(`표 ${OVERSEAS_TABLE} 에 저장하고 collection_runs 에 ${runs.filter((r) => !r.skippedReason).length}줄 기록했습니다.`);
  } else {
    log("DB 없이 실행했습니다(비교·저장 없음).");
  }
  // 최초 게시일 채우기(2026-12-12, first-published.ts): 모든 사이트의 비교·저장 뒤. 실패해도 해외 확인 결과에는 영향이 없다
  if (db && !opts.sample && !opts.itemNos?.length && !loadHistory && sites.some((x) => x.source === FIRST_PUBLISHED_SOURCE)) {
    const ukRun = runs.find((x) => x.site.source === FIRST_PUBLISHED_SOURCE);
    const fpStart = new Date();
    if (ukRun?.client.stopped || Date.now() - t0 > FIRST_PUBLISHED_START_LIMIT_MS) {
      log("최초 게시일 채우기: 오늘은 건너뜀(사이트가 막았거나 시간이 모자람)");
    } else {
      let fpError: string | undefined;
      let fpNote = "";
      let filled = 0;
      try {
        const r = await fillFirstPublished({ db, table: OVERSEAS_TABLE, adapter: getOverseasAdapter(FIRST_PUBLISHED_SOURCE, false), today, dryRun: opts.dryRun });
        fpNote = firstPublishedNote(r);
        filled = r.filled;
        fpError = [...r.failed, ...(r.stopped ? [r.stopped] : [])].join("\n").slice(0, 2000) || undefined;
      } catch (e) {
        fpError = errText(e);
      }
      log(`최초 게시일 채우기: ${fpNote || "실패"}${fpError ? ` / ${fpError.split("\n")[0]}` : ""}`);
      if (!opts.dryRun) await recordCollectionRun({ source: FIRST_PUBLISHED_RUN_SOURCE, startedAt: fpStart, success: !fpError, error: fpError, itemCount: filled, note: fpNote }).catch((e) => log(errText(e)));
    }
  }
  // 끝으로 제목 번역: 번역이 빈 문서(새 문서, 지난번 실패)만, 하루 상한 안에서(overseas-translate.ts).
  // 시험 실행(--item 등으로 품목·사이트를 줄인 실행)·dry-run·올해 이력 불러오기에서는 하지 않는다(이력은 --translate-titles --limit 로 따로).
  // 번역이 실패해도 해외 확인 결과에는 영향이 없다.
  if (db && !opts.dryRun && !opts.sample && !opts.itemNos?.length && !loadHistory) {
    log("");
    if (outOfTime()) {
      // 106단계: 시간 상한이면 번역을 건너뛴다. 번역이 빈 줄은 다음 날 번역 단계가 다시 고른다(title_ko 가 빈 켜진 줄 전부, 하루 200건 상한)
      stages.translateSkipped = OVERSEAS_TIME_SKIP_NOTE;
      log(`제목 번역: ${OVERSEAS_TIME_SKIP_NOTE}`);
      await recordCollectionRun({ source: TRANSLATE_RUN_SOURCE, startedAt: new Date(), success: false, error: OVERSEAS_TIME_SKIP_NOTE, itemCount: 0, note: `${OVERSEAS_TIME_SKIP_NOTE}(번역 건너뜀)` }).catch((e) => log(errText(e)));
    } else {
      const tTr = Date.now();
      try {
        await translateOverseasTitles({ db, dryRun: false, log });
      } catch (e) {
        log(`제목 번역을 하지 못했습니다: ${errText(e)}`);
      }
      stages.translate = Math.round((Date.now() - tTr) / 100) / 10;
    }
  }
  log(
    `== 단계 시간: 수집 ${stages.collect}초 · 비교·저장 ${stages.save}초 · 별도 작업 기다림 ${stages.extraWait}초 · 번역 ${stages.translate == null ? (stages.translateSkipped ? "건너뜀(시간 부족)" : "안 함") : `${stages.translate}초`}` +
      ` · 전체 ${Math.round((Date.now() - t0) / 100) / 10}초${stages.timeLimit != null ? ` (상한 ${stages.timeLimit}초)` : ""}${stages.timeSkipped.length ? ` · 시간 부족으로 비교·저장 건너뜀: ${stages.timeSkipped.join(", ")}` : ""}`,
  );
  // 이름으로 처음 검색한 추가 품목: 첫 검색을 마쳤다고 적는다(다음부터는 새 문서 = 찾은 시각). 106단계: 시간 부족으로 건너뛴 사이트가 있으면 적지 않는다(다음 날 다시 첫 검색)
  if (db && !opts.dryRun && !opts.sample && firstSearch.size && !stages.timeSkipped.length) {
    try {
      await markNamesSearched(db, [...firstSearch], seenAt);
    } catch (e) {
      log(errText(e));
    }
  }
  return { runs, seconds, startedAt, since, vbpl, customs, maff, mhlw, nite, twTrade, twCustoms, twCha, jpCaa, eufa, ukHse, fsanz, vnDrafts, stages };
}

/**
 * 시행일을 줄 수 있는 사이트. 일본·미국은 검색 응답에, 영국·호주는 문서마다 사이트 자료에,
 * 오스트리아는 관보 본문 문장에, 스웨덴은 정부 법령 등록부(SFSR) Ikraft 에 있다(2026-12-03).
 * 베트남은 상세 화면의 "Ngày có hiệu lực" 칸(2026-12-04). 중국 2곳은 매일 실행이 본문에서 읽는다(채우기 대상 아님).
 */
export const EFFECTIVE_SOURCES: readonly OverseasSource[] = ["jp-egov", "us-fr", "uk-leg", "au-frl", "at-ris", "se-riksdag", "vn-vanban", "vn-congbao"];

/** 기존 줄 채우기에서 문서 하나에 드는 요청 수(스웨덴은 riksdagen 1번 + 등록부 1번) */
const BACKFILL_CALLS: Partial<Record<OverseasSource, number>> = { "se-riksdag": 2 };

export type BackfillChange = { docKey: string; before: Record<string, unknown>; after: Record<string, unknown> };

export type BackfillResult = {
  source: OverseasSource;
  siteKo: string;
  target: number; // 대상 줄 수(켜진 줄 중 시행일이 빈 줄, 스웨덴은 켜진 줄 전부)
  filled: number; // 시행일을 찾은 줄 수
  multi: number; // 그중 시행일이 여러 개
  noDate: number; // 사이트·본문에 시행일이 없는 줄 수(null 로 둠)
  failed: number;
  calls: number;
  seconds: number;
  estCalls: number; // 예상 요청 수
  estSeconds: number; // 예상 시간(간격 기준)
  skipped: string; // 현지 시간·멈춤 신호로 건너뛴 이유
  samples: string[]; // 찾은 예 몇 개
  changes: BackfillChange[]; // 바뀌는 값(--preview·쓰기 때)
  /** 베트남 전자관보(9단계): 건너뛴 충돌(발행일 충돌·같은 ID 시행일이 서로 다름) */
  conflicts?: string[];
  /** 베트남 전자관보(9단계): 읽은 목록 쪽 안에서 ID 를 못 찾은 줄 수 */
  unmatched?: number;
};

/** 베트남 전자관보 기존 줄 채우기의 목록 쪽 상한(올해 이력 MAX_PAGES 와 같음) */
const CONGBAO_BACKFILL_MAX_PAGES = 255;

/**
 * 베트남 전자관보 기존 줄 시행일 채우기(2026-12-10, 9단계). 목록 쪽(게재 문서 목록, 10건씩, 2초 간격)만 읽는다(상세·PDF 요청 없음).
 * 대상: 켜진 vn-congbao 줄 중 시행일이 빈 줄. 0줄이면 요청 없이 끝. 맞추기·멈춤·충돌 규칙은 vn-congbao.ts planCongbaoBackfill.
 * 쓰기는 effective_on 이 여전히 빈 줄에만(.is null) 시행일 칸만. 처음 본 날은 그대로(카드·메일에 다시 오르지 않음). 다시 돌리면 대상에서 빠져 변경 0.
 */
async function backfillCongbao(db: SupabaseClient, mode: "dry-run" | "preview" | "write", log: (line: string) => void): Promise<BackfillResult> {
  const source: OverseasSource = "vn-congbao";
  const site = SITES.find((x) => x.source === source)!;
  const { data, error } = await db
    .from(OVERSEAS_TABLE)
    .select("id, doc_key, published_on")
    .eq("source", source)
    .eq("is_active", true)
    .is("effective_on", null)
    .limit(5000);
  if (error) throw new Error(`표 읽기 실패: ${error.message}`);
  const rows = (data ?? []).map((x) => ({ id: Number(x.id), doc_key: String(x.doc_key), published_on: x.published_on ? String(x.published_on) : null }));
  // 예상 쪽 수: 가장 이른 발행일까지(2026-12-08 시험: 2026-01-01 까지 224쪽 ≈ 하루 0.66쪽). 날짜가 없으면 상한
  const oldest = rows.map((x) => x.published_on).filter((d): d is string => Boolean(d)).sort()[0];
  const days = oldest ? Math.max(0, Math.round((Date.now() - Date.parse(`${oldest}T00:00:00Z`)) / 86_400_000)) : null;
  const estPages = rows.length === 0 ? 0 : Math.min(CONGBAO_BACKFILL_MAX_PAGES, days == null ? CONGBAO_BACKFILL_MAX_PAGES : Math.ceil(days * 0.66) + 2);
  const r: BackfillResult = {
    source,
    siteKo: site.siteKo,
    target: rows.length,
    filled: 0,
    multi: 0,
    noDate: 0,
    failed: 0,
    calls: 0,
    seconds: 0,
    estCalls: estPages,
    estSeconds: Math.round((estPages * site.gapMs) / 1000),
    skipped: "",
    samples: [],
    changes: [],
    conflicts: [],
    unmatched: 0,
  };
  const head = `${site.siteKo} [${source}] 대상 ${r.target}줄(켜진 줄 중 시행일이 빈 줄)`;
  if (mode === "dry-run" || rows.length === 0) {
    log(`${head} → ${rows.length === 0 ? "대상이 없어 목록을 묻지 않음(요청 0번)" : `예상 요청 최대 ${estPages}번(목록 쪽), 약 ${r.estSeconds}초`}`);
    return r;
  }
  const adapter = getOverseasAdapter(source, false);
  const client = new PoliteClient(site);
  let plan: Awaited<ReturnType<typeof planCongbaoBackfill>>;
  try {
    plan = await planCongbaoBackfill(rows, (n) => adapter.listPage!(client, n), CONGBAO_BACKFILL_MAX_PAGES);
  } catch (e) {
    r.failed = rows.length;
    r.calls = client.calls;
    r.seconds = client.seconds();
    r.skipped = `목록 읽기 실패: ${errText(e)}`;
    log(`${head} → ${r.skipped}(표에 쓰지 않음)`);
    return r;
  }
  r.calls = client.calls;
  r.seconds = client.seconds();
  r.filled = plan.fill.length;
  r.noDate = plan.noDate.length;
  r.unmatched = plan.unmatched.length;
  r.conflicts = plan.conflict.map((c) => `${c.row.doc_key}: ${c.why}`);
  r.changes = plan.fill.map((f) => ({ docKey: f.row.doc_key, before: { effective_on: null }, after: { effective_on: f.date, effective_on_multi: false, effective_source: null } }));
  r.samples = plan.fill.slice(0, 3).map((f) => `${f.row.doc_key} → ${f.date} (목록 ${f.page}쪽)`);
  log(
    `${head} → 목록 ${plan.pages}쪽(${plan.stopReason}), 채움 ${r.filled} · 칸 없음·날짜 아님 ${r.noDate} · 충돌 ${r.conflicts.length} · 못 찾음 ${r.unmatched} · 호출 ${r.calls}번 ${r.seconds}초`,
  );
  for (const f of plan.fill.slice(0, 20)) log(`    채움 ${f.row.doc_key} | 공포 ${f.row.published_on ?? "-"} | 시행 (빈 칸) → ${f.date} | 근거 ${congbaoListPage(f.page)}`);
  for (const c of r.conflicts.slice(0, 10)) log(`    충돌(건너뜀) ${c}`);
  if (mode === "write") {
    for (const f of plan.fill) {
      const { error: e2 } = await db
        .from(OVERSEAS_TABLE)
        .update({ effective_on: f.date, effective_on_multi: false, effective_source: null })
        .eq("id", f.row.id)
        .is("effective_on", null);
      if (e2) throw new Error(`시행일 채우기 실패: ${e2.message}`);
    }
  }
  return r;
}

/**
 * 이미 저장한 켜진 줄의 시행일 채우기(run-overseas-check.mjs --backfill-effective).
 * - 대상: 켜진 줄 중 시행일이 빈 줄. 스웨덴은 켜진 줄 전부(공포일 비우기·처음 제정일·처음 본 날·개정 표시도 함께 고친다).
 * - mode "dry-run": 사이트에 묻지 않고 대상 수·예상 요청 수·시간만. "preview": 묻고 바뀔 값을 보여 주되 쓰지 않는다. "write": 묻고 쓴다.
 * - 사이트는 하나씩 차례로(동시 요청 없음), 사이트 안에서는 그 사이트 간격(오스트리아 2초, 영국 5초, 호주 10초, 나머지 1초).
 * - 오스트리아는 묻는 모드에서 현지 밤(20:00~05:00)이 아니면 건너뛰고 알린다. 403·503·사람 확인 화면이면 바로 멈춘다.
 */
export async function backfillEffective(opts: {
  db: SupabaseClient;
  mode: "dry-run" | "preview" | "write";
  sources?: OverseasSource[];
  log: (line: string) => void;
}): Promise<BackfillResult[]> {
  const { db, mode, log } = opts;
  const targets = EFFECTIVE_SOURCES.filter((s) => !opts.sources?.length || opts.sources.includes(s));
  const out: BackfillResult[] = [];
  for (const source of targets) {
    // 9단계: 베트남 전자관보는 문서마다 묻지 않고 목록 쪽을 읽는다
    if (source === "vn-congbao") {
      out.push(await backfillCongbao(db, mode, log));
      continue;
    }
    const site = SITES.find((x) => x.source === source)!;
    const isSe = source === "se-riksdag";
    let q = db.from(OVERSEAS_TABLE).select("id, doc_key, url, published_on, effective_on, effective_on_multi, effective_source, enacted_on, version_label, first_seen_at").eq("source", source).eq("is_active", true).order("id");
    if (!isSe) q = q.is("effective_on", null);
    const { data, error } = await q;
    if (error) throw new Error(`표 읽기 실패: ${error.message}`);
    const rows = data ?? [];
    const per = BACKFILL_CALLS[source] ?? 1;
    const r: BackfillResult = {
      source,
      siteKo: site.siteKo,
      target: rows.length,
      filled: 0,
      multi: 0,
      noDate: 0,
      failed: 0,
      calls: 0,
      seconds: 0,
      estCalls: rows.length * per,
      estSeconds: Math.round((rows.length * per * site.gapMs) / 1000),
      skipped: "",
      samples: [],
      changes: [],
    };
    out.push(r);
    const head = `${site.siteKo} [${source}] 대상 ${r.target}줄`;
    if (mode === "dry-run" || rows.length === 0) {
      log(`${head} → 예상 요청 ${r.estCalls}번, 약 ${r.estSeconds}초`);
      continue;
    }
    if (rows.length > 1) {
      const block = bulkWindowBlock(source);
      if (block) {
        r.skipped = block;
        log(`${head} → 건너뜀: ${block}`);
        continue;
      }
    }
    const adapter = getOverseasAdapter(source, false);
    const client = new PoliteClient(site);
    for (const row of rows) {
      if (client.capReached) {
        log(`  ${site.siteKo}: 요청 상한 ${site.maxRequests}번에 닿아 멈춤`);
        break;
      }
      const docKey = String(row.doc_key);
      try {
        const doc: OverseasDoc = { docKey, url: String(row.url), title: "", docType: "", issuer: "", publishedOn: row.published_on ? String(row.published_on) : null };
        if (adapter.fetchVersion) Object.assign(doc, await adapter.fetchVersion(client, { docKey }));
        applyEffective(doc, await adapter.fetchEffective!(client, doc));
        const after: Record<string, unknown> = { ...effectiveCols(doc), ...dateCols(doc) };
        if (doc.seenAt) after.first_seen_at = doc.seenAt;
        // 전 값: 바꾸는 칸만
        const before: Record<string, unknown> = Object.fromEntries(Object.keys(after).map((k) => [k, (row as Record<string, unknown>)[k] ?? null]));
        if (doc.effectiveOn) {
          r.filled += 1;
          if (doc.effectiveMulti) r.multi += 1;
          if (r.samples.length < 3) r.samples.push(`${docKey} → ${doc.effectiveOn}${doc.effectiveMulti ? " 외" : ""}`);
        } else r.noDate += 1;
        r.changes.push({ docKey, before, after });
        if (mode === "write") {
          const { error: e2 } = await db.from(OVERSEAS_TABLE).update(after).eq("id", row.id);
          if (e2) throw new Error(`저장 실패: ${e2.message}`);
        }
      } catch (e) {
        r.failed += 1;
        log(`  ${site.siteKo} ${docKey}: ${errText(e)}`);
        if (e instanceof SiteStopError) {
          r.skipped = e.message;
          break;
        }
      }
    }
    r.calls = client.calls;
    r.seconds = client.seconds();
    log(
      `${head} → 시행일 찾음 ${r.filled}건(여러 개 ${r.multi}), 시행일 없음 ${r.noDate}건, 실패 ${r.failed}건 / 호출 ${r.calls}번, ${r.seconds}초` +
        `${r.samples.length ? ` / 예: ${r.samples.join(", ")}` : ""}${r.skipped ? ` / 멈춤: ${r.skipped}` : ""}`,
    );
    if (mode === "preview" || isSe) for (const c of r.changes) log(`    ${c.docKey}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`);
  }
  return out;
}
