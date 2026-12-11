// 이 파일은 뉴스 검색어 목록 역할을 한다.
// 어떤 품목을, 어떤 단어로 찾고, 어떤 단어가 들어간 기사를 뺄지 한곳에 모아 둔다.
// 검색어를 바꾸고 싶으면 이 파일의 글자만 고치면 된다.

/**
 * 품목 하나.
 * - ko: 화면에 보이는 이름 (버튼, 태그)
 * - en: 대표 영어 이름
 * - enabled: 사용 여부. false 면 국내·해외 모두 수집하지 않고 화면 버튼에서도 뺀다.
 * - enTerms: 해외 뉴스(NewsData) 검색어. 약자가 아닌 전체 영어 이름. 합쳐서 100자를 넘으면 안 된다.
 *            찾은 기사 중 제목에 이 말이 있거나, 요약에 있고 제목에 업계 말이 있는 것만 남긴다.
 * - koQueries: 국내 품목 뉴스(네이버) 검색어. 약자(MAP, CMC 등)는 다른 뜻 기사가 섞이므로 한국어 화학명으로 찾는다.
 * - koTitleWords: 국내 품목 뉴스는 제목(또는 요약)에 이 중 하나가 있어야 남긴다
 * - koExclude: (있으면) 국내 품목 뉴스에서 이 말이 있으면 뺀다
 */
export type Product = {
  ko: string;
  en: string;
  enabled: boolean;
  enTerms: string[];
  koQueries: string[];
  koTitleWords: string[];
  koExclude?: string[];
  /** 직원이 "품목·키워드" 화면에서 직접 더한 품목 (코드 기본 품목이 아님. 화면에서 지울 수 있다) */
  custom?: boolean;
};

/**
 * 품목별 HS 코드 (6단위, 2026-12-07 서울케미칼 미팅: "해외 무역 이슈를 회사 품목·HS 코드로 걸러 보고 싶다").
 * 무역 이슈 탭의 "품목" 거르기에 이름과 함께 보이고, 검색칸에 HS 코드(예: 2815)를 넣으면 그 품목 기사로 거른다.
 * 공개된 HS 품목분류로 적은 참고값이다. 회사가 실제 신고에 쓰는 코드와 다를 수 있어 관세청 품목분류로 확인한다.
 * 직원이 직접 더한 품목은 HS 코드가 없어 이름으로만 거른다.
 */
export const PRODUCT_HS: Record<string, string[]> = {
  염화칼슘: ["2827.20"],
  "제설용 소금": ["2501.00"],
  요소: ["3102.10"],
  염화마그네슘: ["2827.31"],
  초산칼륨: ["2915.29"],
  인산: ["2809.20"],
  소다회: ["2836.20"],
  가성소다: ["2815.11", "2815.12"],
  중조: ["2836.30"],
  개미산나트륨: ["2915.12"],
  글리세린: ["2905.45", "1520.00"],
  MAP: ["3105.40"],
  DAP: ["3105.30"],
  MKP: ["2835.24"],
  염화암모늄: ["2827.10"],
  황산암모늄: ["3102.21"],
  중아황산소다: ["2832.10"],
  과탄산소다: ["2836.99"],
  STPP: ["2835.31"],
  글루콘산소다: ["2918.16"],
  과망간산나트륨: ["2841.69"],
  티오황산나트륨: ["2832.30"],
  질산칼륨: ["2834.21"],
  질산칼슘: ["2834.29", "3102.60"],
  CMC: ["3912.31"],
  포도당: ["1702.30"],
  HPMC: ["3912.39"],
};

// ───────── 출처 켜기·끄기 (이용 약관 때문에 2026-12-02 바꿈) ─────────

/**
 * 네이버 검색 API를 쓸지. false 면 국내 뉴스를 NewsData 한국어 기사로 모은다.
 * 2026-09-07 개정된 네이버 검색 API 약관이 검색 결과의 별도 DB 축적·가공을 제한해(이력 조회 목적 최대 21일만 허용)
 * 매일 수집해 DB에 쌓고 우리 규칙으로 거르는 지금 구조와 맞지 않을 수 있어 꺼 두었다.
 * 네이버 클라우드(API 허브)에서 사내 업무용 저장·표시가 허락되면 true 로 바꾸면 된다. 네이버 코드는 그대로 있다.
 */
export const NAVER_ENABLED = false;

/**
 * KOTRA(해외시장뉴스·단신속보)를 쓸지. false 면 수집하지 않고 KOTRA 소식 탭·칸을 숨긴다.
 * 해외시장뉴스 Open API 이용허락범위는 공공누리 제4유형(출처표시·상업적 이용금지·변경금지)이라 2026-12-02 오전에 꺼 두었다가,
 * 같은 날 KOTRA 에 사내 업무용 이용을 문의해 허락을 받아 다시 켰다. (조건: 출처 "KOTRA 해외시장뉴스" 표시, 제목·링크만 표시, 본문 변경·재배포 없음)
 */
export const KOTRA_ENABLED = true;

/**
 * AI 가 "업무 관련이 적다"고 본 기사를 어떻게 보일지. (2026-12-04 AI 판단 시작)
 *   - "mark": 목록 맨 뒤에 두고 회색 "관련 적음(AI)" 표시를 붙인다. 판단이 맞는지 직원이 2주쯤 확인하는 기간.
 *   - "hide": 화면에서 뺀다.
 * 같은 사건을 다룬 기사(AI 같은 기사 찾기)는 이 값과 상관없이 하나만 보인다.
 */
// 2026-12-07 사용자 결정 "hide": 화면 기사 점검에서 AI 가 "관련 적음"으로 본 11건이 모두 실제로 업무와 멀었다(러닝화·의약품·주식 기사 등)
export const AI_FILTER_MODE: "mark" | "hide" = "hide";

/** NewsData 한국어 기사(국내 뉴스)에 붙이는 주제 이름. 국내 뉴스 칸(품목 뉴스 국내·국내 무역 이슈)에만 보인다. */
export const KO_TOPIC = "국내 기사";

// ───────── 정부 보도자료 (산업통상부·재정경제부·관세청 RSS, 공공누리 제1유형) ─────────

/** 해외 정부 발표(미국 관보·USTR·EU 집행위원회)에 붙이는 주제 이름. "해외 무역 이슈"의 분류 버튼으로 보인다 */
export const FOREIGN_GOV_TOPIC = "해외 정부 발표";

/** 정부 보도자료가 보이는 "국내 무역 이슈" 분류 이름 (분류 버튼에도 이 이름으로 보인다) */
export const GOV_CATEGORY = "정부 발표";

/**
 * 정부 보도자료 중 이 말이 제목에 있는 것만 남긴다. (부처 보도자료는 하루 수십 건이고 대부분 무역과 상관없다)
 * 회사 품목 이름(요소수·염화칼슘 등)이 제목에 있어도 남긴다.
 * "수출"·"수입"만으로는 넓어서("수출 1조 달러 축하" 등) 넣지 않고, 수출입 현황·동향처럼 구체적인 말을 쓴다.
 */
export const GOV_TRADE_WORDS = [
  "관세", // 할당관세, 관세 부과, 301조 관세 대응 등
  "수출입",
  "수출 통제",
  "수출통제",
  "수입 규제",
  "반덤핑",
  "덤핑",
  "세이프가드",
  "무역구제",
  "무역위원회",
  "통상",
  "FTA",
  "CEPA",
  // "공급망"은 뺐다: "첨단산업 공급망 외투기업" 같은 일반 산업 발표가 걸려서. 원료 공급망 발표는 "원료"·품목 이름으로 걸린다 (2026-12-03)
  "원자재",
  "원료",
  "화학물질",
  "비료",
  "희토류",
  "핵심광물",
  // "물류"는 뺐다: "한-몽골 유통물류 정책협력(K-소비재)"처럼 화학 수입과 먼 발표가 걸려서 (2026-12-03)
  "해운",
];

/**
 * 무역 말을 찾기 전에 제목에서 지우는 말. "관세청"·"관세행정"에도 "관세"가 들어 있어
 * 관세청의 모든 보도자료(행사·홍보)가 걸리기 때문이다. (2026-12-02 실제 RSS로 확인)
 */
export const GOV_IGNORE_WORDS = ["관세청", "관세행정", "관세평가", "관세품목분류", "관세포럼"];

