// 해외 규제 탭 자료 읽기(서버에서만, 읽기만). 표 regulation_overseas_docs 와 실행 기록(collection_runs)의 regulation-overseas-*.
//
// - 기간(처음 본 날 first_seen_at, 서울 날짜, 기본 최근 30일)은 DB 질의로 거르고, 그 안의 줄의 id·나라·사이트·처음 본 시각·발행일·종류·품목만 읽어
//   나머지 거르기·건수·정렬을 여기서 한다(줄 수가 많지 않고, 종류는 사이트마다 doc_type 모양이 달라 DB로 거를 수 없다).
//   나라(?country=US,JP 여러 개), 문서 종류(?dtype=한국어 이름, overseas-doc-kinds.ts), 관련 품목(?item=19,2: item_nos 에 하나라도 있으면).
// - 건수(나라 버튼·머리줄 메뉴): 그 칸의 거르기만 빼고 나머지 조건을 건 줄 수(나라 건수는 종류·품목 조건, 종류 건수는 나라·품목 조건, 품목 건수는 나라·종류 조건).
// - 정렬(?sort=): 기본 pub 공포일(published_on) 최신 / pub_old 공포일 오래된 순 / eff 시행일(effective_on) 최신 / eff_old 시행일 오래된 순.
//   값이 없는 줄("-")은 방향과 상관없이 늘 뒤. 같으면 공포일 최신 → id.
//   한 페이지 10줄(PAGE_SIZE, 정렬한 뒤 그 페이지 줄만 전부 읽는다).
// - "새 문서"·요약 카드·기간 버튼은 모두 처음 본 날(first_seen_at) 하나로 센다(2026-12-03, 기준 저장 예외를 없앰).
//   카드 "새 해외 문서" = 처음 본 날이 최근 7일(periodStart)인 켜진 줄 수 = 목록 [최근 7일] 전체 건수.
//   단 KOTRA 중국 동향 중 품목 이름이 걸리지 않은 참고 동향은 카드·"새 문서" 표시에 넣지 않는다(목록에는 보인다, 2026-12-04 32단계).
//   처음 본 날: 매일 실행에서 찾은 시각, 올해 이력 불러오기는 공포일 09:00(서울)(overseas-check.ts).

import { BROAD_TERMS_CS } from "./chem-broad";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_BY_SOURCE, type OverseasSource } from "../_adapters/overseas/common";
import { isKotraSource } from "../_adapters/overseas/kotra/types";
import { OVERSEAS_COUNTRIES, type OverseasCountry, type OverseasSort } from "../_components/view";
import { DOC_KIND_NONE_KEY, docKindInfo } from "./overseas-doc-kinds";
import { OVERSEAS_RUN_PREFIX } from "./failure-streak";
import { BODY_CHECKS_TABLE, MIXTURE_MARK, OVERSEAS_TABLE, TITLE_RULE_WORDS } from "./overseas-check";
import { gazetteDateOf } from "../_adapters/overseas/in-dcpc/real";
import { CN_RULE_KO } from "./cn-body";
import { PAGE_SIZE, inPeriod, pageForSel, periodRange, periodStart } from "./screen-data";
import type { OverseasSearchDoc } from "../_components/search-text";
import { congbaoNumberOf, loadVanbanNumbers } from "./vn-congbao";
import { loadIndiaView, type BisMate, type BisTwin } from "./india-bis";
import { DRAFT_LABEL, DRAFT_SOURCE, draftAlertable } from "./vn-drafts";
import { VBPL_LINKS_TABLE, VBPL_SITE_KO, VBPL_SOURCE } from "./vn-vbpl";
import { CUSTOMS_ORIGIN_KO, CUSTOMS_SITE_KO, CUSTOMS_SOURCE, customsIsReference, dutyKo } from "./jp-customs-view";
import { MAFF_SITE_KO, MAFF_SOURCE } from "./jp-maff-view";
import { MHLW_LABEL, MHLW_SITE_KO, MHLW_SOURCE } from "./jp-mhlw-view";
import { NITE_LABEL, NITE_SITE_KO, NITE_SOURCE } from "./jp-nite-view";
import { TW_TRADE_LABEL, TW_TRADE_SITE_KO, TW_TRADE_SOURCE } from "./tw-trade-view";
import { TW_CUSTOMS_AD_PAGE, TW_CUSTOMS_LABEL, TW_CUSTOMS_SITE_KO, TW_CUSTOMS_SOURCE, twcCountriesKo, twcDutyKo } from "./tw-customs-view";
import { TW_CHA_FOOD_RISK_LINE, TW_CHA_FOOD_RISK_PAGE, TW_CHA_LABEL, TW_CHA_SITE_KO, TW_CHA_SOURCE } from "./tw-cha-view";
import { JP_CAA_LABEL, JP_CAA_SITE_KO, JP_CAA_SOURCE } from "./jp-caa-view";
import { UK_HSE_SITE_KO, UK_HSE_SOURCE, ukHseIsReference } from "./uk-hse-view";
import { FSANZ_SITE_KO, FSANZ_SOURCE, fsanzIsReference } from "./au-fsanz-view";
import { EUFA_LABEL, EUFA_RUN_SOURCE, EUFA_SCREEN_URL, EUFA_SITE_KO, EUFA_SOURCE, eufaFullCategoriesFromNote } from "./eu-food-additives-view";

/** 서로 연결을 찾는 대만 출처(93·94단계) */
const TW_LINK_SOURCES: readonly string[] = ["tw-moj", "tw-trade", "tw-customs", "tw-cha"];
import type { DraftAttachment } from "../_adapters/overseas/vn-chinhphu/types";
import { normDocNo } from "../_adapters/overseas/vn-congbao/parse";
import type { Period } from "../_components/view";
import { ORIGIN_KO, eurLexCelexUrl, measureKo, measureLine } from "./eu-measures-view";
import type { ListItem } from "./item-list";
import type { AlertOverseasDoc } from "./alert";
import { itcCaseUrl } from "../_adapters/overseas/us-itc";
import { designationLines } from "./chem-designation";
import { DESIGNATION_OR } from "./designation-view";
import { itcCaseKo, itcInProgress, itcLatestKey, itcLine, itcStatusKo, itcPhaseKo, itcMeasureKo, itcCountryKo } from "./us-itc-view";

export const OVERSEAS_NEW_DAYS = 7;

/** 나라 코드 → 한국어 이름(2026-12-07: 모르는 출처의 줄도 "GB" 같은 코드 대신 "영국"). 표에 없으면 코드 그대로 */
const countryKoOf = (code: string) => OVERSEAS_COUNTRIES[code as OverseasCountry] ?? code;

