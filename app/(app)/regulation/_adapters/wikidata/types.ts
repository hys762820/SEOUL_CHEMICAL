// Wikidata(위키데이터) 어댑터 모양. 품목 외국어 이름(해외 규제 검색어)을 CAS 번호로 찾는 데만 쓴다(2026-12-04, 23단계).
// 키가 필요 없다. 이름표 라이선스 CC0.

/** 이름표를 받는 언어(중국어는 zh-hans → zh-cn → zh 순으로 있는 것을 쓴다) */
export const WIKIDATA_LANGS = ["en", "zh-hans", "zh-cn", "zh", "ja", "vi", "de", "sv"] as const;
export type WikidataLang = (typeof WIKIDATA_LANGS)[number];

/** 항목 하나의 이름표(언어 → 이름)와 별칭(언어 → 이름들) */
export type WikidataEntity = {
  qid: string;
  labels: Partial<Record<WikidataLang, string>>;
  aliases: Partial<Record<WikidataLang, string[]>>;
};

export interface WikidataAdapter {
  readonly source: "real" | "sample";
  /** 지금까지 보낸 요청 수(다시 시도 포함) */
  readonly calls: number;
  /** CAS 번호(속성 P231)를 가진 항목 번호 전부. 0개·2개 이상이면 부르는 쪽이 이름을 비운다. 요청 1번 */
  findByCas(cas: string): Promise<string[]>;
  /** 항목들의 이름표·별칭(50개까지 한 번에). 요청 1번 */
  getEntities(qids: string[]): Promise<WikidataEntity[]>;
}