/** 위 말이 있어도 이 말이 제목에 있으면 뺀다 (시상식·채용·마약 단속처럼 회사 업무와 먼 보도자료) */
// "역량강화": 관세청이 다른 나라 세관 직원을 교육한 홍보 자료 (2026-12-04 "중앙관세분석소, …WCO 회원국 역량강화 이끈다")
// "AEO"·"상호인정": 수출입 안전관리 우수업체 인증을 나라끼리 인정하는 협정 (2026-12-07 "한-몽골 AEO MRA 발효")
export const GOV_EXCLUDE_WORDS = ["AEO", "상호인정", "시상식", "공모전", "채용", "마약", "동정", "아카데미", "직구", "인사 발령", "봉사", "포상", "유공자", "역량강화", "역량 강화"];

/** 회사 품목 전체 (28종). 순서대로 화면 버튼에 보인다. 끄려면 enabled 를 false 로 바꾼다. */
export const PRODUCTS: Product[] = [
  {
    ko: "염화칼슘",
    en: "calcium chloride",
    enabled: true,
    enTerms: ["calcium chloride"],
    koQueries: ["염화칼슘"],
    koTitleWords: ["염화칼슘"],
  },
  {
    ko: "제설용 소금",
    en: "road salt",
    enabled: true,
    enTerms: ["road salt", "deicing salt"],
    koQueries: ["제설용 소금", "제설제"],
    koTitleWords: ["제설용 소금", "제설 소금", "제설제", "제설염"],
  },
  {
    ko: "요소",
    en: "urea",
    enabled: true,
    enTerms: ["urea"],
    // "요소"만 찾으면 "위험 요소" 같은 기사가 섞여 화학 원료로서의 요소만 고른다.
    koQueries: ["요소수", "요소 비료", "요소 수입"],
    // "요소"만으로는 "리스크 요소" 같은 다른 뜻이 섞이므로, 원료로서의 요소가 분명한 말만 쓴다.
    // 중요도(긴급·주의)와 주요 소식, KOTRA 품목 검색도 이 말들로 본다.
    koTitleWords: [
      "요소수", "요소 비료", "요소비료", "요소 가격", "요소값", "요소 수입", "요소수입", "요소 수출", "요소수출",
      "요소 수급", "요소 공급", "요소 생산", "요소 공장", "요소 재고", "요소 비축", "요소 대란", "요소 시장",
      "차량용 요소", "산업용 요소",
    ],
  },
  {
    ko: "염화마그네슘",
    en: "magnesium chloride",
    enabled: true,
    enTerms: ["magnesium chloride"],
    koQueries: ["염화마그네슘"],
    koTitleWords: ["염화마그네슘"],
    koExclude: ["두부", "둠비", "제약", "광고"],
  },
  {
    ko: "초산칼륨",
    en: "potassium acetate",
    enabled: true,
    enTerms: ["potassium acetate"],
    koQueries: ["초산칼륨"],
    koTitleWords: ["초산칼륨", "아세트산칼륨"],
  },
  {
    ko: "인산",
    en: "phosphoric acid",
    enabled: true,
    enTerms: ["phosphoric acid"],
    koQueries: ["인산 가격", "인산 수입", "인산 비료"],
    koTitleWords: ["인산"],
    // 배터리 소재 "인산철", 다른 품목(인산일암모늄·인산이암모늄 등)은 뺀다.
    // 연료전지(인산형), 농가 토양 분석 기사도 뺀다.
    koExclude: ["인산철", "LFP", "인산이암모늄", "인산일암모늄", "인산이수소칼륨", "퓨얼셀", "연료전지", "토양", "농가", "과수원"],
  },
  {
    ko: "소다회",
    en: "soda ash",
    enabled: true,
    enTerms: ["soda ash", "sodium carbonate"],
    koQueries: ["소다회"],
    koTitleWords: ["소다회", "탄산나트륨"],
    // 탄산나트륨은 의약품 성분 기사에도 자주 나오므로 뺀다. "세탁소다" 같은 생활 기사도 뺀다.
    koExclude: ["제네릭", "의약", "특허", "생활꿀팁", "청소", "세탁"],
  },
  {
    ko: "가성소다",
    en: "caustic soda",
    enabled: true,
    enTerms: ["caustic soda", "sodium hydroxide"],
    koQueries: ["가성소다", "수산화나트륨"], // 2026-12-11: 30일 동안 국내 기사 0건이라 화학 이름도 검색
    koTitleWords: ["가성소다", "수산화나트륨"],
  },
  {
    ko: "중조",
    en: "sodium bicarbonate",
    enabled: true,
    enTerms: ["sodium bicarbonate"],
    koQueries: ["중탄산나트륨", "탄산수소나트륨"],
    koTitleWords: ["중탄산나트륨", "탄산수소나트륨", "중조"],
    // 청소·요리 같은 생활 기사는 뺀다.
    koExclude: ["섞어", "청소", "세탁", "꿀팁", "살림", "요리", "레시피", "냄새"],
  },
  {
    ko: "개미산나트륨",
    en: "sodium formate",
    enabled: true,
    enTerms: ["sodium formate"],
    koQueries: ["개미산나트륨", "포름산나트륨"],
    koTitleWords: ["개미산나트륨", "포름산나트륨"],
  },
  {
    ko: "글리세린",
    en: "glycerin",
    enabled: true,
    enTerms: ["glycerin", "glycerol"],
    koQueries: ["글리세린"],
    koTitleWords: ["글리세린"],
    // 화장품·피부 관리 기사는 뺀다.
    koExclude: ["화장품", "피부", "보습", "약국", "뷰티"],
  },
  {
    ko: "MAP",
    en: "monoammonium phosphate",
    enabled: true,
    enTerms: ["monoammonium phosphate", "MAP fertilizer"], // 해외 비료 기사는 MAP 라는 약자를 많이 쓴다 (fertilizer 를 붙여 다른 뜻과 구분)
    koQueries: ["인산일암모늄"],
    koTitleWords: ["인산일암모늄"],
  },
  {
    ko: "DAP",
    en: "diammonium phosphate",
    enabled: true,
    enTerms: ["diammonium phosphate", "DAP fertilizer"], // 해외 비료 기사는 DAP 라는 약자를 많이 쓴다
    koQueries: ["인산이암모늄", "DAP 비료"],
    koTitleWords: ["인산이암모늄", "DAP"],
  },
  {
    ko: "MKP",
    en: "monopotassium phosphate",
    enabled: true,
    enTerms: ["monopotassium phosphate"],
    koQueries: ["인산이수소칼륨", "제1인산칼륨"],
    koTitleWords: ["인산이수소칼륨", "제1인산칼륨"],
  },
  {
    ko: "염화암모늄",
    en: "ammonium chloride",
    enabled: true,
    enTerms: ["ammonium chloride"],
    koQueries: ["염화암모늄"],
    koTitleWords: ["염화암모늄"],
    // 기침약 성분으로도 나오므로 의약품 기사는 뺀다.
    koExclude: ["제네릭", "의약", "특허", "기침", "코대원"],
  },
  {
    ko: "황산암모늄",
    en: "ammonium sulfate",
    enabled: true,
    enTerms: ["ammonium sulfate", "ammonium sulphate"],
    koQueries: ["황산암모늄"],
    koTitleWords: ["황산암모늄"],
  },
  {
    ko: "중아황산소다",
    en: "sodium bisulfite",
    enabled: true,
    enTerms: ["sodium bisulfite"],
    koQueries: ["중아황산나트륨", "아황산수소나트륨"],
    koTitleWords: ["중아황산나트륨", "아황산수소나트륨", "중아황산소다"],
  },
  {
    ko: "과탄산소다",
    en: "sodium percarbonate",
    enabled: true,
    enTerms: ["sodium percarbonate"],
    koQueries: ["과탄산소다", "과탄산나트륨"],
    koTitleWords: ["과탄산소다", "과탄산나트륨"],
    // 집에서 쓰는 표백·세탁 생활 기사가 많아 뺀다.
    koExclude: ["섞어", "청소", "세탁", "꿀팁", "살림", "얼룩", "빨래", "냄새", "양말", "때 "],
  },
  {
    ko: "STPP",
    en: "sodium tripolyphosphate",
    enabled: true,
    enTerms: ["sodium tripolyphosphate"],
    koQueries: ["트리폴리인산나트륨"],
    koTitleWords: ["트리폴리인산나트륨"],
  },
  {
    ko: "글루콘산소다",
    en: "sodium gluconate",
    enabled: true,
    enTerms: ["sodium gluconate"],
    koQueries: ["글루콘산나트륨", "글루콘산소다"],
    koTitleWords: ["글루콘산나트륨", "글루콘산소다"],
  },
  {
    ko: "과망간산나트륨",
    en: "sodium permanganate",
    enabled: true,
    enTerms: ["sodium permanganate"],
    koQueries: ["과망간산나트륨"],
    koTitleWords: ["과망간산나트륨"],
  },
  {
    ko: "티오황산나트륨",
    en: "sodium thiosulfate",
    enabled: true,
    enTerms: ["sodium thiosulfate"],
    koQueries: ["티오황산나트륨"],
    koTitleWords: ["티오황산나트륨"],
  },
  {
    ko: "질산칼륨",
    en: "potassium nitrate",
    enabled: true,
    enTerms: ["potassium nitrate"],
    koQueries: ["질산칼륨"],
    koTitleWords: ["질산칼륨"],
  },
  {
    ko: "질산칼슘",
    en: "calcium nitrate",
    enabled: true,
    enTerms: ["calcium nitrate"],
    koQueries: ["질산칼슘"],
    koTitleWords: ["질산칼슘"],
  },
  {
    ko: "고체연료",
    en: "solid fuel",
    enabled: false,
    enTerms: ["solid fuel"],
    koQueries: ["고체연료"],
    koTitleWords: ["고체연료"],
  },
  {
    ko: "CMC",
    en: "carboxymethyl cellulose",
    enabled: true,
    enTerms: ["carboxymethyl cellulose"],
    koQueries: ["카복시메틸셀룰로오스", "카르복시메틸셀룰로스"],
    koTitleWords: ["카복시메틸셀룰로오스", "카르복시메틸셀룰로스", "카복시메틸셀룰로스"],
  },
  {
    ko: "포도당",
    en: "dextrose",
    enabled: false,
    enTerms: ["dextrose"],
    koQueries: ["포도당"],
    koTitleWords: ["포도당"],
  },
  {
    ko: "HPMC",
    en: "hydroxypropyl methylcellulose",
    enabled: true,
    enTerms: ["hydroxypropyl methylcellulose"],
    koQueries: ["하이드록시프로필메틸셀룰로오스"],
    koTitleWords: ["하이드록시프로필메틸셀룰로오스", "하이드록시프로필메틸셀룰로스"],
  },
];