export type OverseasRow = {
  id: number;
  source: OverseasSource;
  country: string;
  countryKo: string;
  siteKo: string;
  title: string;
  titleKo: string | null; // 한국어 번역 제목(AI 번역, 없으면 null)
  docType: string;
  docNumber: string | null; // doc_type 에 함께 든 문서 번호(오스트리아 관보 번호, 스웨덴 SFS 번호, 베트남 문서 번호)
  kindLabel: string; // 종류 화면 글자 "성령 (MinisterialOrdinance)"(overseas-doc-kinds.ts)
  issuer: string;
  publishedOn: string | null; // 공포일
  effectiveOn: string | null; // 시행일(사이트·본문·등록부에서 읽은 것만)
  effectiveMulti: boolean; // 시행일이 여러 개(화면 "외" + (i))
  effectiveSource: string | null; // 시행일을 읽은 원문 문장
  enactedOn: string | null; // 처음 제정일(스웨덴, 문서 칸 작은 줄 "처음 제정 YYYY-MM-DD")
  /**
   * 중국 2곳 본문 검색 결과(regulation_overseas_body_checks). name = 본문(제목)에서 품목 이름을 찾음, rule = 규제 단어로만 걸림(관련 품목 "확인 필요").
   * 베트남은 제목 규제 단어(2026-12-04, TITLE_RULE_WORDS): 품목 없이 matched_terms 에 단어만 있으면 rule, 앞뒤 문장 대신 제목(titleOnly).
   */
  /**
   * 공포일 칸이 무엇인지와 (i) 설명. 인도: 제목의 관보 게재일 / 인도 화학부 게시일. EU(2026-12-04): 관보 게재일 / 문서일(date_basis 칸).
   * 캐나다 법령 개정 줄: 마지막 개정일. 다른 나라는 null
   */
  dateBasis: string | null;
  dateNote: string | null;
  bodyMatch: {
    kind: "name" | "rule";
    hits: { word: string; ko: string | null; snippet: string }[];
    lang: string; // 앞뒤 문장 언어(화면 읽기 프로그램용)
    titleOnly: boolean; // 제목만 보고 잡음(본문은 받지 않음)
  } | null;
  url: string;
  itemNos: number[];
  firstSeenAt: string;
  isNew: boolean;
  /** 원문 요약(KOTRA 동향 중국·일본, 2026-12-04 32·33단계). 다른 사이트는 null */
  summary: string | null;
  /** KOTRA 동향 줄(중국·일본): 발행·요약, "첨부 보고서" 링크, 날짜 "공개" */
  isKotra: boolean;
  /** 참고 동향(KOTRA 글 중 품목 이름이 걸리지 않은 글): 관련 품목 "-", "새 문서" 표시·카드에 넣지 않음 */
  isReference: boolean;
  /** 걸린 말(KOTRA: 품목 이름·규제 단어) */
  matchedTerms: string[];
  /** 인도 화학부 줄과 같은 명령인 인도 표준국 줄(86단계, india-bis.ts). 상세에 출처 두 곳을 같이 보인다. 없으면 null */
  bisTwin: BisTwin | null;
  /** 인도 표준국 명령이 철회된 날(같은 명령의 철회 줄이 있을 때, 86단계). 화학부 대표 줄이면 짝 BIS 명령의 철회 날. 없으면 null */
  withdrawnOn: string | null;
  /** 인도 표준국 시행 예정 줄과 같은 QCO 의 명령 줄을 한 줄로 합쳤을 때 다른 줄의 정보(86단계). 없으면 null */
  bisMate: BisMate | null;
  /** 베트남 정부 포털 법령 초안(11단계): 의견수렴 기간·포털 구분·첨부. 다른 출처·새 칸이 아직 없으면(migration 전) null */
  draft: { commentFrom: string | null; commentTo: string | null; status: "open" | "closed" | null; attachments: DraftAttachment[] } | null;
  /** 베트남 문서(vn-vanban·vn-congbao)의 베트남 국가 법률 DB 짝(12단계). 짝을 못 지었거나 짝 표가 없으면(migration 전) null */
  vbpl: { url: string; status: string | null; effFrom: string | null; checkedAt: string | null; vbhnNo: string | null; vbhnUrl: string | null } | null;
  /**
   * 대만 출처끼리 같은 건(93·94단계): 다른 대만 줄(국제무역서·세관)의 상세(summary)에 이 줄 주소가 "(주소)"로 적혀 있으면 그 줄.
   * tw-moj 법령 ↔ 같은 법령 개정 공고, 국제무역서 ↔ 세관 같은 반덤핑 사건. 없으면 빈 칸
   */
  twLinked?: { title: string; titleKo: string | null; url: string; siteKo: string }[];
};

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

/** 06:30 해외 확인(SITES) 밖 출처의 화면 이름(11단계: 정기 수집 연결 전이라 SITES 에 넣지 않음) */
const EXTRA_SITE_KO: Readonly<Record<string, { countryKo: string; siteKo: string }>> = {
  [DRAFT_SOURCE]: { countryKo: "베트남", siteKo: "베트남 정부 포털 법령 초안(www.chinhphu.vn)" },
  // 12단계: 저장한 베트남 문서의 효력 상태 바뀜·통합본 생김 줄
  [VBPL_SOURCE]: { countryKo: "베트남", siteKo: VBPL_SITE_KO },
  // 88단계: 일본 세관 새 소식·특수관세 변경·사전교시 회답
  [CUSTOMS_SOURCE]: { countryKo: "일본", siteKo: CUSTOMS_SITE_KO },
  // 90단계: 일본 농림수산성 비료 고시·통지 바뀜
  [MAFF_SOURCE]: { countryKo: "일본", siteKo: MAFF_SITE_KO },
  // 91단계: 일본 후생노동성 직장 화학물질 대책 新着
  [MHLW_SOURCE]: { countryKo: "일본", siteKo: MHLW_SITE_KO },
  // 92단계: 일본 NITE-CHRIP 업데이트 이력(우리 품목 목록 추가·삭제)
  [NITE_SOURCE]: { countryKo: "일본", siteKo: NITE_SITE_KO },
  // 93단계: 대만 經濟部國際貿易署 공고(수출입 규정 변경·수출 통제·반덤핑)
  [TW_TRADE_SOURCE]: { countryKo: "대만", siteKo: TW_TRADE_SITE_KO },
  // 94단계: 대만 財政部關務署(반덤핑·상계관세, 업무 공고, 규칙 개정 회신)
  [TW_CUSTOMS_SOURCE]: { countryKo: "대만", siteKo: TW_CUSTOMS_SITE_KO },
  // 96단계: 대만 環境部化學物質管理署(지정 공고·초안·57종 식품안전 우려 물질 목록)
  [TW_CHA_SOURCE]: { countryKo: "대만", siteKo: TW_CHA_SITE_KO },
  // 97단계: 일본 消費者庁 식품첨가물(「第2 添加物」 개정 고시·기존첨가물 명부·통지)
  [JP_CAA_SOURCE]: { countryKo: "일본", siteKo: JP_CAA_SITE_KO },
  // 98단계: EU 식품·사료 포털 식품첨가물 DB(우리 E번호·그룹 사용 조건 변경)
  [EUFA_SOURCE]: { countryKo: "EU", siteKo: EUFA_SITE_KO },
  // 99단계: 영국 HSE 화학물질 목록 4개(GB MCL·UK REACH Candidate·Authorisation·Restrictions) 갱신
  [UK_HSE_SOURCE]: { countryKo: "영국", siteKo: UK_HSE_SITE_KO },
  // 102단계: 호주·뉴질랜드 식품기준청(신청·제안 공개, 회람 의견 수렴·승인, 관보 게재)
  [FSANZ_SOURCE]: { countryKo: "호주", siteKo: FSANZ_SITE_KO },
};

export type OverseasPage = {
  rows: OverseasRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  countryCounts: Record<string, number>; // 나라 코드 → 줄 수(종류·품목·기간 조건, 나라 거르기는 뺌)
  allCount: number; // 나라 거르기를 뺀 전체(나라 버튼 "전체")
  kindCounts: { kind: string; label: string; count: number }[]; // 문서 종류(한국어 이름으로 묶음, 주소 값 kind) → 줄 수(나라·품목·기간 조건)
  itemCounts: Record<number, number>; // 품목 번호 → 줄 수(나라·종류·기간 조건)
  lastCheckedAt: string | null; // 해외 실행이 가장 최근에 끝난 시각
  auAccessedOn: string | null; // 호주 자료를 마지막으로 받은 날(서울 날짜, CC BY 표기용)
  /** 검색(?q=)이 있을 때만: 검색에는 걸리지만 기간 밖이라 빠진 문서 수(61단계) */
  outside?: number;
};

const SEOUL_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });


/** 실행 기록에서: 마지막으로 끝난 시각, 호주 마지막 성공 날. */
async function loadOverseasRuns(db: SupabaseClient): Promise<{
  lastCheckedAt: string | null;
  auAccessedOn: string | null;
}> {
  const { data, error } = await db
    .from("collection_runs")
    .select("source, started_at, finished_at, success, note")
    .like("source", `${OVERSEAS_RUN_PREFIX}%`)
    .order("started_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  let lastCheckedAt: string | null = null;
  let auAccessedOn: string | null = null;
  for (const r of data ?? []) {
    const source = String(r.source).slice(OVERSEAS_RUN_PREFIX.length);
    const finished = r.finished_at ? String(r.finished_at) : null;
    if (finished && (!lastCheckedAt || finished > lastCheckedAt)) lastCheckedAt = finished;
    if (source === "au-frl" && r.success && finished && !auAccessedOn) auAccessedOn = SEOUL_DAY.format(new Date(finished));
  }
  return { lastCheckedAt, auAccessedOn };
}

export async function loadOverseasPage(
  db: SupabaseClient,
  opts: {
    countries: OverseasCountry[];
    docKind: string | null;
    items: number[];
    sort: OverseasSort;
    period: Period;
    from: string | null;
    to: string | null;
    page: number;
    pageSize?: number; // 한 쪽 줄 수(기본 PAGE_SIZE 10, 화면은 늘 10)
    today: string;
    /**
     * 검색창(61단계, ?q=): true 인 문서만(나라·종류·품목 건수도 검색 결과 안에서 센다).
     * 검색이 있으면 기간을 빼고 읽어 "기간 밖에 N건"(outside)도 센다. 화학 전반 줄은 아래 DB 거르기에서 이미 빠진다.
     */
    match?: (d: OverseasSearchDoc) => boolean;
    /** 고른 줄(?sel=, 75단계): 있으면 그 줄이 있는 쪽을 연다 */
    sel?: string | null;
  },
): Promise<OverseasPage> {
  const size = opts.pageSize ?? PAGE_SIZE;
  const range = periodRange(opts, opts.today);
  let q = db
    .from(OVERSEAS_TABLE)
    .select("id, source, country, title, title_ko, issuer, matched_terms, first_seen_at, published_on, effective_on, doc_type, item_nos")
    .eq("is_active", true)
    .not("matched_terms", "cs", BROAD_TERMS_CS); // 58단계: 화학 전반 줄은 DB 에만
  if (!opts.match) {
    if (range.since) q = q.gte("first_seen_at", range.since);
    if (range.until) q = q.lt("first_seen_at", range.until);
  }
  // 베트남 전자관보(63단계): vn-vanban 에 같은 문서 번호가 켜진 줄로 있으면 전자관보 줄은 숨긴다(한 줄로 보이게)
  // 인도 표준국(86단계): 화학부 줄과 같은 명령이면 BIS 줄은 숨기고 화학부 줄 상세에 같이 보인다(india-bis.ts)
  const [runs, keysRes, vanbanNos, india] = await Promise.all([loadOverseasRuns(db), q.limit(10_000), loadVanbanNumbers(db), loadIndiaView(db)]);
  if (keysRes.error) throw new Error(`해외 문서 읽기 실패: ${keysRes.error.message}`);
  const hiddenBis = india.hidden;
  const allKeys = (keysRes.data ?? [])
    .filter((r) => !(r.source === "vn-congbao" && vanbanNos.has(normDocNo(congbaoNumberOf(String(r.doc_type ?? ""))))))
    .filter((r) => !hiddenBis.has(Number(r.id)))
    .map((r) => {
    const source = String(r.source) as OverseasSource;
    const kindInfo = docKindInfo(source, String(r.doc_type ?? ""), String(r.title ?? ""));
    const items = Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [];
    return {
      id: Number(r.id),
      country: String(r.country),
      kindInfo,
      items,
      firstSeenAt: String(r.first_seen_at),
      day: SEOUL_DAY.format(new Date(String(r.first_seen_at))),
      published: r.published_on ? String(r.published_on) : "",
      effective: r.effective_on ? String(r.effective_on) : "",
      // 검색 글자(61단계): 목록에 보이는 제목(번역·원문)·나라·사이트·문서 종류·발행 기관·걸린 말·품목
      search: {
        title: String(r.title ?? ""),
        titleKo: r.title_ko ? String(r.title_ko) : null,
        countryKo: SITE_BY_SOURCE[source]?.countryKo ?? EXTRA_SITE_KO[source]?.countryKo ?? countryKoOf(String(r.country)),
        siteKo: SITE_BY_SOURCE[source]?.siteKo ?? EXTRA_SITE_KO[source]?.siteKo ?? source,
        docType: String(r.doc_type ?? ""),
        kindLabel: kindInfo.label,
        issuer: String(r.issuer ?? ""),
        itemNos: items,
        matchedTerms: Array.isArray(r.matched_terms) ? (r.matched_terms as unknown[]).map(String) : [],
      } satisfies OverseasSearchDoc,
    };
  });
  // 검색이 있으면: 검색에 걸린 문서 중 기간 안만 목록에, 기간 밖은 수만(outside)
  const searched = opts.match ? allKeys.filter((k) => opts.match!(k.search)) : allKeys;
  const keys = opts.match ? searched.filter((k) => inPeriod(k.firstSeenAt, range)) : searched;
  type Key = (typeof keys)[number];
  const kindOf = (k: Key) => k.kindInfo.key;
  const byCountry = (k: Key) => opts.countries.length === 0 || opts.countries.includes(k.country as OverseasCountry);
  const byKind = (k: Key) => !opts.docKind || kindOf(k) === opts.docKind;
  const byItem = (k: Key) => opts.items.length === 0 || k.items.some((n) => opts.items.includes(n));

  // 건수: 그 칸의 거르기만 빼고 센다
  const countryCounts: Record<string, number> = {};
  let allCount = 0;
  for (const k of keys) {
    if (!byKind(k) || !byItem(k)) continue;
    countryCounts[k.country] = (countryCounts[k.country] ?? 0) + 1;
    allCount += 1;
  }
  // 메뉴는 한국어 이름으로 묶는다: "법률 (Act, Lag)". 이름 없는 종류는 원문, 종류 없음은 "종류 없음"
  const kindMap = new Map<string, { count: number; ko: string | null; raws: Set<string> }>();
  for (const k of keys) {
    if (!byCountry(k) || !byItem(k)) continue;
    const g = kindMap.get(kindOf(k)) ?? { count: 0, ko: k.kindInfo.ko, raws: new Set<string>() };
    g.count += 1;
    if (k.kindInfo.raw) g.raws.add(k.kindInfo.raw);
    kindMap.set(kindOf(k), g);
  }
  const kindCounts = [...kindMap.entries()]
    .map(([kind, g]) => ({
      kind,
      // 원문이 한국어 이름과 같은 종류(캐나다 "법령 개정", KOTRA "KOTRA 동향(참고)")는 괄호를 붙이지 않는다
      label:
        kind === DOC_KIND_NONE_KEY
          ? "종류 없음"
          : g.ko
            ? [...g.raws].some((r) => r !== g.ko)
              ? `${g.ko} (${[...g.raws].filter((r) => r !== g.ko).join(", ")})`
              : g.ko
            : kind,
      count: g.count,
    }))
    .sort((a, b) => Number(a.kind === DOC_KIND_NONE_KEY) - Number(b.kind === DOC_KIND_NONE_KEY) || b.count - a.count || a.kind.localeCompare(b.kind));
  const itemCounts: Record<number, number> = {};
  for (const k of keys) if (byCountry(k) && byKind(k)) for (const n of new Set(k.items)) itemCounts[n] = (itemCounts[n] ?? 0) + 1;

  // 정렬: 값이 없는 줄("-")은 방향과 상관없이 뒤
  const dateCmp = (x: string, y: string, desc: boolean) =>
    !x || !y ? Number(!x) - Number(!y) : desc ? y.localeCompare(x) : x.localeCompare(y);
  const cmp: Record<OverseasSort, (a: Key, b: Key) => number> = {
    pub: (a, b) => dateCmp(a.published, b.published, true) || b.id - a.id,
    pub_old: (a, b) => dateCmp(a.published, b.published, false) || b.id - a.id,
    eff: (a, b) => dateCmp(a.effective, b.effective, true) || dateCmp(a.published, b.published, true) || b.id - a.id,
    eff_old: (a, b) => dateCmp(a.effective, b.effective, false) || dateCmp(a.published, b.published, true) || b.id - a.id,
  };
  const listed = keys.filter((k) => byCountry(k) && byKind(k) && byItem(k)).sort(cmp[opts.sort]);
  const outside = opts.match ? searched.filter((k) => byCountry(k) && byKind(k) && byItem(k)).length - listed.length : undefined;
  const total = listed.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  // 75단계: 고른 줄(?sel=)이 있으면 그 줄이 있는 쪽(메일 [자세히 보기])
  const page = pageForSel(listed.map((k) => String(k.id)), opts.sel, size) ?? Math.min(opts.page, pageCount);
  const pageIds = listed.slice((page - 1) * size, page * size).map((k) => k.id);
  const order = new Map(pageIds.map((id, i) => [id, i]));
  const { data: rawRows, error } = pageIds.length
    ? await db
        .from(OVERSEAS_TABLE)
        .select("id, source, country, title, title_ko, doc_type, issuer, published_on, effective_on, effective_on_multi, effective_source, enacted_on, url, item_nos, matched_terms, first_seen_at, doc_key, date_basis, summary")
        .in("id", pageIds)
    : { data: [], error: null };
  if (error) throw new Error(`해외 문서 읽기 실패: ${error.message}`);
  // 중국 2곳: 그 페이지 줄의 본문 검색 결과(걸린 말·앞뒤 문장)
  const cnKeys = (rawRows ?? []).filter((r) => String(r.source).startsWith("cn-")).map((r) => String(r.doc_key));
  const bodyByKey = new Map<string, { name_hits: string[]; rule_hits: string[]; snippets: Record<string, string> }>();
  if (cnKeys.length) {
    const { data: checks, error: e2 } = await db.from(BODY_CHECKS_TABLE).select("source, doc_key, name_hits, rule_hits, snippets").in("doc_key", cnKeys);
    if (e2) throw new Error(`본문 확인 읽기 실패: ${e2.message}`);
    for (const c of checks ?? []) bodyByKey.set(`${c.source}|${c.doc_key}`, c as never);
  }
  // 11단계: 베트남 정부 포털 법령 초안 줄의 의견수렴 기간·첨부(새 칸). migration 전이면 읽기 오류를 무시하고 빈 값(화면은 기간 "-")
  const draftById = new Map<number, NonNullable<OverseasRow["draft"]>>();
  const draftIds = (rawRows ?? []).filter((r) => String(r.source) === DRAFT_SOURCE).map((r) => Number(r.id));
  if (draftIds.length) {
    const { data: dr, error: e3 } = await db.from(OVERSEAS_TABLE).select("id, comment_from, comment_to, comment_status, attachments").in("id", draftIds);
    if (!e3)
      for (const d of dr ?? [])
        draftById.set(Number(d.id), {
          commentFrom: d.comment_from ? String(d.comment_from) : null,
          commentTo: d.comment_to ? String(d.comment_to) : null,
          status: d.comment_status === "open" || d.comment_status === "closed" ? d.comment_status : null,
          attachments: Array.isArray(d.attachments) ? (d.attachments as DraftAttachment[]) : [],
        });
  }
  // 12단계: 베트남 문서 줄의 베트남 국가 법률 DB 짝(효력 상태·시행일·링크). 짝 표가 없으면(migration 전) 읽기 오류를 무시하고 null
  const vbplByKey = new Map<string, NonNullable<OverseasRow["vbpl"]>>();
  const vnKeys = (rawRows ?? []).filter((r) => r.source === "vn-vanban" || r.source === "vn-congbao").map((r) => String(r.doc_key));
  if (vnKeys.length) {
    const { data: lk, error: e4 } = await db
      .from(VBPL_LINKS_TABLE)
      .select("doc_source, doc_key, vbpl_url, eff_status, eff_from, detail_checked_at, vbhn_no, vbhn_url")
      .in("doc_key", vnKeys);
    if (!e4)
      for (const l of lk ?? [])
        if (l.vbpl_url || l.vbhn_url)
          vbplByKey.set(`${l.doc_source}|${l.doc_key}`, {
            url: l.vbpl_url ? String(l.vbpl_url) : "",
            status: l.eff_status ? String(l.eff_status) : null,
            effFrom: l.eff_from ? String(l.eff_from) : null,
            checkedAt: l.detail_checked_at ? SEOUL_DAY.format(new Date(String(l.detail_checked_at))) : null, // 서울 날짜
            vbhnNo: l.vbhn_no ? String(l.vbhn_no) : null,
            vbhnUrl: l.vbhn_url ? String(l.vbhn_url) : null,
          });
  }
  // 93·94단계: 그 쪽의 대만 줄(tw-moj·tw-trade·tw-customs)과 같은 건인 다른 대만 줄(국제무역서·세관 상세에 그 주소를 "(주소)"로 적어 둠). 읽기 오류면 연결 없이
  const twLinkedByUrl = new Map<string, NonNullable<OverseasRow["twLinked"]>>();
  const twUrls = (rawRows ?? []).filter((r) => TW_LINK_SOURCES.includes(String(r.source)) && r.url).map((r) => String(r.url));
  if (twUrls.length) {
    const { data: tt, error: e5 } = await db.from(OVERSEAS_TABLE).select("source, title, title_ko, url, summary").in("source", [TW_TRADE_SOURCE, TW_CUSTOMS_SOURCE, TW_CHA_SOURCE]).limit(1000);
    if (!e5)
      for (const u of twUrls)
        twLinkedByUrl.set(
          u,
          (tt ?? [])
            .filter((t) => String(t.url) !== u && String(t.summary ?? "").includes(`(${u})`))
            .map((t) => ({ title: String(t.title), titleKo: t.title_ko ? String(t.title_ko) : null, url: String(t.url), siteKo: EXTRA_SITE_KO[String(t.source)]?.siteKo ?? String(t.source) })),
        );
  }
  const data = [...(rawRows ?? [])].sort((a, b) => (order.get(Number(a.id)) ?? 0) - (order.get(Number(b.id)) ?? 0));
  const newSince = new Date(periodStart(OVERSEAS_NEW_DAYS, opts.today)).getTime();
  const rows: OverseasRow[] = data.map((r) => {
    const source = String(r.source) as OverseasSource;
    const site = SITE_BY_SOURCE[source];
    const seen = new Date(String(r.first_seen_at)).getTime();
    const kind = docKindInfo(source, String(r.doc_type ?? ""), String(r.title ?? ""));
    return {
      id: Number(r.id),
      source,
      country: String(r.country),
      countryKo: site?.countryKo ?? EXTRA_SITE_KO[source]?.countryKo ?? countryKoOf(String(r.country)),
      siteKo: site?.siteKo ?? EXTRA_SITE_KO[source]?.siteKo ?? source,
      title: String(r.title),
      titleKo: r.title_ko ? String(r.title_ko) : null,
      docType: String(r.doc_type ?? ""),
      docNumber: kind.number,
      kindLabel: kind.label,
      issuer: String(r.issuer ?? ""),
      publishedOn: r.published_on ? String(r.published_on) : null,
      // 86단계: 시행 예정 줄과 합친 명령 줄은 시행 예정 줄의 지금 시행일(명령 줄의 시행일은 저장한 날 값이라 바뀌지 않는다)
      effectiveOn: india.mateOf.get(Number(r.id))?.upcoming.effectiveOn ?? (r.effective_on ? String(r.effective_on) : null),
      effectiveMulti: Boolean(r.effective_on && r.effective_on_multi),
      effectiveSource: r.effective_source ? String(r.effective_source) : null,
      enactedOn: r.enacted_on ? String(r.enacted_on) : null,
      ...dateBasisOf(source, String(r.title), r.date_basis == null ? null : String(r.date_basis)),
      bodyMatch:
        bodyMatchOf(bodyByKey.get(`${source}|${r.doc_key}`)) ??
        titleRuleMatch(source, String(r.title), Array.isArray(r.item_nos) ? r.item_nos.length : 0, r.matched_terms),
      url: String(r.url),
      itemNos: Array.isArray(r.item_nos) ? (r.item_nos as number[]).map(Number) : [],
      firstSeenAt: String(r.first_seen_at),
      isNew: seen >= newSince && !isReferenceDoc(source, Array.isArray(r.item_nos) ? r.item_nos.length : 0, r.matched_terms as string[] | null),
      summary: r.summary ? String(r.summary) : null,
      isKotra: isKotraSource(source),
      isReference: isReferenceDoc(source, Array.isArray(r.item_nos) ? r.item_nos.length : 0, r.matched_terms as string[] | null),
      matchedTerms: Array.isArray(r.matched_terms) ? (r.matched_terms as unknown[]).map(String) : [],
      bisTwin: india.twinOfDcpc.get(Number(r.id)) ?? null,
      withdrawnOn: india.withdrawnOf.get(Number(r.id)) ?? india.twinOfDcpc.get(Number(r.id))?.withdrawnOn ?? null,
      bisMate: india.mateOf.get(Number(r.id)) ?? null,
      draft: source === DRAFT_SOURCE ? (draftById.get(Number(r.id)) ?? { commentFrom: null, commentTo: null, status: null, attachments: [] }) : null,
      vbpl: vbplByKey.get(`${source}|${r.doc_key}`) ?? null,
      twLinked: TW_LINK_SOURCES.includes(source) ? (twLinkedByUrl.get(String(r.url)) ?? []) : [],
    };
  });
  return {
    rows,
    total,
    page,
    pageCount,
    pageSize: size,
    countryCounts,
    allCount,
    kindCounts,
    itemCounts,
    lastCheckedAt: runs.lastCheckedAt,
    auAccessedOn: runs.auAccessedOn,
    ...(outside == null ? {} : { outside }),
  };
}

/** 본문 확인 줄 → 화면 (i) 내용. 품목 이름이 있으면 name(이름·앞뒤 문장), 없고 규제 단어만 있으면 rule(단어·한국어 뜻·앞뒤 문장) */
function bodyMatchOf(c: { name_hits: string[]; rule_hits: string[]; snippets: Record<string, string> } | undefined): OverseasRow["bodyMatch"] {
  if (!c) return null;
  const snip = (w: string) => String(c.snippets?.[w] ?? "");
  if (c.name_hits?.length) {
    return {
      kind: "name",
      hits: c.name_hits.map((h) => h.slice(h.indexOf(":") + 1)).map((zh) => ({ word: zh, ko: null, snippet: snip(zh) })),
      lang: "zh",
      titleOnly: false,
    };
  }
  if (c.rule_hits?.length) {
    return { kind: "rule", hits: c.rule_hits.map((w) => ({ word: w, ko: CN_RULE_KO[w] ?? null, snippet: snip(w) })), lang: "zh", titleOnly: false };
  }
  return null;
}

/** 공포일 칸이 무엇인지와 (i) 설명 */
function dateBasisOf(source: OverseasSource, title: string, stored: string | null): { dateBasis: string | null; dateNote: string | null } {
  // 11단계: 법령 초안은 게시일(상세 화면 "(dd-mm-yyyy)"). 의견수렴 기간은 따로 보인다
  if (source === DRAFT_SOURCE) return { dateBasis: "게시일", dateNote: "포털 상세 화면에 적힌 게시일입니다. 확정 법령의 공포일이 아닙니다. 의견수렴 기간은 따로 보입니다." };
  if (source === "in-dcpc") {
    const g = gazetteDateOf(title) != null;
    return { dateBasis: g ? "관보 게재일" : "인도 화학부 게시일", dateNote: g ? "공포일은 제목에 적힌 인도 관보 게재일입니다." : "공포일은 인도 화학부 누리집에 올라온 날(게시일)입니다." };
  }
  if (source === "in-bis") {
    return { dateBasis: "관보 게재일", dateNote: "공포일은 인도 표준국 표에 적힌 관보(S.O.) 날짜입니다. 시행 예정 줄은 같은 IS 번호의 품질관리명령 날짜입니다." };
  }
  if (source === "eu-cellar" && stored) {
    return { dateBasis: stored, dateNote: stored === "관보 게재일" ? "공포일은 EU 관보 게재일입니다." : "공포일은 문서일입니다(관보 게재일 정보가 없음)." };
  }
  if (source === "ca-justice") return { dateBasis: "개정일", dateNote: "공포일 칸은 캐나다 법령의 마지막 개정일입니다(법무부 법령 사이트 기준)." };
  if (source === "tw-moj") return { dateBasis: "개정일", dateNote: "공포일 칸은 대만 법령 화면의 修正日期입니다(민국 연도를 서기로 바꿈)." };
  if (isKotraSource(source)) return { dateBasis: "공개일", dateNote: "KOTRA가 글을 공개한 날입니다." };
  return { dateBasis: null, dateNote: null };
}

/**
 * 제목 규제 단어(베트남·EU): 관련 품목이 없고 matched_terms 에 규제 단어가 있으면 rule. 앞뒤 문장 대신 원문 제목을 보여 준다.
 * EU 는 혼합물로만 나온 품목 이름("urea (혼합물)")도 rule 로 보여 준다(2026-12-04).
 */
function titleRuleMatch(source: OverseasSource, title: string, itemCount: number, matched: unknown): OverseasRow["bodyMatch"] {
  const words = TITLE_RULE_WORDS[source];
  if (!words || itemCount > 0 || !Array.isArray(matched)) return null;
  const mixtures = (matched as unknown[])
    .map(String)
    .filter((m) => m.endsWith(MIXTURE_MARK))
    .map((m) => ({ word: m, ko: "품목 이름이 혼합물(mixtures of …)로 나옴 — 품목 자체인지 확인 필요", snippet: title }));
  const hits = [...mixtures, ...words.filter((w) => matched.includes(w.word)).map((w) => ({ word: w.word, ko: w.ko, snippet: title }))];
  return hits.length ? { kind: "rule", hits, lang: SITE_BY_SOURCE[source]?.lang ?? "vi", titleOnly: true } : null;
}

/** 요약 카드 "새 해외 문서": 처음 본 날이 최근 7일(오늘 포함, 서울)인 켜진 문서 수, 나라별(건수 많은 순 → 나라 버튼 순). 목록 [최근 7일]과 같은 조건. */
export type OverseasSummary = {
  count: number;
  countries: { code: string; label: string; count: number }[];
  auAccessedOn: string | null; // 호주 자료를 마지막으로 받은 날(화면 맨 아래 출처의 호주 CC BY 표기, 모든 탭)
};

export async function loadOverseasSummary(db: SupabaseClient, today: string): Promise<OverseasSummary> {
  const since = periodStart(OVERSEAS_NEW_DAYS, today);
  const [runs, res, india] = await Promise.all([
    loadOverseasRuns(db),
    db.from(OVERSEAS_TABLE).select("id, country, source, item_nos, matched_terms").eq("is_active", true).gte("first_seen_at", since).not("matched_terms", "cs", BROAD_TERMS_CS).limit(10_000),
    loadIndiaView(db),
  ]);
  if (res.error) throw new Error(`해외 문서 읽기 실패: ${res.error.message}`);
  const hiddenBis = india.hidden; // 86단계: 화학부 줄과 같은 명령·같은 QCO 의 시행 예정 줄은 한 줄로 센다
  const by = new Map<string, number>();
  for (const r of res.data ?? []) {
    if (hiddenBis.has(Number(r.id))) continue;
    // 참고 동향(KOTRA 글 중 품목 이름이 걸리지 않은 글)은 세지 않는다(2026-12-04, 32단계)
    if (isReferenceDoc(String(r.source), Array.isArray(r.item_nos) ? r.item_nos.length : 0, r.matched_terms as string[] | null)) continue;
    by.set(String(r.country), (by.get(String(r.country)) ?? 0) + 1);
  }
  const order = Object.keys(OVERSEAS_COUNTRIES);
  const countries = [...by.entries()]
    .map(([code, count]) => ({ code, label: OVERSEAS_COUNTRIES[code as OverseasCountry] ?? code, count }))
    .sort((a, b) => b.count - a.count || order.indexOf(a.code) - order.indexOf(b.code));
  return { count: countries.reduce((n, c) => n + c.count, 0), countries, auAccessedOn: runs.auAccessedOn };
}

/**
 * 메일 "■ 새 해외 문서"(53단계): 처음 본 시각이 sinceIso 이후인 켜진 문서(카드와 같은 규칙: KOTRA 참고 동향은 뺀다).
 * 국내 확인(07:30) 메일이 그 전 24시간을 넣는다. 처음 본 순서(오래된 것 먼저). 많으면 앞 max 건만.
 */
export async function loadOverseasAlertDocs(
  db: SupabaseClient,
  sinceIso: string,
  items: readonly Pick<ListItem, "no" | "nameKo">[],
  max = 30,
  alertsOff: ReadonlySet<number> = new Set(), // 54단계: 알림 꺼진 품목만 걸린 문서는 뺀다(관련 품목 없는 문서는 그대로)
): Promise<{ docs: AlertOverseasDoc[]; total: number; alertsOffSkipped: number }> {
  const { data, error } = await db
    .from(OVERSEAS_TABLE)
    .select("id, source, country, title, title_ko, doc_type, url, item_nos, matched_terms, first_seen_at")
    .eq("is_active", true)
    .gte("first_seen_at", sinceIso)
    .not("matched_terms", "cs", BROAD_TERMS_CS) // 58단계: 화학 전반 줄은 메일에 넣지 않는다
    .order("first_seen_at")
    .limit(1000);
  if (error) throw new Error(`해외 문서 읽기 실패: ${error.message}`);
  const name = new Map(items.map((it) => [it.no, `${it.no}. ${it.nameKo}`]));
  // 86단계: 인도 표준국 줄과 화학부 줄이 같은 명령이면 메일은 한 번만(화학부 줄로). 짝의 다른 줄이 이번 기간 앞에 처음 보였으면 이미 메일에 나간 것으로 본다
  // 같은 QCO 의 명령·시행 예정 줄은 보이는 줄(처음 본 날이 늦은 줄)만: 시행일이 바뀌면 그 시각에 한 번(india-bis.ts mergeUpcoming)
  const india = await loadIndiaView(db);
  const skipIndia = new Set<number>(india.hidden);
  for (const p of india.pairs) if (Date.parse(p.bis.first_seen_at) < Date.parse(sinceIso)) skipIndia.add(p.dcpc.id);
  const notRef = (data ?? [])
    .filter((r) => !skipIndia.has(Number(r.id)))
    .filter((r) => !isReferenceDoc(String(r.source), Array.isArray(r.item_nos) ? r.item_nos.length : 0, r.matched_terms as string[] | null));
  const offOnly = (r: { item_nos: unknown }) => {
    const nos = (Array.isArray(r.item_nos) ? r.item_nos : []) as number[];
    return nos.length > 0 && nos.every((no) => alertsOff.has(Number(no)));
  };
  const rows = notRef.filter((r) => !offOnly(r));
  const docs = rows.slice(0, max).map((r) => ({
    country: SITE_BY_SOURCE[r.source as OverseasSource]?.countryKo ?? countryKoOf(String(r.country)),
    items: ((r.item_nos ?? []) as number[]).map((no) => name.get(no) ?? `${no}번`),
    title: String(r.title_ko || r.title || ""),
    // 11단계: 법령 초안의 마감일 변경은 종류 글자에 붙인다("의견수렴 초안 마감일 변경")
    kind:
      (docKindInfo(String(r.source), String(r.doc_type ?? ""), String(r.title ?? "")).ko ?? "") +
      (String(r.source) === DRAFT_SOURCE && Array.isArray(r.matched_terms) && (r.matched_terms as string[]).includes(DRAFT_LABEL.deadline) ? " 마감일 변경" : ""),
    url: String(r.url ?? ""),
    // 75단계: 메일 [자세히 보기]가 해외 규제 탭의 그 줄(그날 하루로 좁혀 ?sel=)을 열게
    id: Number(r.id),
    day: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(String(r.first_seen_at))),
  }));
  return { docs, total: rows.length, alertsOffSkipped: notRef.length - rows.length };
}

