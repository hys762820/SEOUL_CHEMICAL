// 해외 12곳 어댑터가 같이 쓰는 것: 문서 모양, 사이트 목록, 예의 바른 요청 도구(간격·동시 요청 수·다시 시도·요청 상한).
// 모든 사이트가 인증키 없이 공개 주소만 쓴다. User-Agent 는 우리 이름·메일 없는 일반 이름.
// robots.txt·사이트 규칙은 2026-12-02 확인(regulation.md "해외 규제" 참고).

export const OVERSEAS_USER_AGENT = "regulation-monitor/1.0";

export type OverseasSource =
  | "cn-gov"
  | "cn-mem"
  | "vn-vanban"
  | "jp-egov"
  | "au-frl"
  | "us-fr"
  | "uk-leg"
  | "at-ris"
  | "se-riksdag"
  | "in-dcpc"
  | "eu-cellar"
  | "ca-justice"
  | "kr-kotra-cn"
  | "kr-kotra-jp"
  | "tw-moj"
  | "eu-a2m"
  | "us-itc"
  | "uk-govuk"
  | "in-egazette"
  | "vn-congbao"
  | "in-bis";

/** ko: 한국어 출처(KOTRA, 2026-12-04 32단계). 품목 한글 이름으로 맞춘다(_lib/kotra-match.ts) */
export type OverseasLang = "en" | "zh" | "ja" | "vi" | "de" | "sv" | "ko";

/** 사이트 하나의 고정 정보. 간격·상한은 사이트 규칙(robots Crawl-delay, 이용 안내)에 맞췄다. */
export type SiteInfo = {
  source: OverseasSource;
  country: string; // 나라 코드
  countryKo: string; // 화면 이름
  siteKo: string; // 출처 이름(화면·실행 기록)
  lang: OverseasLang; // 검색·제목 맞추기에 쓰는 품목 이름 언어
  kind: "list" | "search"; // list: 최근 목록을 받아 제목에서 품목 이름 찾기 / search: 품목마다 사이트 검색
  gapMs: number; // 요청 사이 간격
  concurrency: number; // 동시 요청 수
  maxRequests: number; // 한 번 실행의 요청 수 상한(다시 시도 포함)
  home: string; // 사이트 주소
  /**
   * 연도와 상관없이 목록 전부를 기준으로 둔다(2026-12-04, 인도). 어댑터는 since 를 쓰지 않고 목록 전부를 주고,
   * 새 줄의 처음 본 날은 늘 공포일 09:00(서울)이라 지난 문서가 카드·[최근 7일]에 몰리지 않는다.
   * 올해 이력 불러오기에서도 공포일이 since 전인 줄을 끄지 않는다(목록에서 사라진 줄만 끈다).
   */
  allYears?: boolean;
  /** 요청 하나를 기다리는 최대 시간(기본 60초). 미국 무역위원회 조사 파일(약 37MB, 2026-12-06 35초)은 150초 */
  timeoutMs?: number;
  /**
   * 111단계(2026-12-11): 매일 실행에서 이 사이트 하나의 수집 시간 상한(기본 SITE_TIME_LIMIT_MS 60초). 올해 이력·손 명령에는 걸지 않는다.
   * 최근 06:38 실행 시간보다 넉넉하게: 베트남 법령문서 약 185초 → 220초, 영국 법령 135~145초 → 190초, EU 수입 조치 약 95초 → 140초,
   * 오스트리아·일본 e-Gov 약 45~50초 → 90초. 캐나다는 배포에서 3~5초지만 PC 에서 55~60초(12/11 dry-run 60초 상한에 걸림) → 90초.
   */
  timeLimitMs?: number;
};

/** 111단계: 사이트 하나의 매일 수집 시간 상한 기본값 */
export const SITE_TIME_LIMIT_MS = 60_000;

/** 111단계: 사이트의 매일 수집 시간 상한 */
export const siteTimeLimitMs = (site: Pick<SiteInfo, "timeLimitMs">): number => site.timeLimitMs ?? SITE_TIME_LIMIT_MS;

/** 111단계: 시간 상한을 넘었을 때 실행 기록에 남기는 글(사이트·별도 작업 같이 씀) */
export const timeLimitText = (limitMs: number): string => `시간 초과(출처 상한 ${Math.round(limitMs / 1000)}초), 다음 날 다시`;