/** 사용 중(enabled: true)인 품목만. 수집과 화면 버튼은 이 목록을 쓴다. */
export const ACTIVE_PRODUCTS: Product[] = PRODUCTS.filter((p) => p.enabled);

/**
 * 예전에 다른 이름으로 저장된 해외 기사 품목을 지금 화면 이름으로 바꿀 때 쓴다.
 * (예: 영어 "urea" → "요소", 예전 이름 "중탄산나트륨" → "중조", "인산이암모늄" → "DAP")
 */
const OLD_NAMES: Record<string, string> = { 중탄산나트륨: "중조", 인산이암모늄: "DAP" };
export function productKoName(name: string): string {
  return PRODUCTS.find((p) => p.en === name || p.ko === name)?.ko ?? OLD_NAMES[name] ?? name;
}


// ───────── 해외 뉴스 (NewsData.io, 영어) ─────────

/** 제목에 이 말이 있으면 뺀다. 시장 보고서 광고성 기사를 거르기 위한 것이다. 대소문자는 가리지 않는다. */
export const OVERSEAS_EXCLUDE_WORDS = [
  // 2026-12-11 전체 점검: 회사와 먼 해외 기사 (소송·보건 사업·플랜테이션 생산비·플랜트 시공사 기사)
  // 예: "Missouri sues fertilizer industry…", "Rohit Thakur Seeks Rs. 50 Crore for Healthcare Projects…",
  //     "Plantation costs set to rise in 2027…", "Petrochemical EPC contractors: Samsung E&A…"
  "lawsuit", "sues", "healthcare", "plantation", "epc contractor",
  "market size",
  "market report",
  "cagr",
  "forecast",
  "imarc",
  "openpr",
  "indexbox",
  "qyresearch",
  // 2026-12-03 확인: "UP Election 2027 Ground Report"(DAP 기사로 잘못 걸림), 팟캐스트 글, 이사 후보 추천 같은 회사 인사
  "election",
  "voters",
  "podcast",
  "nomination",
  "spill", // 화학물질 유출 사고 기사 (2026-12-03: "No injuries in chemical spill crash"가 염화칼슘 기사로)
  "key message update", // 식량 위기 보고서 (FEWS NET)
  "uranium", // 2026-12-07 "Uranium Royalty: Now Almost 100% Soda Ash" (우라늄 투자회사 주식 글이 소다회 기사로)
];

/**
 * 해외 정부 발표 중 발표 기관별로 빼는 제목 (정규식, 대소문자 무시). 수집할 때와 화면에 보일 때 모두 적용한다.
 *   - 미국 무역대표부(USTR): 브라질 301조, 업계 환영 글(applaud·praise), 회의 결과(readout), 농업 협의는
 *     회사 수입 업무와 멀다 (2026-12-03 점검: USTR 7건 중 5건이 이런 글)
 */
export const FOREIGN_GOV_DROP: Record<string, RegExp> = {
  "미국 무역대표부(USTR)": /\b(brazil|applaud|praise|readout|agricultur)/i,
};

/** 언론사 이름이 이것이면 뺀다. 대소문자는 가리지 않는다. */
export const OVERSEAS_EXCLUDE_SOURCES = ["openpr"];

// ───────── 뉴스가 아닌 것 (해외) ─────────
// 학술지 논문, 주식 매매 자동 기사, 쇼핑 할인 글은 기사처럼 들어와도 뉴스가 아니므로 뺀다.

/** 이 출처는 뉴스가 아니다. (학술지, 주식 자동 기사 사이트) 대소문자·빈칸은 가리지 않는다. */
export const NON_NEWS_SOURCES = [
  "multidisciplinary digital publishing institute", "mdpi", "marketbeat", "etf daily news", "american banking news",
  "defense world", "ticker report", "the lincolnian online", "modern readers", "the markets daily", "zolmax",
  "daily political", "wkrb13", "the cerbat gem", "transcript daily", "the enterprise leader", "stock observer",
  // 기업이 돈을 내고 올리는 보도자료(광고성 글) 사이트
  "ein presswire", "press-release", "press release", "prnewswire", "globenewswire", "businesswire",
  // 보도자료 모음 사이트 (2026-12-04 "InvestorNewsBreaks – Frontieras … Coal-to-Products"가 황산암모늄 기사로)
  "financialcontent", "investornewsbreaks",
  // 돈을 내고 올린 보도자료를 다시 싣는 사이트 (2026-12-11 "마켓원 미디어 그룹, 바차트 게재 기사: … 아틀라스 솔트"가 공급 차질 기사로)
  "finanznachrichten",
  // 대학 연구 홍보 글 (2026-12-04 Technische Universität Wien "A Step Forward for Solar-Driven Ammonia Production"). 시장·무역 소식이 아니다
  "universität", "university",
  // 쇼핑·생활 정보 사이트 (중국 원문 뉴스에 "세차는 얼마나 자주?" 같은 글이 섞여서)
  "smzdm", "什么值得买",
  // 구호 단체 보고서 모음 (2026-12-03: 부룬디 강우·비료 부족 "Key Message Update"가 비료 시장 기사로)
  "reliefweb",
  // 바이두 백가호(百家号): 개인·기업 계정이 올리는 블로그형 글이라 언론사 기사가 아니다. NewsData 는 언론사 이름을 "百度新闻"으로 준다
  // (2026-12-07 사용자 결정: 출처를 믿기 어려워 중국 원문 뉴스에서 뺀다)
  "百度新闻", "百家号", "baijiahao",
];

/** 제목이 이 모양이면 뉴스가 아니다. (정규식, 대소문자 무시) */
export const NON_NEWS_TITLE_PATTERNS = [
  "\\bvol\\.\\s*\\d+", // 학술지: "Sustainability, Vol. 18, Pages 12172"
  "\\bpages?\\s+\\d+", // 학술지 쪽수
  "\\((nyse|nasdaq|otcmkts|nysearca|amex|tsx|lon)\\s*:", // 주식 종목 표시 "(NYSE:OXY)"
  "\\$[a-z]{1,5}\\b", // 주식 종목 기호 "$OXY"
  "\\b(shares|stake|holdings|position)\\b.*\\b(sold|bought|acquired|raised|trimmed|lowered|boosted|increased|decreased)\\b",
  "\\b(buys|sells|acquires|purchases)\\s+[\\d,]+\\s+shares\\b", // "LLC Buys 202,463 Shares of ..."
  "\\bstocks? to (watch|follow|research|buy)\\b",
  "\\b(rated|rating|price target)\\b.*\\b(analyst|brokerage|research)",
  "\\b(black friday|cyber monday|cyber week|prime day)\\b",
  "\\bdeals?\\b.*\\b(shop|sale|off)\\b",
  "\\bgifts?\\b.*\\b(cheap|under \\$)",
  // 의견 글 (국내의 칼럼·사설처럼 뺀다): "Opinion: ...", "Op-Ed: ...", "Editorial: ...", "Commentary | ..."
  "^\\s*(opinion|op-ed|oped|editorial|commentary|column|letters?)\\s*[:|\\-–—]",
  // 논문·임상시험 (예: "Cilastatin versus sodium thiosulfate …: a randomized non-inferiority trial protocol", 2026-12-03)
  "\\b(randomi[sz]ed|trial protocol|clinical trial|systematic review|meta-analysis|cohort study)\\b",
  // 수상 홍보 글 (예: "Tata Chemicals Shines at SATEA 2026, Wins Three Awards for Excellence", 2026-12-03)
  "\\bwins?\\b.*\\bawards?\\b",
];

