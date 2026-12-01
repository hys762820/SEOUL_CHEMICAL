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
};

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
    // 중요도(긴급·주의)와 꼭 볼 소식, KOTRA 품목 검색도 이 말들로 본다.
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
    koQueries: ["가성소다"],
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

/**
 * 해외 뉴스 한 품목에서 최대 몇 쪽(쪽당 10건)까지 받을지.
 * NewsData 무료는 하루 200회라, 품목 26종 × 1쪽 = 수집 한 번에 26회로 둔다.
 */
export const OVERSEAS_MAX_PAGES = 1;

// ───────── 해외 뉴스 (NewsData.io, 영어) ─────────

/** 제목에 이 말이 있으면 뺀다. 시장 보고서 광고성 기사를 거르기 위한 것이다. 대소문자는 가리지 않는다. */
export const OVERSEAS_EXCLUDE_WORDS = [
  "market size",
  "market report",
  "cagr",
  "forecast",
  "imarc",
  "openpr",
  "indexbox",
  "qyresearch",
];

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
];

/**
 * 품목 이름이 제목에는 없고 요약에만 있을 때, 제목에 이 말 중 하나가 있어야 남긴다.
 * (가격·수출입·생산 같은 업계 기사만 남기고, 품목이 지나가듯 언급된 기사는 뺀다)
 */
export const OVERSEAS_CONTEXT_WORDS = [
  "price", "prices", "market", "export", "import", "supply", "shortage", "demand", "production", "producer",
  "plant", "capacity", "tonne", "tonnes", "tons", "fertilizer", "fertiliser", "chemical", "tariff", "duty",
  "tender", "trade", "industry", "manufactur", "shipment", "inventory", "subsidy", "subsidies",
];

/** 제목이나 요약에 이 말이 있으면 생활·소비자 기사로 보고 뺀다. (청소, 요리, 미용 등) */
export const OVERSEAS_CONSUMER_WORDS = [
  "recipe", "cooking", "baking tips", "cleaning", "clean your", "toilet", "laundry", "stain", "skin", "skincare",
  "body wash", "beauty", "hair", "lotion", "soap", "diy", "hack", "home remedy", "teeth", "wedding", "buffet",
  "detergent", "food show", "snack", "candy", "corrosion", "rust",
];

// ───────── 해외 무역 이슈 ─────────

/**
 * 해외 무역 이슈 주제 하나 (해외 뉴스 NewsData 에서 주제로 찾는다).
 * - label: 화면에 보이는 이름이자 DB 에 저장하는 주제 이름
 * - query: NewsData 검색어 (100자 이하)
 * - titleWords: 제목에 이 중 하나가 있어야 남긴다 (영어 낱말 앞부분이 맞으면 됨)
 * - needChemical: true 면 제목이나 요약에 화학·비료 관련 말(TRADE_CHEMICAL_WORDS 와 품목 영어 이름)이 있어야 남긴다
 *                 (수출 통제·반덤핑 기사는 반도체·철강이 대부분이라 화학 쪽만 고르기 위해서)
 */
export type TradeTopic = { label: string; query: string; titleWords: string[]; needChemical: boolean };

export const OVERSEAS_TRADE_TOPICS: TradeTopic[] = [
  {
    label: "수출 통제",
    query: '"export ban" OR "export restriction" OR "export curbs" OR "export controls"',
    titleWords: ["export ban", "export restriction", "export curb", "export control", "export quota", "halts export", "suspends export", "bans export", "curbs export", "restricts export"],
    needChemical: true,
  },
  {
    label: "반덤핑·관세",
    query: '"anti-dumping" OR countervailing OR "safeguard duty" OR "import duty"',
    titleWords: ["anti-dumping", "antidumping", "countervailing", "safeguard", "import duty", "import duties", "tariff"],
    needChemical: true,
  },
  {
    label: "해상 물류",
    query: '"freight rates" OR "container rates" OR "shipping rates" OR "Red Sea shipping"',
    titleWords: ["freight", "container", "shipping", "red sea", "suez", "panama canal", "scfi", "drewry", "port strike"],
    needChemical: false,
  },
];