export const SITES: readonly SiteInfo[] = [
  { source: "cn-gov", country: "CN", countryKo: "중국", siteKo: "중국 국무원", lang: "zh", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 100, home: "https://www.gov.cn/zhengce/zuixin/" },
  { source: "cn-mem", country: "CN", countryKo: "중국", siteKo: "중국 응급관리부", lang: "zh", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 120, home: "https://www.mem.gov.cn/gk/tzgg/" },
  { source: "vn-vanban", country: "VN", countryKo: "베트남", siteKo: "베트남 정부 법령문서", lang: "vi", kind: "search", gapMs: 1000, concurrency: 1, maxRequests: 150, home: "https://vanban.chinhphu.vn/", timeLimitMs: 220_000 },
  { source: "jp-egov", country: "JP", countryKo: "일본", siteKo: "일본 e-Gov 법령검색", lang: "ja", kind: "search", gapMs: 1000, concurrency: 1, maxRequests: 100, home: "https://laws.e-gov.go.jp/", timeLimitMs: 90_000 },
  // 호주: robots.txt Crawl-delay 10. 상한은 올해 이력 불러오기(500건씩 쪽 넘기기 + 새 문서 시행일)를 생각해 80번
  { source: "au-frl", country: "AU", countryKo: "호주", siteKo: "호주 연방법령등록부", lang: "en", kind: "list", gapMs: 10000, concurrency: 1, maxRequests: 80, home: "https://www.legislation.gov.au/" },
  { source: "us-fr", country: "US", countryKo: "미국", siteKo: "미국 연방관보", lang: "en", kind: "search", gapMs: 1000, concurrency: 1, maxRequests: 100, home: "https://www.federalregister.gov/" },
  // 영국: robots.txt Crawl-delay 5
  { source: "uk-leg", country: "GB", countryKo: "영국", siteKo: "영국 법령(legislation.gov.uk)", lang: "en", kind: "search", gapMs: 5000, concurrency: 1, maxRequests: 100, home: "https://www.legislation.gov.uk/", timeLimitMs: 190_000 },
  // 오스트리아: OGD 안내 "최대 초당 0.5회(요청 사이 2초), 병렬 연결 없음"
  { source: "at-ris", country: "AT", countryKo: "오스트리아", siteKo: "오스트리아 연방법령정보시스템", lang: "de", kind: "search", gapMs: 2000, concurrency: 1, maxRequests: 100, home: "https://data.bka.gv.at/ris/api/v2.6/", timeLimitMs: 90_000 },
  { source: "se-riksdag", country: "SE", countryKo: "스웨덴", siteKo: "스웨덴 의회 공개데이터", lang: "sv", kind: "search", gapMs: 1000, concurrency: 1, maxRequests: 100, home: "https://data.riksdagen.se/" },
  // 인도(2026-12-04): 화학석유화학부 QCO 공고 목록 한 장. robots.txt 는 403(읽을 수 없음), 목록은 200. 하루 요청 1번
  { source: "in-dcpc", country: "IN", countryKo: "인도", siteKo: "인도 화학석유화학부", lang: "en", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 10, home: "https://chemicals.gov.in/", allYears: true },
  // EU(2026-12-04, 29단계): 출판국 CELLAR SPARQL 공개 창구(키 없음, robots 허용). 하루 1번(최근 30일). eur-lex.europa.eu 는 자동 요청에 202 빈 응답이라 부르지 않는다
  { source: "eu-cellar", country: "EU", countryKo: "EU", siteKo: "EU 관보", lang: "en", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 10, home: "https://publications.europa.eu/" },
  // 캐나다(2026-12-04, 29단계): 법무부 법령 XML(robots.txt 없음). 정해 둔 법령 3개의 마지막 개정일만 비교(법령 묶음 감시, watchLaws). 하루 3번
  { source: "ca-justice", country: "CA", countryKo: "캐나다", siteKo: "캐나다 법무부 법령", lang: "en", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 15, home: "https://laws-lois.justice.gc.ca/", timeLimitMs: 90_000 },
  // KOTRA 중국 글로벌 이슈 모니터링(2026-12-04, 32단계): 공공데이터포털 API(키 REGULATION_DATA_GO_KR_KEY). 법령 원문이 아니라 무역관 이슈 글(참고 동향).
  // 매일 무역관 지정 없이 최신 20건 1번, 올해 이력(--load-history)은 100건씩 끝까지(2026-12-04 전체 86건). KOTRA 누리집은 robots.txt 전체 금지라 열지 않는다
  { source: "kr-kotra-cn", country: "CN", countryKo: "중국", siteKo: "KOTRA 중국 동향", lang: "ko", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 10, home: "https://www.data.go.kr/data/15146888/openapi.do" },
  // KOTRA 일본 글로벌 이슈 모니터링(2026-12-04, 33단계): 중국과 같은 어댑터(kotra/), 주소만 다름. 매일 1번(최신 20건)
  // 대만(2026-12-05, 36단계): 法務部 全國法規資料庫 법령 화면(LawAll.aspx, robots 허용) 10개의 修正日期만 비교(법령 묶음 감시, watchLaws). 하루 10번, 1.1초 간격
  { source: "tw-moj", country: "TW", countryKo: "대만", siteKo: "대만 全國法規資料庫", lang: "zh", kind: "list", gapMs: 1100, concurrency: 1, maxRequests: 15, home: "https://law.moj.gov.tw/" },
  { source: "kr-kotra-jp", country: "JP", countryKo: "일본", siteKo: "KOTRA 일본 동향", lang: "ko", kind: "list", gapMs: 1000, concurrency: 1, maxRequests: 10, home: "https://www.data.go.kr/data/15178608/openapi.do" },
  // EU 수입 조치(2026-12-05, 44단계): 집행위 Access2Markets 화면이 부르는 JSON(공식 문서 API 아님, robots 허용 /access-to-markets/api/). 화면·/search? 는 부르지 않는다.
  // 매일 lastupdate 1번 → 지난번과 같으면 끝. 바뀌었으면 28 HS6 × 원산지 3(CN·IN·VN) = 84번 + CELEX 확인(EU 출판국 CELLAR) 1번. 1.1초 간격
  { source: "eu-a2m", country: "EU", countryKo: "EU", siteKo: "EU 수입 조치(Access2Markets)", lang: "en", kind: "list", gapMs: 1100, concurrency: 1, maxRequests: 100, home: "https://trade.ec.europa.eu/access-to-markets/en/home", timeLimitMs: 140_000 }, // 111단계 140초(2026-12-12 고침: 값이 빠져 60초가 걸렸다)
  // 미국 무역위원회 조사 현황(2026-12-06, 46단계): IDS 파일 investigations.json(미국 공공 영역, data.gov "Investigations Database System", daily).
  // ids.usitc.gov 는 robots.txt 없음, www.usitc.gov robots Crawl-delay 10 → 10초 간격. 매일 HEAD 1번(Last-Modified) → 지난 성공 값과 같으면 끝, 다르면 파일 1번
  { source: "us-itc", country: "US", countryKo: "미국", siteKo: "미국 무역위원회 조사(USITC)", lang: "en", kind: "list", gapMs: 10000, concurrency: 1, maxRequests: 6, home: "https://ids.usitc.gov/", timeoutMs: 150_000 },
  // 영국 정부 안내(2026-12-06, 46단계): GOV.UK search API(robots 는 /search/all*·/*/print 만 막음, OGL v3.0). 품목 이름마다 1번(따옴표 검색), 1초 간격
  { source: "uk-govuk", country: "GB", countryKo: "영국", siteKo: "영국 정부 안내(GOV.UK)", lang: "en", kind: "search", gapMs: 1000, concurrency: 1, maxRequests: 60, home: "https://www.gov.uk/" },
  // 인도 관보(2026-12-06, 48단계): egazette.gov.in 특별호(Extra Ordinary) 목록(ASP.NET 화면, robots.txt 없음). 서버가 인증서 중간 사슬을 빠뜨려
  // node:https 에 공개 중간 인증서 2개를 더해 확인한다(in-egazette/real.ts). 2.5초 간격. 매일 약 7번(첫 화면·postback·목록·쪽 넘김),
  // 올해 이력은 4개 부처 × 달마다 검색(약 100번)이라 상한 150
  // 베트남 정부 전자관보(2026-12-08, 63단계): congbao.chinhphu.vn(robots "Allow: /"). 매일 RSS(최근 게재 문서 50건, 약 3주) 1번,
  // 올해 이력은 게재 문서 목록 /van-ban-dang-cong-bao/trang-{N}.htm(10건씩, 2026-01-01 까지 약 245쪽)을 2초 간격으로. 문서 상세·PDF 는 열지 않는다
  // 65단계: 제목에 수출 단어가 있는 새 문서만 상세 1번 + DOCX 1번(부속표 HS). 올해 이력 상한은 목록 약 224쪽 + 수출 문서 × 2
  { source: "vn-congbao", country: "VN", countryKo: "베트남", siteKo: "베트남 전자관보", lang: "vi", kind: "list", gapMs: 2000, concurrency: 1, maxRequests: 300, home: "https://congbao.chinhphu.vn/" },
  { source: "in-egazette", country: "IN", countryKo: "인도", siteKo: "인도 관보(The Gazette of India)", lang: "en", kind: "list", gapMs: 2500, concurrency: 1, maxRequests: 150, home: "https://egazette.gov.in/" },
  // 인도 표준국(2026-12-09, 86단계): Scheme-I 의무 인증 제품 표(약 1.7MB, 12.7초) + Upcoming QCOs 표 각 1번(하루 2번, 2.5초 간격).
  // robots.txt 는 /wp-admin/ 만 막음. ?lang=en 을 붙인다(없으면 힌디어 화면으로 302). 연도와 상관없이 표 전부를 기준으로(화학부 목록과 같음)
  { source: "in-bis", country: "IN", countryKo: "인도", siteKo: "인도 표준국(BIS)", lang: "en", kind: "list", gapMs: 2500, concurrency: 1, maxRequests: 6, home: "https://www.bis.gov.in/", allYears: true, timeoutMs: 90_000 },
];

