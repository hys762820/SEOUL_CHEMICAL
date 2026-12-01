import { createClaudeSummarizer } from "./real";
import { createSampleSummarizer } from "./sample";
import { SUMMARY_MODELS, type Summarizer } from "./types";

export { MAX_NOTES, SUMMARY_FIELDS, SUMMARY_GROUPS, SUMMARY_MODELS } from "./types";
export type { Summarizer, SummaryField, SummaryFieldKey, SummaryGroupKey, SummaryInput, SummaryOutput } from "./types";

/** ANTHROPIC_API_KEY 가 있으면 실제 구현, 없으면 샘플 구현을 쓴다. */
export function getSummarizer(): Summarizer {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return key ? createClaudeSummarizer(key) : createSampleSummarizer();
}

/** BID_SUMMARY_MODEL 이 없을 때 쓰는 모델. 누를 때마다 돈이 들어 가장 싼 것으로 둔다. */
const FALLBACK_MODEL = "claude-haiku-5-5";

/** 기본 모델. BID_SUMMARY_MODEL 이 목록에 있는 값이면 그것을 쓴다. */
export function defaultSummaryModel(): string {
  const wanted = process.env.BID_SUMMARY_MODEL?.trim();
  return SUMMARY_MODELS.find((model) => model.id === wanted)?.id ?? FALLBACK_MODEL;
}

export function isSummaryModel(value: unknown): value is (typeof SUMMARY_MODELS)[number]["id"] {
  return SUMMARY_MODELS.some((model) => model.id === value);
}
