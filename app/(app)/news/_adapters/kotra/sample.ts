// 이 파일은 KOTRA 단신속보뉴스의 "샘플 구현" 역할을 한다.
// DATA_GO_KR_KEY 가 없을 때 쓰는 가짜 소식 5건이다. 오늘부터 하루씩 거슬러 한 건씩, 최신순으로 놓여 있다.
// 실제 응답처럼 제목에 &middot; 기호를 일부러 넣어 두었다. 모든 기사와 주소는 지어낸 것이다.

import { seoulYmdDaysAgo } from "../../_lib/text";
import { parseKotraResponse, type KotraNewsAdapter, type KotraRawResponse } from "./types";

const SAMPLES = [
  { daysAgo: 0, nat: "중국", nttSj: "[샘플] 중국, 비료 원료 수출 검사 강화&middot;통관 지연" },
  { daysAgo: 1, nat: "인도", nttSj: "[샘플] 인도, 가성소다 수입 반덤핑 조사 개시" },
  { daysAgo: 2, nat: "베트남", nttSj: "[샘플] 베트남 화학산업 단지 신규 투자 유치" },
  { daysAgo: 3, nat: "중국", nttSj: "[샘플] 중국 소다회 생산 설비 점검으로 공급 감소" },
  { daysAgo: 4, nat: "인도", nttSj: "[샘플] 인도 비료 보조금 확대&middot;요소 수입 늘 듯" },
];

/** 가짜 소식 5건 중 그 나라 것만 최신순으로 돌려준다. */
export const sampleKotraNews: KotraNewsAdapter = {
  mode: "sample",
  async listLatestByCountry(country) {
    const items = SAMPLES.map((s, i) => ({ ...s, ymd: seoulYmdDaysAgo(s.daysAgo), i }))
      .filter((s) => s.nat === country)
      .map((s) => ({
              nttSj: s.nttSj,
              nat: s.nat,
              othbcDt: `${s.ymd.slice(0, 4)}-${s.ymd.slice(4, 6)}-${s.ymd.slice(6, 8)}`,
              kotraNewsUrl: `https://sample-kotra.example.com/news/${3001 + s.i}`,
            }));

    const raw: KotraRawResponse = {
      response: {
        header: { resultCode: "00", resultMsg: "NORMAL SERVICE." },
        body: { items: { item: items }, totalCount: items.length },
      },
    };
    return parseKotraResponse(raw);
  },
};