export const SITE_BY_SOURCE: Readonly<Record<OverseasSource, SiteInfo>> = Object.fromEntries(
  SITES.map((s) => [s.source, s]),
) as Record<OverseasSource, SiteInfo>;

/** 사이트에서 찾은 문서 하나(원문 그대로, 요약·번역 없음). */
export type OverseasDoc = {
  officialAbstract?: string; // 검색어 대조용 원문 초록. 문서 본문으로 간주하지 않는다.
  docKey: string; // 사이트 안 문서 번호(없으면 원문 주소)
  title: string; // 원문 제목
  docType: string; // 사이트가 준 종류(없으면 빈 글자)
  issuer: string; // 사이트가 준 발행 기관(없으면 빈 글자)
  publishedOn: string | null; // YYYY-MM-DD (화면에서는 "공포일")
  /**
   * 시행일 YYYY-MM-DD. null = 사이트가 시행일을 주지 않음(화면 "-"), 빈 값(undefined) = 목록·검색 응답에 없어 문서마다 따로 물어야 함
   * (영국·호주·오스트리아·스웨덴·베트남, fetchEffective). 일본·미국은 검색 응답에 들어 있어 바로 채운다. 중국 2곳은 본문에서 읽는다.
   */
  effectiveOn?: string | null;
  url: string; // 원문 링크
  /**
   * 올해 이력 불러오기(--load-history)에서 처음 본 날(first_seen_at)을 정하는 날짜. 빈 값(undefined) = publishedOn(그날 09:00 서울),
   * null = 사이트가 그 문서가 올해 나온 날을 주지 않아 불러온 시각(스웨덴: publishedOn 은 처음 제정일이고 올해 개정 날짜는 없다).
   */
  historyDate?: string | null;
  /** 시행일이 여러 개(본문·등록부에서 읽은 경우). effectiveOn 에는 오늘 이후 가장 빠른 날 */
  effectiveMulti?: boolean;
  /** 시행일을 읽은 원문 문장(200자 이내) */
  effectiveSource?: string | null;
  /** 처음 제정일(스웨덴: 공포일 칸은 비우고 여기에) */
  enactedOn?: string | null;
  /** 처음 본 날로 쓸 시각(ISO). 사이트가 반영 시각을 줄 때(스웨덴 riksdagen publicerad). 있으면 매일·올해 이력 모두 이 값 */
  seenAt?: string | null;
  /** 마지막 개정 표시(스웨덴 부제 "t.o.m. SFS 2026:2012"). 매일 실행에서 값이 바뀌면 새 개정으로 본다 */
  versionLabel?: string | null;
  /** 공포일 칸이 무엇인지(EU: "관보 게재일" 또는 "문서일", 2026-12-04). regulation_overseas_docs.date_basis */
  dateBasis?: string | null;
  /** 원문 요약(KOTRA smmarCn, HTML 글자만 풂, 2026-12-04 32단계). regulation_overseas_docs.summary. 다른 사이트는 없음 */
  summary?: string | null;
};

