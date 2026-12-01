/** 참가자격 요약(AI). 화면과 로직은 이 형식만 안다. */

/** 요약 표의 묶음. 순서가 화면에 보이는 순서다. */
export const SUMMARY_GROUPS = [
  { key: "eligibility", label: "참가 조건", note: "하나라도 맞지 않으면 참가할 수 없습니다" },
  { key: "price", label: "가격 조건", note: "투찰 가격을 정할 때 필요합니다" },
  { key: "other", label: "그 밖", note: "보통과 다를 때만 확인하면 됩니다" },
] as const;
export type SummaryGroupKey = (typeof SUMMARY_GROUPS)[number]["key"];

/** 요약 표의 칸. 순서가 화면에 보이는 순서다. guide 는 AI에게 주는 설명이다. */
export const SUMMARY_FIELDS = [
  { key: "region", group: "eligibility", label: "지역 제한", guide: "본점·주된 영업소가 있어야 하는 지역과 기준일. 예: '충청북도 · 공고일 전일부터', '울산광역시 · 180일 전부터'" },
  { key: "size_cert", group: "eligibility", label: "기업 규모 확인서", guide: "'소기업·소상공인', '중소기업', '없음' 가운데 하나. 제출 시점이 적혀 있으면 덧붙입니다. 예: '소기업·소상공인 · 마감 전일까지 발급'" },
  { key: "item_registration", group: "eligibility", label: "품목 등록", guide: "입찰참가자격으로 등록해야 하는 세부품명과 번호. 예: '비식용소금(1110159801)'" },
  { key: "license", group: "eligibility", label: "인허가", guide: "필요한 허가·등록·면허. 예: '유해화학물질 판매업 또는 제조업'. 요구하지 않는다고 적혀 있으면 '없음'" },
  { key: "supply_docs", group: "eligibility", label: "제조·공급 서류", guide: "공급확약서, 직접생산확인증명서, 공장등록증 등과 제출 시점. 예: '공급확약서 · 투찰 때 첨부'" },
  { key: "quantity", group: "price", label: "수량", guide: "구매 수량과 단위. 품목이 여럿이면 ' / '로 이어 적습니다. 예: '769톤', '염화칼슘 199톤 / 소금 299톤'" },
  { key: "packaging", group: "price", label: "포장·규격", guide: "포장 단위, 형태, 농도·순도. 예: '톤백(1,000kg)', '25kg 포대', '농도 25%', '순도 74% 이상 편상'" },
  { key: "delivery_place", group: "price", label: "납품 장소", guide: "납품할 곳. 예: '보은·옥천·영동 적치장', '수요기관 지정 장소'" },
  { key: "delivery_terms", group: "price", label: "인도 조건", guide: "운반·하차를 누가 맡는지. '현장도착도', '차상도', '하차도', '탱크주입도' 등. 예: '하차도(하차 포함)'" },
  { key: "delivery_deadline", group: "price", label: "납품 기한", guide: "예: '계약일로부터 40일', '2026.12.31.까지', '요청 후 3일 이내'" },
  { key: "split_delivery", group: "price", label: "분할·수시 납품", guide: "예: '분할 가능 · 1회 50톤까지', '분할 불가', '월 1회 안팎 수시 납품'" },
  { key: "contract_type", group: "price", label: "계약 방식", guide: "총액인지 단가인지와 경쟁 방식. 예: '총액 · 수의(2인 이상 견적)', '단가 · 제한경쟁'" },
  { key: "award_method", group: "price", label: "낙찰자 결정", guide: "'소액수의 최저가', '적격심사', '희망수량 경쟁' 등 짧게" },
  { key: "floor_rate", group: "price", label: "낙찰하한율", guide: "숫자와 %. 예: '88%', '84.245%'. 하한이 없다고 적혀 있으면 '없음'" },
  { key: "local_bond", group: "price", label: "지역개발공채", guide: "매입해야 하는 비율. 예: '청구액의 1.5%'" },
  { key: "joint", group: "other", label: "공동수급", guide: "'불허' 또는 '허용'과 조건" },
  { key: "bid_bond", group: "other", label: "입찰보증금", guide: "예: '각서로 갈음', '면제', '입찰금액의 5% 납부'" },
  { key: "track_record", group: "other", label: "실적 제한", guide: "납품 실적 요구. 예: '최근 3년 내 단일 1억 원 이상'. 없다고 적혀 있으면 '없음'" },
] as const satisfies ReadonlyArray<{ key: string; group: SummaryGroupKey; label: string; guide: string }>;
export type SummaryFieldKey = (typeof SUMMARY_FIELDS)[number]["key"];

/** 요약 표의 한 칸 */
export type SummaryField = {
  key: SummaryFieldKey;
  /** 짧은 값. 공고서에서 찾지 못했으면 빈 문자열 */
  value: string;
  /** 공고서에서 그대로 옮긴 근거 문장. 없으면 빈 문자열 */
  quote: string;
};

/** 특이사항은 이 수까지만 받는다 */
export const MAX_NOTES = 3;

export type SummaryInput = {
  /** 공고서에서 뽑은 글자. 없으면 빈 문자열. */
  text: string;
  /** 글자가 안 뽑히는 PDF(스캔본). 파일째로 보낸다. */
  pdfs?: Array<{ name: string; base64: string }>;
  /** 공고명과 대상 품목. 톤수를 고를 때 쓴다. */
  noticeName: string;
  itemName: string | null;
  model: string;
};

export type SummaryOutput = {
  fields: SummaryField[];
  /** 위 칸에 들지 않는 특이사항. 짧은 줄 */
  notes: string[];
  /** 대상 품목의 총 수량(톤). 공고서로 알 수 없으면 null */
  tons: number | null;
  tonsQuote: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

export interface Summarizer {
  readonly mode: "sample" | "real";
  summarize(input: SummaryInput): Promise<SummaryOutput>;
}

/** 화면에서 고를 수 있는 모델. BID_SUMMARY_MODEL 로 기본값을 바꾼다. */
export const SUMMARY_MODELS = [
  { id: "claude-opus-5-5", label: "Opus 5.5 (가장 정확, 가장 비쌈)" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 (중간)" },
  { id: "claude-haiku-5-5", label: "Haiku 5.5 (가장 쌈)" },
] as const;
