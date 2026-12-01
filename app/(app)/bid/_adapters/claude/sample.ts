import type { Summarizer, SummaryInput, SummaryOutput } from "./types";

/** API 키가 없을 때 쓰는 샘플 구현. 내용은 지어낸 것이다. */
export function createSampleSummarizer(): Summarizer {
  return {
    mode: "sample",
    async summarize(input: SummaryInput): Promise<SummaryOutput> {
      void input;
      return {
        fields: [
          { key: "region", value: "[샘플] A-1시 · 공고일 전일부터", quote: "[샘플] 입찰공고일 전일부터 본점 소재지가 A-1시인 업체" },
          { key: "size_cert", value: "[샘플] 소기업·소상공인", quote: "[샘플] 소기업 또는 소상공인 확인서를 소지한 업체" },
          { key: "item_registration", value: "[샘플] 염화칼슘(1235239101)", quote: "[샘플] 세부품명으로 입찰참가자격을 등록한 업체" },
          { key: "license", value: "", quote: "" },
          { key: "supply_docs", value: "", quote: "" },
          { key: "quantity", value: "[샘플] 400톤", quote: "[샘플] 구매수량: 400톤" },
          { key: "packaging", value: "[샘플] 톤백(1,000kg)", quote: "[샘플] 포장단위: 1톤 백" },
          { key: "delivery_place", value: "[샘플] 수요기관 지정 장소", quote: "[샘플] 납품장소: 수요기관 지정 장소" },
          { key: "delivery_terms", value: "[샘플] 현장도착도", quote: "[샘플] 인도조건: 현장도착도" },
          { key: "delivery_deadline", value: "[샘플] 계약일로부터 30일", quote: "[샘플] 납품기한: 계약일로부터 30일 이내" },
          { key: "split_delivery", value: "", quote: "" },
          { key: "contract_type", value: "[샘플] 총액 · 제한경쟁", quote: "[샘플] 총액입찰, 지역제한" },
          { key: "award_method", value: "[샘플] 적격심사", quote: "[샘플] 예정가격 이하 최저가 입찰자 순으로 적격심사" },
          { key: "floor_rate", value: "[샘플] 84.245%", quote: "[샘플] 낙찰하한율 84.245%" },
          { key: "local_bond", value: "", quote: "" },
          { key: "joint", value: "[샘플] 불허", quote: "[샘플] 공동계약은 허용하지 않음" },
          { key: "bid_bond", value: "[샘플] 각서로 갈음", quote: "[샘플] 입찰보증금은 납부이행각서로 갈음" },
          { key: "track_record", value: "", quote: "" },
        ],
        notes: [],
        tons: 400,
        tonsQuote: "[샘플] 구매수량: 400톤",
        model: "sample",
        inputTokens: null,
        outputTokens: null,
      };
    },
  };
}