/** 법령 묶음 감시(캐나다, 2026-12-04): 정해 둔 법령 하나의 지금 판. text = 본문 글자(품목 이름·원문 조각을 찾는 데만 쓰고 저장하지 않음) */
/** titleKo: 화면 한국어 이름(104단계 캐나다 추가 법령부터, 없으면 원문 제목을 번역) */
export type WatchedLaw = { lawId: string; title: string; titleKo?: string; url: string; lastAmendedOn: string | null; text: string };

/** 시행일 읽은 결과(fetchEffective 가 날짜만 돌려주면 multi=false, source=null 로 본다) */
export type EffectiveInfo = { date: string | null; multi?: boolean; source?: string | null };

/**
 * EU 수입 조치(Access2Markets, 44단계) 한 줄: HS6 × 원산지의 일반 관세가 아닌 조치. 회사별 세율은 한 줄에 범위로 묶었다.
 * 고르기·묶기는 어댑터(eu-a2m/real.ts)가 한다. 날짜는 YYYY-MM-DD(끝 없음 = null).
 */
export type EuMeasure = {
  hs6: string;
  origin: string; // 부른 원산지 ISO2
  measureType: string; // 552 등
  measureName: string; // 원문 type
  measureOrigin: string; // 응답 origin 원문(China, ERGA OMNES)
  goodsDesc: string; // 세분 품목 설명 원문
  regulationId: string; // R2307520
  rate: string; // 기본 세율(회사 지정 없음·Other). 없으면 빈 글자
  companyRates: string; // 회사별 세율 범위 "5.60%~27.10%"(하나면 그 값). 없으면 빈 글자
  companyCount: number;
  startOn: string | null;
  endOn: string | null;
};

/**
 * 미국 무역위원회 조사 하나(IDS, 46단계). 수입 피해 조사(Import Injury)만. 날짜는 YYYY-MM-DD.
 * 담당자(Staff·Case Manager)·참가자(Participants)·증인 칸은 어댑터가 읽는 즉시 버린다(us-itc/real.ts).
 */
export type ItcCase = {
  investigationId: number;
  caseId: number;
  invNo: string; // 조사 번호 원문(731-TA-125 등)
  title: string; // Full Title 원문
  countries: string[]; // 나라 이름 원문(China)
  phase: string; // Preliminary, Final, Review …
  status: string; // Active, Adequacy, Completed …
  startOn: string | null;
  voteOn: string | null;
  determinationOn: string | null;
  ordersSummary: string; // 상무부 명령 "A-570-001 China 발령 1984-01-31" (참고만)
  productGroup?: string; // 품목군 코드(CH 화학·의약 등, 58단계). 없으면 빈 글자
};

/** 조사 파일 한 번 받은 결과: 파일 안 갱신 시각(date 칸)과 수입 피해 조사 전부, 파일 전체 건수 */
export type ItcFile = { fileDate: string; total: number; cases: ItcCase[] };

/**
 * CELEX 확인 결과(EU 수입 조치, 44단계 보강): found = 있음(자원 주소 2xx·3xx), missing = 없음(404),
 * unknown = 확인 못 함(5xx·시간 초과·그 밖, "번호: 이유"). missing·unknown 은 표에 확인 안 됨으로 남아 다음 날 다시 본다.
 */
export type CelexCheck = { found: Set<string>; missing: string[]; unknown: string[] };

/** 사이트가 사람 확인 화면·403·503 을 주면 그 사이트의 남은 요청을 멈춘다(오스트리아, 2026-12-03 담당자 결정). */
export class SiteStopError extends Error {}

