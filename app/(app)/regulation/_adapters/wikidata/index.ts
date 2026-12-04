// Wikidata 어댑터 고르기. 키가 필요 없어 기본은 실제 구현.
// sample=true(해외 확인 --sample 등) 이거나 REGULATION_WIKIDATA_OFF=true 면 요청하지 않는 샘플 구현(모두 "못 찾음").

import { createWikidataReal } from "./real";
import { createWikidataSample } from "./sample";
import type { WikidataAdapter } from "./types";

export type { WikidataAdapter, WikidataEntity, WikidataLang } from "./types";
export { WIKIDATA_LANGS } from "./types";

export function getWikidataAdapter(opts: { sample?: boolean } = {}): WikidataAdapter {
  if (opts.sample || process.env.REGULATION_WIKIDATA_OFF?.trim() === "true") return createWikidataSample();
  return createWikidataReal();
}