/**
 * 품목 이름이 제목에는 없고 요약에만 있을 때, 제목에 이 말 중 하나가 있어야 남긴다.
 * (가격·수출입·생산 같은 업계 기사만 남기고, 품목이 지나가듯 언급된 기사는 뺀다)
 */
export const OVERSEAS_CONTEXT_WORDS = [
  // 2026-12-07: export·import·trade·chemical·industry·fertilizer·tariff 같은 넓은 말은 뺐다.
  // "Thai academic seeks end to mining chemical exports"(요약에 황산암모늄)처럼 수출 통제 기사가 품목 기사로 들어가서.
  // 그런 기사는 해외 무역 이슈(수출 통제·반덤핑) 탭에서 본다
  "price", "prices", "market", "supply", "shortage", "demand", "production", "producer", "output",
  "plant", "capacity", "tonne", "tonnes", "tons", "tender", "shipment", "inventory", "sales", "closure", "shutdown",
];

/** 제목이나 요약에 이 말이 있으면 생활·소비자 기사로 보고 뺀다. (청소, 요리, 미용 등) */
export const OVERSEAS_CONSUMER_WORDS = [
  "recipe", "cooking", "baking tips", "cleaning", "clean your", "toilet", "laundry", "stain", "skin", "skincare",
  "body wash", "beauty", "hair", "lotion", "soap", "diy", "hack", "home remedy", "teeth", "wedding", "buffet",
  "detergent", "food show", "snack", "candy", "corrosion", "rust",
  // 2026-12-07 "Brooks Glycerin Max 3" 러닝화 리뷰가 글리세린 기사로
  "shoe", "shoes", "sneaker", "brooks",
];

// ───────── 해외 무역 이슈 ─────────

/**
 * 해외 무역 이슈 주제 하나 (해외 뉴스 NewsData 에서 주제로 찾는다).
 * - label: 화면에 보이는 이름이자 DB 에 저장하는 주제 이름
 * - query: NewsData 검색어 (100자 이하)
 * - inTitle: true 면 제목에서만 찾는다 (qInTitle). 본문에 지나가듯 나온 기사가 덜 섞인다
 * - titleWords: 제목에 이 중 하나가 있어야 남긴다 (영어 낱말 앞부분이 맞으면 됨)
 * - titleAlso: (있으면) 제목에 이 중 하나도 함께 있어야 남긴다 (예: export + ban)
 * - titleExclude: (있으면) 제목에 이 말이 있으면 뺀다 (사건·사고 기사 등)
 * - needChemical: true 면 제목이나 요약에 화학·비료 관련 말(TRADE_CHEMICAL_WORDS 와 품목 영어 이름)이 있어야 남긴다
 * - pages: 한 번 수집할 때 받는 쪽 수 (한 쪽 10건, 쪽마다 NewsData 하루 사용량 1회)
 * - summary: (있으면) 품목·키워드 화면에 보이는 한 줄 설명. 없으면 화면이 needChemical 등으로 짐작해 만든다
 *
 * 2026-12-01 검색어를 화학·비료로 좁혔고, 품목 기사가 드문 가성소다·소다회·염화칼슘은 업계 말(클로르알칼리, 제설제)로 넓은 주제를 더했다.
 * 예전처럼 넓게 찾으면("export controls" 등) 첫 10건이
 * 반도체(엔비디아) 기사로 채워져 화학 기사가 하나도 남지 않았다.
 */
export type TradeTopic = {
  label: string;
  query: string;
  inTitle?: boolean;
  titleWords: string[];
  titleAlso?: string[];
  titleExclude?: string[];
  needChemical: boolean;
  pages?: number;
  summary?: string;
};

