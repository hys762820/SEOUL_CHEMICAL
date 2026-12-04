// 샘플 구현: API 에 요청하지 않고 "(샘플)" 글 하나를 돌려준다(키가 없거나 --sample 시험용).

import { SITE_BY_SOURCE } from "../common";
import { KOTRA_DOC_TYPE, type OverseasDoc, type OverseasSiteAdapter } from "./types";

export function createKrKotraCnSample(): OverseasSiteAdapter {
  const doc: OverseasDoc = {
    docKey: "sample-kr-kotra-cn-1",
    title: "(샘플) 중국 수출통제 동향",
    docType: KOTRA_DOC_TYPE,
    issuer: "KOTRA A-1무역관",
    publishedOn: "2026-11-30",
    effectiveOn: null,
    url: SITE_BY_SOURCE["kr-kotra-cn"].home,
    summary: "(샘플) 요약",
  };
  return { source: "kr-kotra-cn", mode: "sample", listRecent: async () => [doc] };
}
