import type { Summarizer, SummaryInput, SummaryOutput } from "./types";

/** API 키가 없을 때 쓰는 샘플 구현. 내용은 지어낸 것이다. */
export function createSampleSummarizer(): Summarizer {
  return {
    mode: "sample",
    async summarize(input: SummaryInput): Promise<SummaryOutput> {
      void input;
      return {
        conditions: [
          { key: "region", summary: "[샘플] 공고일 전날부터 A-1시에 본점을 둔 업체", quote: "[샘플] 입찰공고일 전일부터 본점 소재지가 A-1시인 업체" },
          { key: "license", summary: "[샘플] 해당 세부품명으로 입찰참가자격 등록, 유해화학물질 영업허가", quote: "[샘플] 세부품명으로 입찰참가자격을 등록한 업체" },
          { key: "certificate", summary: "[샘플] 소기업·소상공인 확인서", quote: "[샘플] 소기업 또는 소상공인 확인서를 소지한 업체" },
          { key: "delivery", summary: "[샘플] 계약 후 30일 이내, 수요기관 지정 장소", quote: "[샘플] 납품기한: 계약일로부터 30일 이내" },
          { key: "quantity", summary: "[샘플] 염화칼슘 400톤", quote: "[샘플] 구매수량: 400톤" },
          { key: "award", summary: "[샘플] 적격심사, 낙찰하한율 84.245%", quote: "[샘플] 예정가격 이하 최저가 입찰자 순으로 적격심사" },
          { key: "joint", summary: "[샘플] 공동수급 불가", quote: "[샘플] 공동계약은 허용하지 않음" },
          { key: "other", summary: "", quote: "" },
        ],
        tons: 400,
        tonsQuote: "[샘플] 구매수량: 400톤",
        model: "sample",
        inputTokens: null,
        outputTokens: null,
      };
    },
  };
}