export const OVERSEAS_TRADE_TOPICS: TradeTopic[] = [
  {
    label: "수출 통제",
    query: "(export OR exports) AND (fertilizer OR urea OR chemical OR chemicals OR phosphate)",
    inTitle: true,
    titleWords: ["export"],
    titleAlso: ["ban", "curb", "restrict", "control", "quota", "halt", "suspend", "limit", "license", "inspection"],
    needChemical: true,
  },
  {
    label: "반덤핑·관세",
    query: "(anti-dumping OR antidumping OR duty OR duties OR tariff) AND (chemical OR PVC OR fertilizer)",
    inTitle: true,
    titleWords: ["anti-dumping", "antidumping", "countervailing", "safeguard", "duty", "duties", "tariff"],
    needChemical: true,
  },
  {
    // 거래 국가(KOTRA_COUNTRIES: 중국·인도·베트남·미국)의 무역 정책. 화학 말이 없어도 모든 수입에 영향을 주는 관세·수출 통제 소식 (2026-12-07 사용자 결정)
    // 미국은 "US"로 찾으면 영어 낱말 us 가 걸려 "Trump"로 찾는다. 반도체·자동차·철강처럼 회사와 먼 산업만 다룬 기사는 뺀다
    label: "거래국 무역",
    query: '(China OR India OR Vietnam OR Trump) AND (tariff OR "export control" OR "export ban" OR antidumping)',
    inTitle: true,
    titleWords: ["china", "chinese", "beijing", "india", "indian", "vietnam", "vietnamese", "u.s.", "united states", "america", "trump", "washington"],
    titleAlso: [
      "tariff", "duty", "duties", "export control", "export ban", "export curb", "export restriction", "anti-dumping", "antidumping",
      "countervailing", "import ban", "quota", "trade deal", "trade war", "trade talks", "trade agreement",
    ],
    // "car "·"cars": "car"만 쓰면 앞부분 일치라 cargo·carbon 도 걸려서 띄어쓰기를 붙였다
    titleExclude: [
      "chip", "semiconductor", "nvidia", "car ", "cars", "automaker", "auto ", "autos", "ev ", "evs", "electric vehicle", "steel", "alumin",
      "solar", "smartphone", "iphone", "apple", "tesla", "film", "movie", "pharma", "drug", "soybean", "pork", "beef",
      "stocks to", "stock market", "sensex", "nifty", "wall street", "bitcoin",
      // 2026-12-07 시험 검색: 반도체 회사, 인도-파키스탄 분쟁 발언("tariff threat ended conflict"), 위스키
      "tsmc", "conflict", "ceasefire", "military", "takes credit", "whisky", "whiskey", "liquor",
      // 2026-12-08: 관세 협상 중 사교 행사 기사("Eric Trump … golf gala")
      "golf", "gala",
      // 2026-12-11 저장된 거래국 기사 점검: 섬유·의류, 트럼프 타워·부동산, 아우디 공장, BBC, 학술 논문, 타이어·로봇
      "textile", "apparel", "garment", "scotch", "trump tower", "trump-branded", "skyscraper", "real estate", "audi", "bbc", "academic paper", "tire", "tyre", "robot",
    ],
    needChemical: false,
    pages: 2,
    summary: "중국·베트남·인도·미국의 관세·수출 통제·무역 협상 기사 (반도체·자동차·철강 등 다른 산업만 다룬 기사 제외) · 따로 버튼 없이 '반덤핑·관세'(수출 통제 기사는 '수출 통제')에 함께 보입니다",
  },
  {
    // 수입 회사에 가장 급한 소식: 불가항력 선언, 공장 가동 중단, 화재·폭발. 화학·비료 쪽만 남긴다
    label: "공급 차질",
    query: '"force majeure" OR outage OR shutdown OR "plant fire" OR explosion OR "production halt"',
    inTitle: true,
    titleWords: ["force majeure", "outage", "shutdown", "shut down", "fire", "explosion", "halt", "curtail", "closure"],
    titleExclude: ["government shutdown", "power outage", "internet", "cloud", "website", "app outage", "wildfire", "ceasefire"],
    needChemical: true,
  },
  {
    label: "해상 물류",
    query: '"freight rates" OR "container rates" OR "shipping rates" OR Drewry OR SCFI OR "Suez Canal"',
    inTitle: true,
    titleWords: ["freight", "container", "shipping", "suez", "panama canal", "scfi", "drewry", "port strike"],
    // 상식 퀴즈·관광 기사, 항공 화물(해상 물류가 아님)
    // forex·hedging: 의류 회사 운임·환율 헤지 기사 (2026-12-03)
    // "rig ", "rigs": 시추선 수리 기사 (2026-12-03). 앞부분 일치라 "rig"만 쓰면 "right"도 걸려서 띄어쓰기를 붙였다
    // courier·parcel·smes: 중소기업 택배 운송비 협약 기사 (2026-12-04 "SMEs to get cheaper shipping rates as NEPC, DHL seal deal")
    titleExclude: ["quiz", "which other", "trivia", "resort", "air freight", "air cargo", "airfreight", "forex", "hedging", "rig ", "rigs", "courier", "parcel", "smes",
      // 철도 운임·자동차 운반선은 해상 화물(원료 수입)과 다르다 (2026-12-11 "Railways slashes freight rates…J&K traders", "car carrier push")
      "railway", "railways", "rail freight", "car carrier"],
    needChemical: false,
  },
  {
    label: "비료·원료 시장",
    query: "fertilizer OR fertiliser OR urea OR potash OR ammonia",
    inTitle: true,
    titleWords: ["fertilizer", "fertiliser", "urea", "potash", "ammonia"],
    // 비료·원료 소식만: 생산·가격·수출입·공장·투자 같은 업계 말이 함께 있어야 한다
    titleAlso: [
      "price", "market", "export", "import", "supply", "shortage", "demand", "production", "output", "producer",
      "plant", "capacity", "tonne", "tons", "tender", "trade", "industry", "facility", "acquire", "invest", "financing",
      "subsidy", "manufactur", "factory", "sales",
    ],
    // leak·spill·water supply: 암모니아 누출 사고·하천 오염 기사는 시장 소식이 아니다 (2026-12-03)
    // 2026-12-07: 농가·판매점·보조금 유용 같은 농민 지역 소식, 하수처리장, 일자리, 과수원 광고, 기고 글은 비료 시장 소식이 아니다
    titleExclude: ["arrest", "police", "drug", "stocks to", "stock to", "leak", "spill", "water supply",
      "sugarcane", "wheat", "orchard", "citrus", "sewage", "wastewater", "jobs", "misuse", "diversion", "handouts",
      "app to", "best farmer", "commercial farmers", "bulletin", "opinion",
      // 2026-12-07 2차 점검: "Punjab … Crackdown on Black Marketing"(지역 단속), "Organic fertiliser from waste"(회사는 화학 비료)
      "crackdown", "black market", "hoarding", "organic fertili"],
    needChemical: false,
    // 48시간에 70건 넘게 나오는 주제라(2026-12-01 확인: 76건) 쪽을 늘려 놓치지 않게 한다
    pages: 5,
  },
  {
    // 기초 화학 원료 전반 (2026-12-07 서울케미칼 미팅: "회사가 새 품목을 계속 들여와서 회사 품목만 보면 부족 → 기초 화학 원료 전체 + 무역")
    label: "기초 화학 원료",
    query: '"sulfuric acid" OR "hydrochloric acid" OR methanol OR ethylene OR propylene OR petrochemical',
    inTitle: true,
    titleWords: [
      "sulfuric acid", "sulphuric acid", "hydrochloric acid", "nitric acid", "methanol", "ethylene", "propylene", "benzene",
      "petrochemical", "basic chemical", "chemical price", "chemicals market",
    ],
    titleAlso: [
      "price", "market", "export", "import", "supply", "shortage", "demand", "production", "output", "producer",
      "plant", "capacity", "tonne", "tons", "trade", "facility", "expansion", "closure", "shutdown", "sales", "tariff", "duty", "cut",
      // 시험 검색(2026-12-07)에서 빠졌던 "Khorasan Petrochemical halts urea, ammonia units", "IOC approves … petrochemical projects"
      "halt", "outage", "invest", "project",
    ],
    // 학술 논문·의료 기사: "Charge Transfer from Ammonia Neutralizes Propylene Oxide Cations", "Methanol Poisoning"
    titleExclude: ["stocks to", "stock to", "leak", "spill", "recipe", "pool", "poisoning", "cations", "astrochem", "water supply", "tap water", "disease"],
    needChemical: false,
    pages: 2,
    summary: "황산·염산·메탄올·에틸렌·석유화학 등 기초 화학 원료의 가격·수급·생산 기사 (회사 품목이 아니어도 됨)",
  },
  {
    // 가성소다·소다회는 영어 일반 뉴스에 품목 이름으로는 거의 안 나와서, 업계(클로르알칼리) 말로 넓혀 찾는다
    label: "알칼리·염소 시장",
    query: '"caustic soda" OR "soda ash" OR "chlor-alkali" OR chloralkali OR chlorine OR alkali',
    inTitle: true,
    titleWords: ["caustic soda", "soda ash", "chlor-alkali", "chloralkali", "chlorine", "alkali"],
    titleAlso: [
      "price", "market", "export", "import", "supply", "shortage", "demand", "production", "output", "producer",
      "plant", "capacity", "tonne", "tons", "trade", "industry", "facility", "acquire", "invest", "expansion",
      "manufactur", "factory", "sales", "tariff", "duty",
    ],
    // "water supply"·질병: 2026-12-07 "Nay Pyi Taw increases chlorine levels in water supply to prevent diarrhoeal diseases"(수돗물 소독)
    titleExclude: ["pool", "stocks to", "stock to", "drinking water", "recipe", "water supply", "tap water", "diarrh", "disease", "outbreak"],
    needChemical: false,
    pages: 2,
  },
  {
    // 염화칼슘·제설용 소금: 겨울철 제설제 수급·가격 소식
    label: "제설제 시장",
    query: '"road salt" OR "rock salt" OR deicing OR "de-icing" OR deicer OR "calcium chloride"',
    inTitle: true,
    titleWords: ["road salt", "rock salt", "deicing", "de-icing", "deicer", "calcium chloride", "salt"],
    titleAlso: [
      "shortage", "supply", "supplies", "price", "stock", "stockpile", "demand", "order", "contract", "tender",
      "budget", "import", "export", "cost", "plant", "production", "market", "inventory", "runs out", "running low",
    ],
    // 비행기·공항 제빙액은 회사 제설제(염화칼슘·소금)와 다른 제품이라 뺀다 (2026-12-07 직원 입장 점검: "Signature Aviation … Deicing Fluid")
    titleExclude: ["recipe", "diy", "quiz", "lamp", "bath", "pool", "skin", "aviation", "aircraft", "airport", "airline", "deicing fluid", "de-icing fluid"],
    needChemical: false,
    pages: 2,
  },
];

// ───────── 중국 원문 뉴스 (NewsData 중국어 기사) ─────────

/** 중국 원문 뉴스로 저장할 때 붙이는 주제 이름. 이 주제의 기사는 "중국 원문 뉴스" 탭에만 보인다. */
export const ZH_TOPIC = "중국 원문";

/**
 * 중국 원문 뉴스 검색어 (NewsData 중국어 제목 검색, 100자 이하). 묶음마다 2쪽까지 받는다.
 * 2026-12-01 시험: AI 검색은 1년 전 기사가 대부분이었고, 이 방법은 어제·오늘 기사가 나왔다.
 */
export const ZH_QUERIES = [
  "尿素 OR 化肥 OR 钾肥 OR 磷肥 OR 复合肥 OR 磷酸二铵 OR 磷酸一铵 OR 硫酸铵 OR 氯化铵",
  "烧碱 OR 液碱 OR 纯碱 OR 氯碱 OR 氯化钙 OR 磷酸 OR 氯化镁 OR 甘油 OR 融雪剂",
  // 품목 이름은 없어도 품목과 이어진 업계 소식 (예: 湖北宜化 磷石膏制硫酸 项目). ZH_INDUSTRY_TERMS 규칙으로 거른다
  "合成氨 OR 磷化工 OR 盐化工 OR 无机盐 OR 硫酸 OR 磷矿 OR 钾盐 OR 氯碱化工",
];

/**
 * 중국 원문 "본문 검색" 묶음: 제목엔 품목 이름이 없어도 본문에서 품목 시세를 다루는 시황 기사를 찾는다
 * (예: "商品日报（11月30日）…" 본문에 纯碱·尿素 가격). 제목이 시황·화학 기사여야 하고(ZH_MARKET_TITLE_WORDS),
 * 요약에 품목 중국어 이름이 있어야 남긴다. 주식 시세 기사는 뺀다(ZH_STOCK_WORDS).
 */
export const ZH_BODY_QUERY = "尿素 OR 烧碱 OR 液碱 OR 纯碱 OR 氯化钙 OR 化肥 OR 磷酸二铵 OR 硫酸铵";

