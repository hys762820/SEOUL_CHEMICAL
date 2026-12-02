// 이 파일은 KOTRA 해외시장뉴스의 "샘플 구현" 역할을 한다.
// DATA_GO_KR_KEY 가 없을 때 쓰는 가짜 기사 5건이다. 모든 기사와 주소는 지어낸 것이다.

import { seoulYmdDaysAgo } from "../../_lib/text";
import { parseKotraMarketResponse, type KotraMarketAdapter } from "./types";

const SAMPLES = [
  { daysAgo: 1, natn: "중국", newsTitl: "[샘플] 중국 가성소다 산업 동향과 수출 전망", indstCl: "화학", infoCl: "경제·무역" },
  { daysAgo: 2, natn: "인도", newsTitl: "[샘플] 인도 비료 수입 정책 변화&middot;요소 조달 방식 개편", indstCl: "농림수산식품,화학", infoCl: "통상·규제" },
  { daysAgo: 3, natn: "베트남", newsTitl: "[샘플] 베트남 화학 원료 시장 진출 전략", indstCl: "화학", infoCl: "트렌드" },
  { daysAgo: 5, natn: "중국", newsTitl: "[샘플] 중국 물류비 상승이 수출 기업에 미치는 영향", indstCl: "산업일반", infoCl: "경제·무역" },
  { daysAgo: 8, natn: "인도", newsTitl: "[샘플] 인도 제설·융설제 시장 소개", indstCl: "화학", infoCl: "트렌드" },
  // 품목 이름 검색(searchTitle)에서만 나오는 다른 나라 기사
  { daysAgo: 4, natn: "샘플국", newsTitl: "[샘플] 샘플국 요소비료 공장 증설과 수출 계획", indstCl: "화학", infoCl: "경제·무역" },
];

function toRaw(s: (typeof SAMPLES)[number], i: number) {
  const ymd = seoulYmdDaysAgo(s.daysAgo);
  return {
    newsTitl: s.newsTitl,
    natn: s.natn,
    othbcDt: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`,
    kotraNewsUrl: `https://sample-kotra.example.com/market/${4001 + i}`,
    indstCl: s.indstCl,
    infoCl: s.infoCl,
  };
}

/** 요청한 나라의 가짜 기사만 돌려준다. 첫 쪽에만 있다. 제목 검색은 모든 나라에서 그 말이 든 기사를 돌려준다. */
export const sampleKotraMarket: KotraMarketAdapter = {
  mode: "sample",
  async listByCountry(country, _from, _to, pageNo) {
    const item =
      pageNo !== 1
        ? []
        : SAMPLES.map((s, i) => ({ ...s, i }))
            .filter((s) => s.natn === country)
            .map((s) => {
              const ymd = seoulYmdDaysAgo(s.daysAgo);
              return {
                newsTitl: s.newsTitl,
                natn: s.natn,
                othbcDt: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`,
                kotraNewsUrl: `https://sample-kotra.example.com/market/${4001 + s.i}`,
                indstCl: s.indstCl,
                infoCl: s.infoCl,
              };
            });
    return parseKotraMarketResponse({
      response: { header: { resultCode: "00" }, body: { itemList: { item }, totalCnt: item.length } },
    });
  },
  async searchTitle(word) {
    const item = SAMPLES.map((s, i) => ({ s, i }))
      .filter(({ s }) => s.newsTitl.includes(word))
      .map(({ s, i }) => toRaw(s, i));
    return parseKotraMarketResponse({
      response: { header: { resultCode: "00" }, body: { itemList: { item }, totalCnt: item.length } },
    });
  },
};
