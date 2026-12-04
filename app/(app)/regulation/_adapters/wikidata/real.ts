// 실제 구현: Wikidata api.php(https://www.wikidata.org/w/api.php). 키 없음.
// Wikimedia 규칙(2026-12-02 기본 28종 조회 때와 같음):
// - User-Agent "regulation-monitor/1.0 (<팀 저장소 주소>)", 모든 요청에 maxlag=5.
// - 한 번에 하나씩, 요청 사이 1초(이 모듈 안 모든 어댑터가 같이 지킨다).
// - maxlag 오류·429 면 Retry-After(초, 없으면 5초)만큼 기다렸다가 다시(최대 2번). 그래도 안 되면 throw.
// 검색: action=query&list=search&srsearch=haswbstatement:P231=<CAS> → 항목 번호(Q…).
// 이름표: action=wbgetentities&ids=<Q|Q…>&props=labels|aliases&languages=en|zh-hans|zh-cn|zh|ja|vi|de|sv.

import { WIKIDATA_LANGS, type WikidataAdapter, type WikidataEntity, type WikidataLang } from "./types";

const API = "https://www.wikidata.org/w/api.php";
const USER_AGENT = "regulation-monitor/1.0 (https://github.com/hys762820/SEOUL_CHEMICAL)";
const GAP_MS = 1000;
const MAX_RETRY = 2;
const TIMEOUT_MS = 20_000;

let lastAt = 0; // 이 모듈의 마지막 요청 시각(어댑터가 여러 개여도 1초 간격)
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createWikidataReal(): WikidataAdapter {
  let calls = 0;

  async function get(params: Record<string, string>): Promise<Record<string, unknown>> {
    const url = new URL(API);
    for (const [k, v] of Object.entries({ ...params, format: "json", maxlag: "5" })) url.searchParams.set(k, v);
    for (let attempt = 0; ; attempt++) {
      const wait = lastAt + GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt = Date.now();
      calls += 1;
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const retryAfter = Math.min(60, Number(res.headers.get("retry-after")) || 5);
      if (res.status === 429) {
        if (attempt >= MAX_RETRY) throw new Error("Wikidata 요청이 너무 많다는 응답(429)");
        await sleep(retryAfter * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`Wikidata 응답 ${res.status}`);
      const body = (await res.json()) as Record<string, unknown>;
      const err = body.error as { code?: string; info?: string } | undefined;
      if (err?.code === "maxlag") {
        if (attempt >= MAX_RETRY) throw new Error("Wikidata 서버가 바빠 조회하지 못함(maxlag)");
        await sleep(retryAfter * 1000);
        continue;
      }
      if (err) throw new Error(`Wikidata 오류: ${err.code ?? ""} ${err.info ?? ""}`.trim());
      return body;
    }
  }

  return {
    source: "real",
    get calls() {
      return calls;
    },
    async findByCas(cas: string): Promise<string[]> {
      if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) throw new Error(`CAS 번호 형식이 아님: ${cas}`);
      const body = await get({ action: "query", list: "search", srsearch: `haswbstatement:P231=${cas}`, srlimit: "10", srprop: "" });
      const hits = ((body.query as { search?: { title?: string }[] } | undefined)?.search ?? []).map((h) => String(h.title ?? ""));
      return hits.filter((q) => /^Q\d+$/.test(q));
    },
    async getEntities(qids: string[]): Promise<WikidataEntity[]> {
      const ids = qids.filter((q) => /^Q\d+$/.test(q));
      if (ids.length === 0) return [];
      if (ids.length > 50) throw new Error("항목은 한 번에 50개까지");
      const body = await get({ action: "wbgetentities", ids: ids.join("|"), props: "labels|aliases", languages: WIKIDATA_LANGS.join("|") });
      const entities = (body.entities ?? {}) as Record<string, { labels?: Record<string, { value?: string }>; aliases?: Record<string, { value?: string }[]> }>;
      return ids.map((qid) => {
        const e = entities[qid] ?? {};
        const labels: WikidataEntity["labels"] = {};
        const aliases: WikidataEntity["aliases"] = {};
        for (const lang of WIKIDATA_LANGS) {
          const v = e.labels?.[lang]?.value?.trim();
          if (v) labels[lang as WikidataLang] = v;
          const a = (e.aliases?.[lang] ?? []).map((x) => String(x.value ?? "").trim()).filter(Boolean);
          if (a.length) aliases[lang as WikidataLang] = a;
        }
        return { qid, labels, aliases };
      });
    },
  };
}