/** 본문 검색 기사의 제목에 있어야 하는 말: 시황·가격·화학 업계 기사 */
export const ZH_MARKET_TITLE_WORDS = [
  "价格", "报价", "行情", "市场", "期货", "商品", "日报", "周报", "化工", "化肥", "农资", "出口", "进口", "产能",
  "产量", "装置", "开工", "检修", "停产", "供应", "需求", "库存", "上涨", "下跌", "涨价", "降价",
];

/** 본문 검색에서 빼는 주식 시세 기사 말 */
export const ZH_STOCK_WORDS = ["股价", "涨停", "跌停", "主力资金", "龙虎榜", "个股", "概念股", "板块"];

/**
 * 중국 무역 키워드 묶음 (제목 검색): 수출 통제·법정검사·반덤핑·쿼터.
 * 대부분 반도체·희토류 기사라, 제목에 품목 이름이나 화공·화학품·비료 말이 있는 것만 남긴다.
 */
export const ZH_TRADE_QUERY = "出口管制 OR 出口法检 OR 反倾销 OR 出口配额 OR 出口许可 OR 出口限制 OR 出口禁令";
export const ZH_TRADE_CHEMICAL_WORDS = ["化工", "化学品", "化肥", "农资", "危化品"];

/** 업계 소식 묶음: 제목에 이 말이 있고, ZH_INDUSTRY_CONTEXT 중 하나도 함께 있어야 남긴다 (품목 없이 "전체"에만 보임) */
export const ZH_INDUSTRY_TERMS = ["合成氨", "磷化工", "盐化工", "无机盐", "硫酸", "磷矿", "钾盐", "磷石膏"];

/** 업계 소식에 함께 있어야 하는 말: 가격·수출입·생산·설비·투자 */
export const ZH_INDUSTRY_CONTEXT = [
  "价格", "报价", "涨", "跌", "出口", "进口", "产能", "产量", "装置", "停产", "检修", "投产", "项目", "投建",
  "扩产", "供应", "需求", "市场", "库存", "关税", "反倾销", "配额",
];

/**
 * 회사 품목의 중국어 이름 (제목에 이 말이 정확히 있어야 그 품목 기사로 본다).
 * 위에서부터 먼저 맞는 품목으로 정한다 (예: "磷酸二铵"은 인산이 아니라 DAP).
 */
export const ZH_PRODUCT_TERMS: [string, string[]][] = [
  ["DAP", ["磷酸二铵"]],
  ["MAP", ["磷酸一铵"]],
  ["요소", ["尿素"]],
  ["가성소다", ["烧碱", "液碱", "片碱", "氢氧化钠", "氯碱"]],
  ["소다회", ["纯碱"]],
  ["염화칼슘", ["氯化钙"]],
  ["염화마그네슘", ["氯化镁"]],
  ["황산암모늄", ["硫酸铵"]],
  ["염화암모늄", ["氯化铵"]],
  ["글리세린", ["甘油"]],
  ["제설용 소금", ["融雪剂"]],
  ["인산", ["磷酸"]],
];

/** 품목은 아니지만 남기는 비료 일반 기사 (품목 없이 "전체"에만 보인다) */
export const ZH_GENERAL_TERMS = ["化肥", "钾肥", "磷肥", "复合肥"];

/** 품목 이름과 글자가 겹치지만 다른 것 (제목에서 먼저 지우고 본다). 예: 磷酸铁锂(리튬인산철) 배터리 */
export const ZH_LOOKALIKE_WORDS = ["磷酸铁锂", "磷酸铁", "磷酸锰铁锂"];

/** 제목에 있으면 빼는 말 (건강·생활 기사, 주식 시세 기사 등) */
/**
 * 기사 시각이 틀리게 오는 언론사. 화면에 날짜만 보인다 (2026-12-07 확인).
 * 上海有色网(SMM): NewsData 가 SMM 의 오후 시각을 오전으로(20:50 → 08:50), 중국 시각을 한국 시각으로 읽어 준다. 날짜는 맞다.
 */
export const DATE_ONLY_PRESS = ["上海有色网"];

export const ZH_EXCLUDE_WORDS = [
  "减肥", "減肥", "肥胖", "护肤", "洗面奶", "早餐",
  // 펀드(ETF) 홍보 기사: "化工ETF…标的指数红盘向上" 같은 글 (2026-12-02 확인)
  "ETF", "基金",
  // 상장 회사 공시성 기사: 회사 이름에 "化工"이 들어 있으면 화공 업계 기사로 걸릴 수 있다
  // (예: "德美化工：公司不存在逾期担保", "德美化工：第八届董事会…决议公告"). "商务部公告" 같은 정부 공고는 남기려고 "公告" 하나로는 빼지 않는다.
  "董事会", "监事会", "股东大会", "决议公告", "逾期担保", "立案调查", "回购", "减持", "增持", "问询函", "股价",
  // 배터리 소재 기사: "【锂电: …磷酸盐正极材料】"가 磷酸(인산)으로 걸렸다 (2026-12-03 확인). 定增 = 유상증자 공시
  "锂电", "正极材料", "定增",
  // 2026-12-08: 배터리 소재(리튬 광산·수출세, 인산피로인산철나트륨 배터리 원료)는 회사 품목과 다른 산업
  "锂", "铁钠", "钠电",
  // 의약품: "尿素[¹⁴C]胶囊"(위 검사용 요소 캡슐)이 요소 기사로 (2026-12-07). 胶囊/膠囊 = 캡슐, 一致性评价 = 복제약 평가
  "胶囊", "膠囊", "一致性评价", "一致性評價",
  // 주식 시황 기사: "化肥农药板块走强 红太阳等多股涨停", "券商晨会精华 | …" (2026-12-04 확인)
  "板块", "涨停", "跌停", "券商", "晨会",
];

/**
 * 해상 물류 기사 중 남길 것: 제목에 화학·비료 말이 있거나, 이 말처럼 세계 운임·주요 항로 전체 소식일 때만.
 * (2026-12-01 "케냐 몸바사 항만 수수료", "중국 컨테이너 하우스 공급업체" 같은 한 지역·광고 기사가 섞여서)
 */
export const SHIPPING_MARKET_WORDS = [
  "freight rate", "container rate", "shipping rate", "spot rate", "scfi", "drewry", "world container index",
  // "red sea"만으로는 홍해 리조트 광고 같은 기사도 걸려서, 해운과 함께 쓰인 말만 본다
  "red sea shipping", "red sea route", "suez", "panama canal", "port strike", "bulk shipping", "dry bulk", "tanker rate",
];

/** 수출 통제·반덤핑 기사에서 화학·비료 쪽 기사인지 가릴 때 쓰는 말 (품목 영어 이름도 함께 본다) */
export const TRADE_CHEMICAL_WORDS = [
  "fertilizer", "fertiliser", "urea", "phosphate", "phosphoric", "potash", "ammonia", "ammonium", "chemical",
  "chemicals", "petrochemical", "caustic", "soda ash", "chloride", "sulfur", "sulphur", "nitrate", "salt", "glycerin",
];

/** KOTRA 해외시장뉴스 중 해외 무역 이슈로 모을 정보 분류 */
export const KOTRA_TRADE_INFO_TYPES = ["통상·규제", "경제·무역"];

/**
 * KOTRA 해외시장뉴스를 품목 이름 말고도 제목으로 더 찾는 말. 나라를 가리지 않고 찾는다.
 * (품목 이름 검색은 품목·키워드 화면에서 켠 품목의 국내 제목 단어로 한다)
 */
export const KOTRA_EXTRA_TITLE_WORDS = ["비료", "화학물질"];

// ───────── 주요 소식 (뉴스 화면 맨 위) ─────────

/**
 * 브리핑 "꼭 볼 기사"는 제목에 회사 품목 이름이나 이 말 중 하나가 있어야 한다.
 * (드론 수출통제, 자동차부품 관세처럼 회사 업무와 먼 기사를 빼기 위해서)
 */
export const BRIEFING_RELATED_WORDS = [
  "화학", "석유화학", "원료", "원자재", "소재", "비료", "PVC", "에틸렌", "나프타", "NCC", "염소", "암모니아",
  "chemical", "chemicals", "petrochemical", "fertilizer", "fertiliser", "ammonia", "phosphate", "potash",
];

/**
 * 정부 발표가 주요 소식에 오르는 무역 조치 말. 정부 발표는 화학 말이 없어도 이 말이 있으면 관련 기사로 본다
 * (예: "내년도 할당관세 추진"). "공급망"·"수출입 동향" 같은 일반 산업·통계 발표는 무역 이슈 탭에만 보인다.
 */