/** 메일에 넣는 새 해외 문서 기간의 최대 길이(54단계) */
export const OVERSEAS_MAIL_MAX_HOURS = 72;

/**
 * 메일 "■ 새 해외 문서" 기간의 시작(54단계): 마지막으로 메일 단계를 마친 국내 확인 실행(collection_runs regulation-customs 의 note 에
 * "알림 없음" / "알림 모의 발송" / "알림 실제 발송")의 시작 시각. 그런 실행이 최근 72시간 안에 없으면(국내 확인이 며칠 실패) 72시간 전.
 * 메일 단계에서 오류가 나면 그 실행은 기록되지 않아 다음 메일이 그 기간까지 넣는다. 지금 실행은 아직 기록 전이라 겹치지 않는다. migration 없음
 */
export async function overseasMailSince(db: SupabaseClient, now: Date): Promise<{ since: string; basis: string }> {
  const floor = new Date(now.getTime() - OVERSEAS_MAIL_MAX_HOURS * 3600_000).toISOString();
  const { data, error } = await db
    .from("collection_runs")
    .select("started_at, note")
    .eq("source", "regulation-customs")
    .gte("started_at", floor)
    .lt("started_at", now.toISOString())
    .or('note.like."*알림 없음*",note.like."*알림 모의 발송*",note.like."*알림 실제 발송*"')
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`실행 기록 읽기 실패: ${error.message}`);
  const last = data?.[0]?.started_at ? String(data[0].started_at) : null;
  return last ? { since: last, basis: "지난 메일 실행 이후" } : { since: floor, basis: `지난 메일 실행이 ${OVERSEAS_MAIL_MAX_HOURS}시간 안에 없어 ${OVERSEAS_MAIL_MAX_HOURS}시간` };
}

