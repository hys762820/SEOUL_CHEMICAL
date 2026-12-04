// 샘플 구현: API 에 요청하지 않고 "(샘플)" 글 하나를 돌려준다(키가 없거나 --sample 시험용). 무역관 이름은 가짜.

import { KOTRA_DOC_TYPE, KOTRA_SITES, type KotraSource, type OverseasDoc, type OverseasSiteAdapter } from "./types";

export function createKotraSample(source: KotraSource): OverseasSiteAdapter {
  const site = KOTRA_SITES[source];
  const doc: OverseasDoc = {
    docKey: `sample-${source}-1`,
    title: "(샘플) 수출통제 동향",
    docType: KOTRA_DOC_TYPE,
    issuer: `KOTRA ${site.sampleOffice}`,
    publishedOn: "2026-11-30",
    effectiveOn: null,
    url: site.dataset,
    summary: "(샘플) 요약",
  };
  return { source, mode: "sample", listRecent: async () => [doc] };
}