export const BRIEFING_GOV_TRADE_WORDS = [
  "관세", "반덤핑", "덤핑", "상계관세", "세이프가드", "수출 통제", "수출통제", "수입 규제", "수출 금지",
  "tariff", "anti-dumping", "antidumping", "countervailing", "section 301", "export control", "cbam", "carbon border",
];

/** 제목에 이 말이 있으면 의견 글로 보고 브리핑에 넣지 않는다. (뉴스 목록에는 그대로 보인다) */
export const BRIEFING_OPINION_WORDS = ["[기고]", "[칼럼]", "[사설]", "[오피니언]", "기자수첩", "[기자의 눈]", "[시론]", "읽기]"];

// ───────── KOTRA 단신속보뉴스 ─────────

/** 이 나라 소식만 남긴다. KOTRA 응답의 nat(나라) 칸과 비교한다. */
// 2026-12-07 서울케미칼 미팅: 중국이 가장 중요, 베트남(MOU)·인도 순. 미국은 관세 소식 때문에 유지 (더 늘릴 나라는 회사가 알려 주기로 함)
export const KOTRA_COUNTRIES = ["중국", "베트남", "인도", "미국"];

/** 최근 며칠 안의 소식만 남길지. KOTRA 는 최신순으로 받아 이 기간보다 오래된 것은 버린다. */
export const KOTRA_DAYS = 30;

// ───────── 국내 무역 이슈 (네이버) ─────────

/**
 * 국내 뉴스(품목 뉴스 국내·국내 무역 이슈·정부 발표)를 최근 며칠 안의 것만 보여 줄지.
 * 네이버를 쓸 때는 네이버 약관(서버 보관 최대 21일) 때문에 21일, 쓰지 않을 때는 해외·KOTRA 와 같은 30일.
 */
export const DOMESTIC_DAYS = NAVER_ENABLED ? 21 : 30;

/** "화학 관련" 단어. 수입 규제·공급 차질 분류에서, 제목에 이 중 하나가 함께 있어야 남긴다. */
export const CHEMICAL_WORDS = [
  "화학",
  "원료",
  "비료",
  "소재",
  "원자재",
  "요소",
  "소다",
  "염화",
  "인산",
  "석유화학",
  "중국산",
  "수입",
];

/**
 * 국내 품목 뉴스에서 품목 이름이 요약에만 있을 때, 제목에 이 말 중 하나가 있어야 남긴다.
 * ("화학", "생산"처럼 흔한 말은 넣지 않는다. 회사 수상·ESG 기사가 섞이기 때문이다)
 */
export const DOMESTIC_PRODUCT_CONTEXT_WORDS = [
  "가격", "단가", "시세", "수입", "수출", "공급", "수급", "품귀", "부족", "관세", "덤핑",
  "가동 중단", "가동중단", "생산 중단", "감산", "증설",
];

/**
 * 회사와 먼 산업 (한국어 제목). 한 목록으로 모아 국내 기사 공통 제외어, 해외 무역 이슈의 KOTRA 칸, 거래국 무역이 함께 쓴다.
 * 2026-12-10: 곳마다 목록이 달라(국내 6개, KOTRA 칸 9개, 거래국 따로) 같은 철강 기사가 탭마다 다르게 보였다.
 * 합칠 때 저장된 국내 기사 133건 중 새로 빠지는 6건이 모두 회사와 먼 기사인지 확인했다(중국車 수입금지, AI 칩 밀수, 삼성 AI 통신망 등).
 * "AI "는 띄어쓰기를 붙여 "AIDS" 같은 말에 걸리지 않게 한다.
 */
export const OTHER_INDUSTRY_WORDS = [
  "반도체", "엔비디아", "TSMC", "자동차", "車", "전기차", "배터리", "철강", "특수강", "스마트폰", "드론", "AI ", "인공지능", "게임",
  // 비철금속(아연·구리 제련)은 회사의 화학 원료와 거리가 멀다 (2026-12-11 "고려아연, 원자재 수급 불안 대비…조달청과 비축 협약"이 공급 차질에).
  // "구리"는 경기 구리시 제설 소식까지 걸려서 넣지 않는다
  "비철", "아연", "제련",
];

/** 모든 국내 분류·품목 뉴스에서 공통으로 빼는 단어 (= 회사와 먼 산업) */
export const DOMESTIC_COMMON_EXCLUDE = OTHER_INDUSTRY_WORDS;

/**
 * 국내 기사 중 뉴스로 보기 어려운 것: 칼럼·기자수첩 같은 의견 글과 주식 기사.
 * 품목 뉴스와 무역 이슈 모두에서 뺀다. (빼기만 하고 네이버가 준 순서는 바꾸지 않는다)
 */
export const DOMESTIC_NOT_NEWS_WORDS = [
  "[기고]", "[칼럼]", "[사설]", "[오피니언]", "기자수첩", "[기자의 눈]", "[시론]", "읽기]",
  "e종목]", "특징주", "IR협의회", "목표주가", "해운주", "[마감시황]", "[증시",
  // 기업 경영·인사 이야기 (2026-12-11 "GS칼텍스 … 허세홍 사업재편·노사관계 조율에 경영 리더십 시험대")
  "리더십",
];

/**
 * 국내 기사에서 빼는 언론사 (네이버가 준 주소의 도메인).
 * vegannews.co.kr: 품목 이름이 나오지만 생활 상식·과학 설명 글이 대부분이다 (2026-12-01 확인).
 */
export const DOMESTIC_EXCLUDE_PRESS = ["vegannews.co.kr"];

/** 국내 품목 뉴스에서만 공통으로 빼는 단어 (품목 이름이 의약품 성분으로 나오는 기사) */
export const DOMESTIC_PRODUCT_COMMON_EXCLUDE = ["제약", "의약품", "제네릭", "CSO", "고혈압"];

/**
 * 국내 무역 이슈 분류 하나.
 * - queries: 네이버에 보낼 검색어
 * - mustInclude: 제목에 이 중 하나가 꼭 있어야 한다
 * - alsoInclude: (있으면) 제목에 이 중 하나도 함께 있어야 한다
 * - exclude: 제목에 이 중 하나라도 있으면 뺀다 (공통 제외어는 따로 더해진다)
 * - summary: (있으면) 품목·키워드 화면에 보이는 한 줄 설명. 없으면 화면이 alsoInclude 로 짐작해 만든다
 */
export type DomesticCategory = {
  key: string;
  label: string;
  queries: string[];
  mustInclude: string[];
  alsoInclude?: string[];
  exclude: string[];
  summary?: string;
};