/**
 * 해상 물류 기사 중 남길 것: 제목에 화학·비료 말이 있거나, 이 말처럼 세계 운임·주요 항로 전체 소식일 때만.
 * (2026-12-01 "케냐 몸바사 항만 수수료", "중국 컨테이너 하우스 공급업체" 같은 한 지역·광고 기사가 섞여서)
 */
export const SHIPPING_MARKET_WORDS = [
  "freight rate", "container rate", "shipping rate", "spot rate", "scfi", "drewry", "world container index",
  "red sea", "suez", "panama canal", "port strike", "bulk shipping", "dry bulk", "tanker rate",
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

// ───────── 꼭 볼 소식 (뉴스 화면 맨 위) ─────────

/**
 * 브리핑 "꼭 볼 기사"는 제목에 회사 품목 이름이나 이 말 중 하나가 있어야 한다.
 * (드론 수출통제, 자동차부품 관세처럼 회사 업무와 먼 기사를 빼기 위해서)
 */
export const BRIEFING_RELATED_WORDS = [
  "화학", "석유화학", "원료", "원자재", "소재", "비료", "PVC", "에틸렌", "나프타", "NCC", "염소", "암모니아",
  "chemical", "chemicals", "petrochemical", "fertilizer", "fertiliser", "ammonia", "phosphate", "potash",
];

/** 제목에 이 말이 있으면 의견 글로 보고 브리핑에 넣지 않는다. (뉴스 목록에는 그대로 보인다) */
export const BRIEFING_OPINION_WORDS = ["[기고]", "[칼럼]", "[사설]", "[오피니언]", "기자수첩", "[기자의 눈]", "[시론]", "읽기]"];

// ───────── KOTRA 단신속보뉴스 ─────────

/** 이 나라 소식만 남긴다. KOTRA 응답의 nat(나라) 칸과 비교한다. */
export const KOTRA_COUNTRIES = ["중국", "인도", "베트남", "미국"];

/** 최근 며칠 안의 소식만 남길지. KOTRA 는 최신순으로 받아 이 기간보다 오래된 것은 버린다. */
export const KOTRA_DAYS = 30;

// ───────── 국내 무역 이슈 (네이버) ─────────

/** 최근 며칠 안의 기사만 보여 줄지 */
export const DOMESTIC_DAYS = 21;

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

/** 모든 분류에서 공통으로 빼는 단어 */
export const DOMESTIC_COMMON_EXCLUDE = ["반도체", "자동차", "배터리", "엔비디아", "스마트폰", "게임"];

/**
 * 국내 기사 중 뉴스로 보기 어려운 것: 칼럼·기자수첩 같은 의견 글과 주식 기사.
 * 품목 뉴스와 무역 이슈 모두에서 뺀다. (빼기만 하고 네이버가 준 순서는 바꾸지 않는다)
 */
export const DOMESTIC_NOT_NEWS_WORDS = [
  "[기고]", "[칼럼]", "[사설]", "[오피니언]", "기자수첩", "[기자의 눈]", "[시론]", "읽기]",
  "e종목]", "특징주", "IR협의회", "목표주가", "해운주", "[마감시황]", "[증시",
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
 */
export type DomesticCategory = {
  key: string;
  label: string;
  queries: string[];
  mustInclude: string[];
  alsoInclude?: string[];
  exclude: string[];
};

export const DOMESTIC_CATEGORIES: DomesticCategory[] = [
  {
    key: "import-regulation",
    label: "수입 규제·관세",
    queries: ["중국산 반덤핑", "할당관세 원료", "수입 관세 화학"],
    mustInclude: ["반덤핑", "덤핑", "관세", "세이프가드"],
    alsoInclude: CHEMICAL_WORDS,
    exclude: ["열연", "강판", "강관", "스틸", "포스코", "아연도금", "후판", "철강"],
  },
  {
    key: "supply-disruption",
    label: "공급 차질",
    queries: ["수출 통제 원료", "품귀 수입 원료", "수급 차질 화학"],
    mustInclude: ["수출 통제", "수출통제", "수출 제한", "품귀", "수급", "공급 차질", "공급난", "수출 중단", "금지"],
    alsoInclude: CHEMICAL_WORDS,
    exclude: [],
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
    exclude: ["직구", "택배", "특송", "배송", "쇼핑", "해외직구"],
  },
];