/**
 * 품목 상세 줄(2026-12-04, 29단계): 해외 법령 묶음 감시(캐나다)에서 그 품목이 본문에 나온 법령.
 * "캐나다: Precursor Control Regulations (Potassium permanganate 50 kg)" — 괄호 안은 원문 조각 그대로. 품목 번호 → 줄들. 표가 없으면 빈 지도.
 * EU 수입 조치(44단계)도 한 줄씩: "EU: 반덤핑 53.2% (중국산, 2023-04-14~, 회사별 5.6~27.1%)". url 이 빈 글자면 링크 없음(CELEX 확인 안 됨).
 * 미국 무역위원회 조사(46단계)도 사건마다 한 줄: "미국: 과망간산칼륨 중국산 반덤핑 6차 재검토 진행 중(2026-11-02~)".
 * 진행 중이거나 최근 5년 안에 시작·결정된 사건만(5년 재검토 주기, 그보다 오래된 사건은 해외 규제 탭 묶음에서만 보인다).
 */
/** more = 펼쳐서 볼 전체 목록(98단계 EU 식품첨가물 분류 이름). 없으면 줄 한 줄만 */
export type OverseasLawLine = { text: string; url: string; more?: string[] };
export async function loadOverseasLawLines(db: SupabaseClient, items: readonly ListItem[] = []): Promise<Map<number, OverseasLawLine[]>> {
  const out = new Map<number, OverseasLawLine[]>();
  const { data, error } = await db.from("regulation_overseas_laws").select("source, title, url, item_hits").order("law_id");
  if (!error) {
    for (const r of data ?? []) {
      // 표에 나라 칸이 없어(source 만) 사이트 목록에 없는 출처면 "해외"(출처 코드를 화면에 내지 않음, 54단계)
      const country = SITE_BY_SOURCE[r.source as OverseasSource]?.countryKo ?? "해외";
      for (const h of (r.item_hits ?? []) as { no: number; snippet: string }[]) {
        out.set(h.no, [...(out.get(h.no) ?? []), { text: `${country}: ${r.title} (${h.snippet})`, url: String(r.url) }]);
      }
    }
  }
  for (const g of await loadEuMeasureGroups(db, items)) {
    for (const no of g.itemNos) out.set(no, [...(out.get(no) ?? []), { text: `EU: ${g.line}`, url: g.url ?? "" }]);
  }
  // 88단계 일본 세관 특수관세(우리 품목 줄만 기억, 켜진 줄): "일본 세관: 반덤핑 부과 중 49.5% (한국·중국산, 2016-08-09~2031-12-01)". 표가 없거나 줄이 없으면 아무것도 없음
  const jp = await db
    .from("regulation_overseas_measures")
    .select("hs6, origin, measure_type, measure_name, rate, start_on, end_on")
    .eq("source", CUSTOMS_SOURCE)
    .eq("is_active", true)
    .limit(500);
  if (!jp.error) {
    for (const r of jp.data ?? []) {
      const status = String(r.measure_type ?? "").split(":")[0];
      const origins = String(r.origin ?? "")
        .split(",")
        .filter((o) => o && o !== "-")
        .map((o) => CUSTOMS_ORIGIN_KO[o] ?? o)
        .join("·");
      const period = r.start_on || r.end_on ? `${String(r.start_on ?? "").slice(0, 10)}~${String(r.end_on ?? "").slice(0, 10)}` : "";
      const inside = [origins ? `${origins}산` : "", period].filter(Boolean).join(", ");
      const rate = String(r.rate ?? "").slice(0, 60);
      const text = `일본 세관: ${dutyKo(String(r.measure_name))} ${status}${rate ? ` ${rate}` : ""}${inside ? ` (${inside})` : ""}`;
      const url = status === "조사 중" ? "https://www.customs.go.jp/tokusyu/chosakamotsu_index.htm" : "https://www.customs.go.jp/tokusyu/kazeikamotsu_index.htm";
      for (const it of items.filter((i) => String(i.hs6 ?? "").replace(/\D/g, "") === r.hs6)) out.set(it.no, [...(out.get(it.no) ?? []), { text, url }]);
    }
  }
  // 94단계 대만 세관 반덤핑·상계관세(우리 품목 사건만 기억, 켜진 줄): "대만 세관: 반덤핑 부과 중 31.36% (중국산, 2021-02-22~2031-12-08)"
  const twc = await db
    .from("regulation_overseas_measures")
    .select("hs6, origin, measure_type, measure_name, rate, start_on, end_on")
    .eq("source", TW_CUSTOMS_SOURCE)
    .eq("is_active", true)
    .limit(500);
  if (!twc.error) {
    for (const r of twc.data ?? []) {
      const status = String(r.measure_type ?? "").split(":")[0];
      const period = r.start_on || r.end_on ? `${String(r.start_on ?? "").slice(0, 10)}~${String(r.end_on ?? "").slice(0, 10)}` : "";
      const origins = twcCountriesKo(String(r.origin ?? ""));
      const inside = [origins ? `${origins}산` : "", period].filter(Boolean).join(", ");
      const text = `대만 세관: ${twcDutyKo(String(r.measure_name))} ${status}${r.rate ? ` ${String(r.rate).slice(0, 60)}` : ""}${inside ? ` (${inside})` : ""}`;
      for (const it of items.filter((i) => String(i.hs6 ?? "").replace(/\D/g, "") === r.hs6)) out.set(it.no, [...(out.get(it.no) ?? []), { text, url: TW_CUSTOMS_AD_PAGE }]);
    }
  }
  // 98단계 EU 식품첨가물(우리 E번호·그 그룹, 켜진 줄): "EU 식품첨가물 E 524 허용(식품 분류 7개)" / "EU 식품첨가물 그룹 조건(Group I)(식품 분류 68개)"
  // 요약 줄은 앞 2개 이름만(goods_desc), 전체 분류 이름은 최신 상태 note 에서 펼침으로(새로 저장하지 않음)
  const eufa = await db.from("regulation_overseas_measures").select("hs6, measure_type, measure_name, goods_desc, regulation_id").eq("source", EUFA_SOURCE).eq("is_active", true).order("measure_type").limit(500);
  if (!eufa.error) {
    const st = eufa.data?.length
      ? await db.from("collection_runs").select("note").eq("source", EUFA_RUN_SOURCE).like("note", "% | STATE:%").order("started_at", { ascending: false }).limit(1)
      : null;
    const full = eufaFullCategoriesFromNote(st?.error ? null : st?.data?.[0]?.note);
    for (const r of eufa.data ?? []) {
      const name = String(r.measure_name ?? "");
      const what = r.measure_type === "그룹 조건" ? name : `${name.match(/^E\s*\d+[a-z]?(?:\s*\([ivx]+\))?/i)?.[0] ?? name} 허용`;
      const text = `EU 식품첨가물 ${what}(${String(r.goods_desc ?? "")})`;
      const more = full[String(r.regulation_id ?? "")] ?? [];
      const line: OverseasLawLine = more.length ? { text, url: EUFA_SCREEN_URL, more } : { text, url: EUFA_SCREEN_URL };
      for (const it of items.filter((i) => String(i.hs6 ?? "").replace(/\D/g, "") === r.hs6)) out.set(it.no, [...(out.get(it.no) ?? []), line]);
    }
  }
  // 96단계 대만 57종 식품안전 우려 화학물질(우리 품목 줄만 기억, 켜진 줄): "대만: 식품안전 우려 물질(식품첨가물 관리)"
  const cha = await db.from("regulation_overseas_measures").select("hs6").eq("source", TW_CHA_SOURCE).eq("is_active", true).limit(200);
  if (!cha.error) {
    const hsSet = new Set((cha.data ?? []).map((r) => String(r.hs6)));
    for (const it of items.filter((i) => hsSet.has(String(i.hs6 ?? "").replace(/\D/g, "")))) out.set(it.no, [...(out.get(it.no) ?? []), { text: TW_CHA_FOOD_RISK_LINE, url: TW_CHA_FOOD_RISK_PAGE }]);
  }
  // 유해화학물질 지정 고시(50단계 3): 해제되지 않은 마지막 지정 한 줄씩 "국내 지정 고시(인체등유해성물질): 인체급성유해성 25% … · 제2026-16호, …"
  const dz = await db
    .from("regulation_changes")
    .select("item_no, field, change_type, name_ko, key, after_value, detected_at")
    .eq("source", "law")
    .or(DESIGNATION_OR) // 73단계: 기준 변경 줄도(가장 최근 판의 기준을 보여 준다)
    .limit(1000);
  if (!dz.error) {
    for (const [no, lines] of designationLines((dz.data ?? []).map((r) => ({ ...r, detected_at: String(r.detected_at) })))) {
      for (const text of lines) out.set(no, [...(out.get(no) ?? []), { text, url: "" }]);
    }
  }
  // 인도 관보(48단계): 품목 이름이 걸린 켜진 고시 한 줄씩 "인도 관보: <번역 제목> (2026.11.07, 관보 번호 …)"
  const eg = await db
    .from(OVERSEAS_TABLE)
    .select("title, title_ko, published_on, doc_key, url, item_nos")
    .eq("source", "in-egazette")
    .eq("is_active", true)
    .order("published_on", { ascending: false })
    .limit(500);
  if (!eg.error) {
    for (const r of eg.data ?? []) {
      const text = `인도 관보: ${r.title_ko ?? r.title} (${String(r.published_on ?? "").slice(0, 10).replaceAll("-", ".")}, 관보 번호 ${r.doc_key})`;
      for (const no of (r.item_nos ?? []) as number[]) out.set(no, [...(out.get(no) ?? []), { text, url: String(r.url) }]);
    }
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const fiveYearsAgo = `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`;
  for (const g of await loadItcCaseGroups(db, items)) {
    if (!g.inProgress && g.latestOn < fiveYearsAgo) continue;
    for (const no of g.itemNos) out.set(no, [...(out.get(no) ?? []), { text: `미국: ${itcLine(g, g.itemNames, today)}`, url: g.url }]);
  }
  return out;
}

/** 미국 무역위원회 조사(참고, 46단계) 한 묶음: 같은 사건(Case ID)의 최신 조사 하나 */
export type ItcCaseGroup = {
  caseId: number;
  investigationId: number;
  itemNos: number[];
  items: string[]; // "15. 과망간산칼륨"
  itemNames: string[]; // "과망간산칼륨"
  invNo: string;
  title: string; // 원문 제목
  ko: string; // "과망간산칼륨 중국산 반덤핑 6차 재검토"
  measureKo: string; // 반덤핑
  phaseKo: string; // 6차 재검토
  countriesKo: string; // 중국
  phase: string;
  status: string;
  statusKo: string;
  inProgress: boolean;
  countries: string[];
  startOn: string | null;
  voteOn: string | null;
  determinationOn: string | null;
  latestOn: string; // 시작·표결·결정일 중 가장 늦은 날(없으면 빈 글자)
  ordersSummary: string;
  url: string; // IDS 조사 화면
};

const d10 = (v: unknown) => (v ? String(v).slice(0, 10) : null);

/** 켜진 조사 줄을 사건마다 최신 하나로. 진행 중 먼저, 그다음 최근 날짜 순. 표가 없으면(적용 전) 빈 목록 */
export async function loadItcCaseGroups(db: SupabaseClient, items: readonly ListItem[]): Promise<ItcCaseGroup[]> {
  const { data, error } = await db
    .from("regulation_overseas_cases")
    .select("investigation_id, case_id, inv_no, title, countries, phase, status, start_on, vote_on, determination_on, orders_summary, item_nos")
    .eq("source", "us-itc")
    .eq("is_active", true)
    .not("matched_terms", "cs", BROAD_TERMS_CS); // 58단계: 화학 전반 조사는 DB 에만
  if (error) return [];
  const nameOf = new Map(items.map((i) => [i.no, i.nameKo]));
  const best = new Map<number, { key: string; g: ItcCaseGroup }>();
  for (const r of data ?? []) {
    const itemNos = ((r.item_nos ?? []) as number[]).slice().sort((a, b) => a - b);
    const c = {
      investigationId: Number(r.investigation_id),
      caseId: Number(r.case_id),
      invNo: String(r.inv_no ?? ""),
      title: String(r.title ?? ""),
      countries: (r.countries ?? []) as string[],
      phase: String(r.phase ?? ""),
      status: String(r.status ?? ""),
      startOn: d10(r.start_on),
      voteOn: d10(r.vote_on),
      determinationOn: d10(r.determination_on),
    };
    const itemNames = itemNos.map((n) => nameOf.get(n) ?? String(n));
    const g: ItcCaseGroup = {
      ...c,
      itemNos,
      items: itemNos.map((n) => `${n}. ${nameOf.get(n) ?? ""}`.trim()),
      itemNames,
      ko: itcCaseKo(c, itemNames),
      measureKo: itcMeasureKo(c),
      phaseKo: itcPhaseKo(c),
      countriesKo: c.countries.map(itcCountryKo).join("·"),
      statusKo: itcStatusKo(c.status),
      inProgress: itcInProgress(c.status),
      latestOn: [c.startOn, c.voteOn, c.determinationOn].filter((x): x is string => Boolean(x)).sort().pop() ?? "",
      ordersSummary: String(r.orders_summary ?? ""),
      url: itcCaseUrl(c.caseId, c.investigationId),
    };
    const key = itcLatestKey(c);
    const cur = best.get(c.caseId);
    if (!cur || key > cur.key) best.set(c.caseId, { key, g });
  }
  return [...best.values()]
    .map((b) => b.g)
    .sort((a, b) => Number(b.inProgress) - Number(a.inProgress) || b.latestOn.localeCompare(a.latestOn) || a.caseId - b.caseId);
}

/** EU 수입 조치(참고) 한 묶음: 같은 조치를 원산지만 다르게 받은 줄들을 하나로 */
export type EuMeasureGroup = {
  itemNos: number[];
  items: string[]; // "14. 글루콘산소다"
  hs6: string;
  measure: string; // 쉬운 이름(반덤핑)
  measureName: string; // 원문
  origins: string[]; // CN, IN, VN
  originsKo: string; // 중국·인도
  rate: string;
  companyRates: string;
  companyCount: number;
  startOn: string | null;
  endOn: string | null;
  regulationId: string;
  celex: string;
  url: string | null; // CELLAR 에서 CELEX 가 확인된 것만 EUR-Lex 원문
  goodsDesc: string;
  line: string; // 품목 상세 한 줄 글자
};

/** 지금 걸린 EU 수입 조치(켜진 줄)를 묶어서. 표가 없으면(적용 전) 빈 목록 */
export async function loadEuMeasureGroups(db: SupabaseClient, items: readonly ListItem[]): Promise<EuMeasureGroup[]> {
  const { data, error } = await db
    .from("regulation_overseas_measures")
    .select("hs6, origin, measure_type, measure_name, goods_desc, regulation_id, celex, celex_ok, rate, company_rates, company_count, start_on, end_on")
    .eq("source", "eu-a2m")
    .eq("is_active", true)
    .order("hs6")
    .order("measure_type");
  if (error) return [];
  const groups = new Map<string, EuMeasureGroup>();
  for (const r of data ?? []) {
    const key = [r.hs6, r.measure_type, r.regulation_id, r.goods_desc, r.rate, r.company_rates, r.start_on, r.end_on].join("|");
    const its = items.filter((i) => i.hs6 === r.hs6);
    const g =
      groups.get(key) ??
      ({
        itemNos: its.map((i) => i.no),
        items: its.map((i) => `${i.no}. ${i.nameKo}`),
        hs6: String(r.hs6),
        measure: measureKo(String(r.measure_name)),
        measureName: String(r.measure_name),
        origins: [],
        originsKo: "",
        rate: String(r.rate ?? ""),
        companyRates: String(r.company_rates ?? ""),
        companyCount: Number(r.company_count ?? 0),
        startOn: r.start_on ? String(r.start_on).slice(0, 10) : null,
        endOn: r.end_on ? String(r.end_on).slice(0, 10) : null,
        regulationId: String(r.regulation_id ?? ""),
        celex: String(r.celex ?? ""),
        url: r.celex_ok && r.celex ? eurLexCelexUrl(String(r.celex)) : null,
        goodsDesc: String(r.goods_desc ?? ""),
        line: "",
      } satisfies EuMeasureGroup);
    if (!g.origins.includes(String(r.origin))) g.origins.push(String(r.origin));
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    originsKo: g.origins.map((o) => ORIGIN_KO[o] ?? o).join("·"),
    line: measureLine({ measureName: g.measureName, rate: g.rate, companyRates: g.companyRates, origins: g.origins, startOn: g.startOn, endOn: g.endOn }),
  }));
}
