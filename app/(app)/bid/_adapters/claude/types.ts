/** 참가자격 요약(AI). 화면과 로직은 이 형식만 안다. */

/** 요약에 담는 항목. 순서가 화면에 보이는 순서다. */
export const CONDITION_KEYS = ["region", "license", "certificate", "delivery", "quantity", "award", "joint", "other"] as const;
export type ConditionKey = (typeof CONDITION_KEYS)[number];

export const CONDITION_LABELS: Record<ConditionKey, string> = {
  region: "지역 제한",
  license: "업종·등록·면허",
  certificate: "확인서",
  delivery: "납품 기한·장소",
  quantity: "수량",
  award: "낙찰자 결정 방식",
  joint: "공동수급",
  other: "기타 조건",
};

export type Condition = {
  key: ConditionKey;
  /** 요약. 공고서에 없으면 빈 문자열 */
  summary: string;
  /** 공고서에서 그대로 옮긴 근거 문장. 없으면 빈 문자열 */
  quote: string;
};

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
  conditions: Condition[];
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

/** 화면에서 고를 수 있는 모델. 첫 줄이 기본값이다(BID_SUMMARY_MODEL 로 바꾼다). */
export const SUMMARY_MODELS = [
  { id: "claude-opus-5-5", label: "Opus 5.5 (가장 정확, 가장 비쌈)" },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5 (중간)" },
  { id: "claude-haiku-5-5", label: "Haiku 5.5 (가장 쌈)" },
] as const;