export const DOMESTIC_CATEGORIES: DomesticCategory[] = [
  {
    key: "import-regulation",
    label: "수입 규제·관세",
    queries: ["중국산 반덤핑", "할당관세 원료", "수입 관세 화학"],
    mustInclude: ["반덤핑", "덤핑", "관세", "세이프가드"],
    // "수입"·"중국산"은 뺐다 (2026-12-10 점검: 저장된 9건 중 7건이 이 두 말로만 들어왔고 로봇·타이어·구리 케이블 등 회사와 먼 기사였다).
    // 화학과 상관없는 거래국(중국·미국 등) 관세 소식은 "거래국 무역" 규칙이 따로 모아 이 분류에 함께 보인다.
    // 대신 "중국산"으로만 들어오던 화학 기사("중국산 PVC 수지에 덤핑방지관세")가 빠지지 않게 수지·플라스틱 말을 더한다.
    // "수지"만 쓰면 "무역수지" 기사가 걸려서 "합성수지"·"PVC"처럼 쓴다.
    alsoInclude: [...CHEMICAL_WORDS.filter((w) => w !== "수입" && w !== "중국산"), "PVC", "합성수지", "플라스틱", "폴리"],
    // 농축산물: "관세 깎아주고 끝?…정부, 농축산물 수입부터 판매까지"가 "수입" 때문에 걸림 (2026-12-03)
    // 세수·수출 시장 기사 (2026-12-07 "법인세 더 걷지만 관세·부가세 줄어", "에콰도르 관세 장벽 허문다"), 전기차·배터리 소재
    exclude: ["열연", "강판", "강관", "스틸", "포스코", "아연도금", "후판", "철강", "농축산물", "농산물", "축산물", "먹거리",
      "법인세", "세수", "국세", "관세 장벽", "전기차", "배터리"],
  },
  {
    // 거래 국가(중국·인도·베트남·미국)의 무역 정책. 화학 말이 없어도 모든 수입에 영향을 주는 소식 (2026-12-07 사용자 결정)
    key: "partner-trade",
    label: "거래국 무역",
    queries: ["중국 수출 통제", "미국 관세", "인도 관세", "베트남 관세"],
    mustInclude: ["관세", "수출 통제", "수출통제", "수출 규제", "수입 규제", "수입 금지", "반덤핑", "무역 협상", "무역협정"],
    alsoInclude: ["중국", "中", "미국", "美", "인도", "베트남", "트럼프"],
    // 회사와 먼 산업(반도체·자동차·철강 등)은 공통 제외어 OTHER_INDUSTRY_WORDS 로 빠진다 (2026-12-10 한 목록으로 합침).
    // 여기는 그 밖에: 관세청 행사, 세수·증시 기사, 농축산물, 여러 소식을 모은 종합 기사 (2026-12-07 시험 검색)
    exclude: ["관세청", "법인세", "세수", "증시", "코스피", "주가", "농산물", "축산물", "쌀", "소고기", "영화", "종합]",
      // 2026-12-11 저장된 거래국 기사 73건 점검: 화학 수입과 먼 산업·사업·정치 기사
      // (인도 섬유, 트럼프 타워, 아우디 공장, 컬러강판 매수 리포트, 타이어, 로봇, AI 서버·칩, 갈륨 반도체 소재, 위스키)
      "섬유", "의류", "트럼프타워", "트럼프 타워", "아우디", "강판", "타이어", "로봇", "칩", "AI서버", "갈륨", "위스키", "골프", "부동산", "리포트]", "매수"],
    summary: "제목에 관세·수출 통제·반덤핑 등 + 중국·베트남·인도·미국 (반도체·자동차·철강 등 제외) · 따로 버튼 없이 '수입 규제·관세'(수출 통제 기사는 '공급 차질')에 함께 보입니다",
  },
  {
    // 기초 화학 원료 전반의 국내 시장 소식 (2026-12-07 서울케미칼 미팅: 회사 품목만 보면 부족 → 기초 화학 원료 전체)
    key: "chemical-market",
    label: "화학 원료 시장",
    queries: ["석유화학 수급", "화학 원료 가격", "기초소재 감산"],
    mustInclude: ["석유화학", "화학업계", "화학 업계", "기초소재", "에틸렌", "나프타", "메탄올", "황산", "염산", "가성소다", "소다회"],
    // "사업재편"·"공급과잉": 2026-12-07 시험 검색에서 빠졌던 "'여수 1호' 석유화학 사업재편 실타래 풀렸다"
    alsoInclude: ["가격", "수급", "공급", "생산", "감산", "증설", "가동", "수출", "수입", "재고", "구조조정", "공장", "사업재편", "재편", "통폐합", "공급과잉"],
    exclude: ["반도체", "배터리", "전기차", "주가", "증시", "코스피", "특징주", "목표가", "인사", "채용", "봉사", "기부"],
    summary: "제목에 석유화학·에틸렌·황산 같은 기초 화학 원료 + 가격·수급·생산 같은 시장 말",
  },
  {
    key: "supply-disruption",
    label: "공급 차질",
    queries: ["수출 통제 원료", "품귀 수입 원료", "수급 차질 화학"],
    mustInclude: ["수출 통제", "수출통제", "수출 제한", "품귀", "수급", "공급 차질", "공급난", "수출 중단", "금지"],
    alsoInclude: CHEMICAL_WORDS,
    // 자동차 수입 금지 기사 (2026-12-07 "美의회, 중국車 수입금지 추진")
    exclude: ["자동차", "중국차", "중국車", "완성차", "전기차", "車"],
  },
  {
    key: "chemical-regulation",
    label: "화학물질 규제",
    queries: ["화평법", "화관법", "유해화학물질 규제"],
    mustInclude: ["화평법", "화관법", "유해화학물질", "화학물질"],
    // 건강 연구 기사("화학물질, 간암 위험")는 빼고 제도 기사만 남기려고, 규제 관련 말이 함께 있어야 한다.
    alsoInclude: ["화평법", "화관법", "법", "규제", "개정", "기준", "허가", "등록", "제도", "시행", "의무", "표준", "관리", "비공개", "공개"],
    exclude: ["민원", "만족도", "온라인", "영업허가", "교육", "캠페인", "훈련"],
  },
  {
    key: "logistics",
    label: "물류·통관",
    queries: ["해상운임", "항만 파업", "컨테이너 운임"],
    mustInclude: ["컨테이너 운임", "컨테이너운임", "SCFI", "해운", "항만 파업"],
    // 인물·인사 기사: "HMM 대표 연임", "세계 해운 영향력 4위가 한국인?…누구" (2026-12-03),
    // "세계 해운 거물 제친 정가현… '글로벌 영향력 100인' 4위" (2026-12-04)
    // "예산": 정부 부처 예산 기사 (2026-12-04 "내년 해수부 예산 8.3조 확정…수산·해운 역량 강화")
    // 해운 회사 홍보·행사 기사 (2026-12-07 "사명바꾼 SK해운", "해운협회 … 해기사 양성", "동명대상 수여", "수소연료전지 크루즈선")
    exclude: ["직구", "택배", "특송", "배송", "쇼핑", "해외직구", "연임", "누구", "CEO와칭", "100인", "거물", "예산",
      "사명", "해기사", "수여", "시상", "크루즈"],
  },
];

// ───────── 거래국 무역: 따로 버튼 없이 다른 분류에 함께 ─────────

/**
 * 거래국 무역(해외 주제·국내 분류)의 이름. 수집 규칙과 저장 이름은 그대로 쓴다.
 * 2026-12-10 사용자 결정: 분류 버튼이 많아 "거래국" 버튼은 따로 두지 않고,
 * 화면에서는 관세 기사는 관세 분류에, 수출 통제 기사는 수출 통제(국내는 공급 차질) 분류에 함께 보인다.
 */
export const PARTNER_TRADE_LABEL = "거래국 무역";

/** 제목에 이 말이 있으면 거래국 무역 기사를 "수출 통제"(국내는 "공급 차질") 쪽에 넣는다. 영어는 소문자로 본다 */
const PARTNER_EXPORT_CONTROL_WORDS = [
  "export control", "export ban", "export curb", "export restriction",
  "수출 통제", "수출통제", "수출 규제", "수출 금지", "수출 제한",
];

/**
 * 거래국 무역 기사가 화면에서 들어갈 분류 이름.
 * - 해외: 수출 통제 기사 → "수출 통제", 나머지(관세·반덤핑·무역 협상) → "반덤핑·관세"
 * - 국내: 수출 통제 기사 → "공급 차질", 나머지 → "수입 규제·관세"
 * 해외 기사는 영어 제목과 한국어 번역 제목을 함께 넘긴다.
 */
export function partnerTradeShownAs(side: "overseas" | "domestic", title: string): string {
  const t = title.toLowerCase();
  const exportControl = PARTNER_EXPORT_CONTROL_WORDS.some((w) => t.includes(w));
  if (side === "overseas") return exportControl ? "수출 통제" : "반덤핑·관세";
  return exportControl ? "공급 차질" : "수입 규제·관세";
}

// ───────── 해외 원료 시장: 주제 4개를 버튼 하나로 ─────────

/** 해외 무역 이슈의 원료 시장 버튼 이름. 국내 "화학 원료 시장"의 버튼 이름도 같게 쓴다 (2026-12-10) */
export const MARKET_TOPIC_LABEL = "원료 시장";

/**
 * 해외 무역 이슈에서 버튼 하나로 묶어 보이는 주제 (수집 규칙·저장 이름은 그대로, 화면에 보낼 때만 바꾼다).
 * 2026-12-10 사용자 결정: 버튼이 9개라 한 줄에 다 안 보였고, 이 넷은 무역 조치가 아니라 원료 시장 소식이다.
 */
export const OVERSEAS_MERGED_TOPICS: Record<string, string> = {
  "비료·원료 시장": MARKET_TOPIC_LABEL,
  "기초 화학 원료": MARKET_TOPIC_LABEL,
  "알칼리·염소 시장": MARKET_TOPIC_LABEL,
  "제설제 시장": MARKET_TOPIC_LABEL,
};

/** 해외 기사의 주제가 화면에서 보일 버튼 이름. 거래국 무역은 제목(영어+번역)에 따라 반덤핑·관세 또는 수출 통제 */
export function overseasShownTopic(topic: string, title: string): string {
  if (topic === PARTNER_TRADE_LABEL) return partnerTradeShownAs("overseas", title);
  return OVERSEAS_MERGED_TOPICS[topic] ?? topic;
}

/** 해외 무역 이슈 화면의 주제 버튼 (순서는 OVERSEAS_TRADE_TOPICS 대로, 묶인 주제는 처음 나온 자리에 한 번) */
export const SHOWN_OVERSEAS_TOPICS: string[] = [
  ...new Set(OVERSEAS_TRADE_TOPICS.filter((t) => t.label !== PARTNER_TRADE_LABEL).map((t) => OVERSEAS_MERGED_TOPICS[t.label] ?? t.label)),
];