/** 111단계: 사이트 수집 시간 상한을 넘어 멈춤(멈춤의 한 가지라 SiteStopError 를 잇는다: 남은 요청은 보내지 않는다) */
export class SiteTimeoutError extends SiteStopError {}

/** 검색형 사이트에 넘기는 한 품목의 검색 조건. */
export type SearchQuery = {
  terms: string[]; // 그 언어 품목 이름(영어는 Wikidata 이름 + 한국환경공단 영문명)
  cas: string; // CAS 번호(미국·영국만 씀)
  hs6: string; // HS 6자리(미국만 씀, "2905.45" 모양으로)
};

/**
 * 막힘으로 보는 응답(2026-12-07, 53단계): 403·412·429·503 이면 다시 시도하지 않고 그 사이트를 멈춘다.
 * 어댑터가 acceptStatus 로 직접 받겠다고 한 번호는 어댑터가 판단한다(인도 관보 등).
 */
export const STOP_STATUS: readonly number[] = [403, 412, 429, 503];

/**
 * 사람 확인 화면(봇 확인·접근 거부 화면)으로 보는 글자. HTML 응답의 앞부분만 본다.
 * 일반 화면에도 있을 수 있는 "captcha" 한 단어만으로는 멈추지 않는다(제목·확인 화면 표식으로만).
 */
const HUMAN_CHECK = /cf-chl-|challenge-platform|<title>[^<]{0,80}(just a moment|attention required|access denied|captcha|security check)|are you a robot|verify you are human/i;

/** 사람 확인 화면이면 그 말, 아니면 null */
export function humanCheckReason(html: string): string | null {
  return HUMAN_CHECK.test(html.slice(0, 20_000)) ? "사람 확인 화면" : null;
}

/** 한 번 실행 동안 사이트 하나의 요청을 맡는다: 간격, 동시 요청 수, 다시 시도 2번(간격 늘려서), 요청 상한, 막히면 멈춤. */
export class PoliteClient {
  calls = 0;
  retries = 0;
  /** 막혀서 멈춘 까닭(53단계). 한 번 멈추면 이 실행 동안 그 사이트의 요청은 보내지 않고 SiteStopError 를 던진다 */
  stopped: string | null = null;
  /** 111단계: 수집 시간 상한을 넘어 멈췄으면 그 글(timeLimitText). 부르는 쪽은 비교·저장을 하지 않는다 */
  timedOut: string | null = null;
  readonly startedAt = Date.now();
  /** 111단계: 수집 시간 상한(ms). null 이면 상한 없음(올해 이력·손 명령) */
  readonly timeLimitMs: number | null;
  private deadlineAt: number | null;
  private nextAt = 0;
  private active = 0;
  private waiting: (() => void)[] = [];

  readonly site: SiteInfo;

  // 실행 파일(node 타입 지우기)이 읽을 수 있게 매개변수 속성(constructor(readonly site)) 대신 따로 적는다.
  constructor(site: SiteInfo, opts: { timeLimitMs?: number | null } = {}) {
    this.site = site;
    this.timeLimitMs = opts.timeLimitMs ?? null;
    this.deadlineAt = this.timeLimitMs != null ? this.startedAt + this.timeLimitMs : null;
  }

  /** 수집이 끝난 뒤의 다음 단계(비교·저장)에 시간을 새로 준다(2026-12-12). 상한이 없던 실행과 이미 멈춘 사이트는 그대로 */
  startPhase(limitMs: number): void {
    if (this.deadlineAt == null || this.stopped) return;
    this.deadlineAt = Date.now() + Math.max(0, limitMs);
  }

  /** 111단계: 남은 시간(ms). 상한이 없으면 null */
  private remaining(): number | null {
    return this.deadlineAt == null ? null : this.deadlineAt - Date.now();
  }

  /** 111단계: 시간 상한을 넘었으면 멈춘다(남은 요청은 보내지 않는다) */
  private checkDeadline(): void {
    const left = this.remaining();
    if (left != null && left <= 0) this.timeOut();
  }

  private timeOut(): never {
    const text = timeLimitText(this.timeLimitMs ?? 0);
    this.timedOut ??= text;
    this.stopped ??= text;
    throw new SiteTimeoutError(text);
  }

  get capReached(): boolean {
    return this.calls >= this.site.maxRequests;
  }

  private async slot(): Promise<void> {
    while (this.active >= this.site.concurrency) await new Promise<void>((r) => this.waiting.push(r));
    this.active += 1;
    // 간격: 사이트 전체에서 요청 시작 사이를 gapMs 이상 둔다(동시 요청이 2개여도 시작은 띄운다).
    const now = Date.now();
    const wait = Math.max(0, this.nextAt - now);
    this.nextAt = Math.max(now, this.nextAt) + this.site.gapMs;
    if (wait > 0) await sleep(wait);
  }

  private release(): void {
    this.active -= 1;
    this.waiting.shift()?.();
  }

  /**
   * 요청 하나. 네트워크 오류·5xx(503 제외)는 2번까지 다시 시도(간격을 2배, 4배로, Retry-After 가 있으면 그만큼).
   * 403·412·429·503 또는 사람 확인 화면이면 다시 시도하지 않고 이 사이트를 멈춘다(SiteStopError, 53단계).
   * acceptStatus: 오류가 아니라 정상 응답으로 돌려줄 상태 번호(예: 일본 e-Gov 의 "0건" 404).
   */
  async fetch(url: string, init: RequestInit = {}, acceptStatus: number[] = []): Promise<Response> {
    let lastError = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      this.throwIfStopped();
      this.checkDeadline();
      if (this.capReached) throw new Error(`요청 상한 ${this.site.maxRequests}번에 닿음`);
      await this.slot();
      // 111단계: 간격을 기다리는 동안 상한을 넘었으면 보내지 않는다
      if ((this.remaining() ?? 1) <= 0) {
        this.release();
        this.timeOut();
      }
      this.calls += 1;
      if (attempt > 0) this.retries += 1;
      let res: Response | null = null;
      // 요청 하나의 기다림은 기본 60초, 수집 상한이 있으면 남은 시간까지만
      const left = this.remaining();
      const waitMs = left == null ? (this.site.timeoutMs ?? 60_000) : Math.max(1, Math.min(this.site.timeoutMs ?? 60_000, left));
      try {
        res = await fetch(url, {
          ...init,
          headers: { "User-Agent": OVERSEAS_USER_AGENT, ...(init.headers ?? {}) },
          signal: AbortSignal.timeout(waitMs),
        });
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      } finally {
        this.release();
      }
      // 111단계: 남은 시간에 끊긴 요청이면 다시 시도하지 않고 멈춘다
      if (!res) this.checkDeadline();
      if (res && acceptStatus.includes(res.status)) return res;
      if (res && STOP_STATUS.includes(res.status)) this.stop(`HTTP ${res.status}: 사이트가 요청을 막음, 이 사이트는 오늘 멈춤`);
      if (res?.ok) {
        // HTML 이면 앞부분만 보고 사람 확인 화면인지 본다(본문은 clone 으로 읽어 부르는 쪽이 그대로 쓴다)
        if (/html/i.test(res.headers.get("content-type") ?? "")) {
          const reason = humanCheckReason(await res.clone().text());
          if (reason) this.stop(`${reason}: 이 사이트는 오늘 멈춤`);
        }
        return res;
      }
      if (res && res.status < 500) throw new Error(`HTTP ${res.status}`);
      if (res) lastError = `HTTP ${res.status}`;
      const retryAfter = Number(res?.headers.get("retry-after") ?? "");
      const backoff = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : this.site.gapMs * 2 ** (attempt + 1);
      // 111단계: 쉬고 다시 시도할 시간이 남지 않았으면 다시 시도하지 않고 멈춘다
      const leftNow = this.remaining();
      if (attempt < 2 && leftNow != null && leftNow <= backoff) this.timeOut();
      if (attempt < 2) await sleep(backoff);
    }
    throw new Error(`3번 시도 모두 실패: ${lastError}`);
  }

  /**
   * fetch 대신 직접 요청하는 어댑터(인도 관보: 인증서 사슬을 채워야 해서 node:https)를 위한 자리 하나.
   * 간격·동시 요청 수·요청 상한은 fetch 와 똑같이 센다. 다시 시도는 하지 않는다(부르는 쪽이 멈춤을 정한다).
   */
  async run<T>(work: () => Promise<T>): Promise<T> {
    this.throwIfStopped();
    this.checkDeadline();
    if (this.capReached) throw new Error(`요청 상한 ${this.site.maxRequests}번에 닿음`);
    await this.slot();
    this.calls += 1;
    try {
      return await work();
    } finally {
      this.release();
    }
  }

  seconds(): number {
    return Math.round((Date.now() - this.startedAt) / 100) / 10;
  }

  /** 이 사이트를 멈춘다(남은 요청은 보내지 않는다). 어댑터가 막힘을 직접 알아챘을 때도 쓴다 */
  stop(reason: string): never {
    this.stopped ??= reason;
    throw new SiteStopError(reason);
  }

  private throwIfStopped(): void {
    if (this.stopped) throw new SiteStopError(this.stopped);
  }
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** HTML 글자 참조 몇 가지를 원래 글자로(패키지 없이). */
export function decodeHtml(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** 태그를 빼고 공백을 하나로. */
/**
 * 베트남어 맞춰 보기용 글자(2026-12-04): 성조·모음 표시를 빼고 đ→d, 소문자. vanban.chinhphu.vn 검색이 표시를 무시하고 글자 일부도 맞추므로
 * ("urê" 검색에 "Sinosure"가 걸림) 받은 제목을 이 글자로 바꿔 단어 단위로 다시 맞춘다.
 */
export function foldVi(s: string): string {
  return s.replace(/[đĐ]/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** 베트남어 제목에 이름이 단어 단위로 있는지(표시 무시, 앞뒤가 글자·숫자가 아니어야 함). "urê"는 "Sinosure"에 걸리지 않는다. */
export function viTitleHas(title: string, term: string): boolean {
  const t = foldVi(term).trim();
  if (!t) return false;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, "u").test(foldVi(title));
}

export function plainText(html: string): string {
  return decodeHtml(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** 오늘(서울)에서 days 날 전 YYYY-MM-DD */
export function seoulDaysAgo(days: number, now = new Date()): string {
  const d = new Date(now.getTime() - days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** 목록형 어댑터에 넘기는 추가 조건(인도 관보, 48단계) */
export type ListOptions = {
  /** 최근 목록이 since 까지 닿지 않으면 검색으로 채운다(올해 이력·지난 확인 뒤 빠진 날). false 면 최근 목록만(처음 실행) */
  fill?: boolean;
  /** 베트남 전자관보(65단계): 이 문서 번호(id)보다 큰 문서만 새 문서로 보고 부속표를 연다(지난 성공 실행 기록의 "전자관보 마지막 id"). 없으면 모두 */
  afterId?: number;
  /**
   * EU CLP 부속서 VI 감시(eu-cellar, 2026-12-08 68단계): 지난 성공 실행 기록에 남긴 "이미 본" CLP 개정 CELEX.
   * null(기록 없음, 첫날) = 지금 목록을 모두 "이미 본 것"으로 채우고 본문은 열지 않는다. 없으면(undefined) CLP 감시를 하지 않는다
   */
  clpSeen?: string[] | null;
  /**
   * 베트남 전자관보 시행일(2026-12-10, 9단계): 어댑터가 시행일 처리 결과·실패 원인을 한 줄씩 넣는다(실행 기록 note 에 붙음, 오류로 세지 않음).
   * 매일 확인의 목록 1쪽 요청이 실패해도 RSS 수집은 그대로 돌려준다
   */
  effectiveLog?: string[];
};

/**
 * 사이트 어댑터 하나의 모양. list 사이트는 listRecent, search 사이트는 search 를 쓴다.
 * since(YYYY-MM-DD, 서울 날짜): 이 날 이후 문서만 돌려준다(공포일·발행일 기준, 스웨덴만 부제의 개정 연도도 본다).
 * 매일 실행은 30일 전, 올해 이력 불러오기(--load-history)는 2026-01-01 처럼 준다. 품목당 건수 제한은 없고 사이트별 요청 상한(maxRequests)만 있다.
 */
export interface OverseasSiteAdapter {
  readonly source: OverseasSource;
  readonly mode: "sample" | "real";
  /** 목록형: since 이후 목록(제목에서 품목 이름 찾기는 overseas-check.ts 가 한다) */
  listRecent?(client: PoliteClient, since: string, opts?: ListOptions): Promise<OverseasDoc[]>;
  /** 검색형: 한 품목의 since 이후 검색 결과 전부(쪽을 끝까지 넘긴다) */
  search?(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]>;
  /**
   * 문서 하나의 시행일을 따로 묻는다(사이트 간격 지킴). 새 문서·새 개정과 기존 줄 채우기(--backfill-effective)에만 쓴다. 없으면 null.
   * 본문·등록부에서 읽는 사이트(오스트리아·스웨덴)는 EffectiveInfo(여러 개 표시·원문 문장)를 돌려준다.
   */
  fetchEffective?(
    client: PoliteClient,
    doc: { docKey: string; url: string; publishedOn?: string | null; versionLabel?: string | null },
  ): Promise<string | null | EffectiveInfo>;
  /**
   * 목록형(중국 2곳): 문서 본문 페이지 HTML 을 한 번 받아 본문 영역 글자와 시행일(본문 문장)을 돌려준다(첨부 파일은 받지 않는다).
   * 본문 영역을 찾지 못하면 found=false(그 문서만 "본문 못 찾음"). 요청 실패는 throw(기억 표에 넣지 않고 다음 실행에서 다시).
   */
  fetchBody?(client: PoliteClient, doc: { url: string; title: string; publishedOn: string | null }): Promise<{ found: boolean; text: string; effective: EffectiveInfo }>;
  /** 법령 묶음 감시(캐나다): 정해 둔 법령마다 XML 1번. 기준(regulation_overseas_laws)과 비교는 overseas-check.ts 가 한다 */
  watchLaws?(client: PoliteClient): Promise<WatchedLaw[]>;
  /** EU 수입 조치(44단계): 자료 마지막 갱신 시각(밀리초 글자). HS·원산지와 상관없이 같다(2026-12-05 3번 확인) */
  measuresLastUpdate?(client: PoliteClient): Promise<string>;
  /** EU 수입 조치(44단계): HS6 × 원산지 하나의 일반 관세가 아닌 조치(도착 DE, EU 공통) */
  fetchMeasures?(client: PoliteClient, hs6: string, origin: string): Promise<EuMeasure[]>;
  /** EU 수입 조치(44단계): EU 출판국 CELLAR 에 있는 CELEX 번호만 돌려준다(요청 1번) */
  checkCelex?(client: PoliteClient, celexList: string[]): Promise<CelexCheck>;
  /** 미국 무역위원회 조사(46단계): 파일의 Last-Modified(ISO 글자, HEAD 1번). 머리가 없으면 빈 글자 */
  casesLastModified?(client: PoliteClient): Promise<string>;
  /** 미국 무역위원회 조사(46단계): 파일 1번 받아 수입 피해 조사만 */
  fetchCases?(client: PoliteClient): Promise<ItcFile>;
  /**
   * 베트남 전자관보(65단계): 문서 상세 화면 1번 + 첨부 DOCX 1번(10MB 이하)을 받아 본문·부속표 글자 줄을 돌려준다(표는 행마다 칸을 " | " 로).
   * 저장하지 않고 HS·품목 찾기에만 쓴다. DOCX 가 없거나 너무 크면 null
   */
  fetchAnnexLines?(client: PoliteClient, doc: { url: string }): Promise<string[] | null>;
  /** EU CLP(68단계): 2020-01-01 이후 Regulation (EC) No 1272/2008 을 고치는 법령(CELLAR 관계 amends, SPARQL 1번) */
  clpAmendments?(client: PoliteClient): Promise<OverseasDoc[]>;
  /** EU CLP(68단계): 법령 하나의 영어 본문 HTML(CELLAR 자원 주소, 1번) → 글자 줄(표는 행마다 칸을 " | "). 본문은 저장하지 않는다. HTML 이 아니면 null */
  fetchActLines?(client: PoliteClient, celex: string): Promise<string[] | null>;
  /**
   * 베트남 전자관보(2026-12-10, 9단계): 게재 문서 목록 N쪽 1번(10건). 문서마다 시행일 칸(Hiệu lực)과 쪽의 가장 늦은 발행일.
   * 올해 이력 쪽 넘김과 기존 줄 시행일 채우기(--backfill-effective)가 같이 쓴다
   */
  listPage?(client: PoliteClient, n: number): Promise<{ docs: OverseasDoc[]; newestIssuedOn: string | null; effective: Map<string, { raw: string | null; date: string | null }> }>;
  /** 문서의 최초 게시일(YYYY-MM-DD, 영국 정부 안내). 검색 결과에는 마지막 수정일만 있다. 모르면 null */
  fetchFirstPublished?(client: PoliteClient, doc: { docKey: string }): Promise<string | null>;
  /** 기존 줄 채우기에서 문서의 최신 정보(스웨덴: 부제·반영 시각·처음 제정일)를 다시 묻는다(요청 1번) */
  fetchVersion?(client: PoliteClient, doc: { docKey: string }): Promise<Pick<OverseasDoc, "versionLabel" | "seenAt" | "enactedOn" | "publishedOn">>;
}

/** 지금 시각의 그 시간대 시(0~23). timeZone 은 IANA 이름(예: Europe/Vienna) */
export function localHour(timeZone: string, now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
}

/**
 * 대량 요청(올해 이력 불러오기)을 지금 해도 되는지. 안 되면 이유 글자, 되면 null.
 * - 오스트리아: OGD 안내대로 현지(Europe/Vienna) 밤 20:00~05:00 에만.
 * - 호주: 현지 08:00~20:00(UTC+10, 담당자가 정한 기준)을 피한다.
 */
export function bulkWindowBlock(source: OverseasSource, now = new Date()): string | null {
  if (source === "at-ris") {
    const h = localHour("Europe/Vienna", now);
    return h >= 20 || h < 5 ? null : `오스트리아 현지 ${h}시(낮)라 건너뜀: 대량 요청은 현지 20:00~05:00(서울 04:00~13:00, 겨울 기준)에만`;
  }
  if (source === "au-frl") {
    const h = (now.getUTCHours() + 10) % 24;
    return h >= 8 && h < 20 ? `호주 현지(UTC+10) ${h}시라 건너뜀: 현지 08:00~20:00(서울 07:00~19:00)을 피한다` : null;
  }
  return null;
}

/**
 * 샘플 구현(사이트에 요청하지 않음). 화면·실행 시험용으로 "(샘플)" 문서를 돌려준다.
 * 목록형은 품목 이름이 든 제목 하나, 검색형은 첫 검색어가 든 제목 하나. 주소는 사이트 첫 화면.
 */
export function createSampleSiteAdapter(source: OverseasSource): OverseasSiteAdapter {
  const site = SITE_BY_SOURCE[source];
  const doc = (n: string, title: string): OverseasDoc => ({
    docKey: `sample-${source}-${n}`,
    title,
    docType: "(샘플)",
    issuer: "",
    publishedOn: "2026-11-30", // since 와 상관없이 늘 돌려준다(샘플)
    url: site.home,
  });
  if (site.kind === "list") {
    const sampleTitle: Record<string, string> = {
      "cn-gov": "(샘플) 关于甘油的通知",
      "cn-mem": "(샘플) 关于尿素的通知",
      "au-frl": "(샘플) Glycerol Notice 2026",
    };
    return { source, mode: "sample", listRecent: async () => [doc("1", sampleTitle[source] ?? "(샘플)")] };
  }
  return {
    source,
    mode: "sample",
    search: async (_client, q) => (q.terms[0] ? [doc(q.terms[0], `(샘플) ${q.terms[0]}`)] : []),
  };
}

/** HTML 에서 여는 div 태그(정규식)부터 짝이 맞는 </div> 까지(본문 영역 자르기, 패키지 없이). 없으면 null */
export function divBlock(html: string, openRe: RegExp): string | null {
  const m = openRe.exec(html);
  if (!m) return null;
  const re = /<div\b|<\/div>/gi;
  re.lastIndex = m.index;
  let depth = 0;
  for (let t = re.exec(html); t; t = re.exec(html)) {
    depth += t[0][1] === "/" ? -1 : 1;
    if (depth === 0) return html.slice(m.index, t.index + t[0].length);
  }
  return html.slice(m.index);
}

/** "YYYY-MM-DD…" 로 시작하면 앞 10자(날짜), 아니면 null. 시행일·공포일 읽기에 같이 쓴다. */
export function ymd(v: string | null | undefined): string | null {
  return v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
}
