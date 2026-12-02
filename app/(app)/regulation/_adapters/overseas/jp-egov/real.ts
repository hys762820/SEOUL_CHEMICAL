// 실제 구현: 일본 e-Gov 법령검색 API v2 키워드 검색(법령 본문 전문 검색).
// 공식 명세: https://laws.e-gov.go.jp/api/2/swagger-ui/lawapi-v2.yaml  GET /api/2/keyword
//   keyword(필수), limit(sentences 위치 수 합의 상한), sentences_limit, sentence_text_size, order(예: -revision_info.amendment_promulgate_date),
//   response_format=json. 응답: {total_count, sentence_count, next_offset, items:[{law_info, revision_info, sentences}]}
// robots.txt 가 따로 없다(주소가 화면을 돌려줌). 인증키 없음.
// 문서 번호 = law_info.law_id(같은 법령이 개정돼도 새 문서로 보지 않는다), 발행일 = 최근 개정 공포일(없으면 공포일).
// 결과가 0건이면 HTTP 404 + {"code":"404001","message":"取得結果が０件です。"}(2026-12-02 실제 응답)라 0건으로 본다. 다른 404는 오류.
// 시행일 = revision_info.amendment_enforcement_date(검색 응답에 들어 있음, 2026-12-02 확인: 輸出貿易管理令 공포 2026-10-09 → 시행 2026-10-16).
//   기존 줄 채우기는 법령 목록 API GET /api/2/laws?law_id=<id> 의 laws[0].revision_info 같은 칸(fetchEffective).
// 주의: 본문 부분 일치라 "グリセリン"은 "ニトログリセリン"에도 걸린다(2026-12-02 火薬類取締法).

import { PER_ITEM_LIMIT, ymd, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

const API = "https://laws.e-gov.go.jp/api/2/keyword";
const LAWS_API = "https://laws.e-gov.go.jp/api/2/laws";
type Item = {
  law_info?: { law_id?: string; law_type?: string; promulgation_date?: string };
  revision_info?: { law_title?: string; amendment_promulgate_date?: string | null; amendment_enforcement_date?: string | null; law_type?: string };
};

export function createJpEgovReal(): OverseasSiteAdapter {
  return {
    source: "jp-egov",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        const url = `${API}?${new URLSearchParams({
          keyword: term,
          limit: "20",
          sentences_limit: "1",
          sentence_text_size: "20",
          order: "-revision_info.amendment_promulgate_date",
          response_format: "json",
        })}`;
        const res = await client.fetch(url, { headers: { Accept: "application/json" } }, [404]);
        const j = (await res.json()) as { items?: Item[]; code?: string };
        if (res.status === 404) {
          if (j.code === "404001") continue; // 0건
          throw new Error(`HTTP 404 (${String(j.code ?? "")})`);
        }
        if (!Array.isArray(j.items)) throw new Error("응답 모양이 다릅니다(items 없음)");
        for (const it of j.items) {
          const id = it.law_info?.law_id;
          const title = it.revision_info?.law_title;
          if (!id || !title || docs.has(id)) continue;
          docs.set(id, {
            docKey: id,
            title,
            docType: it.revision_info?.law_type ?? it.law_info?.law_type ?? "",
            issuer: "",
            publishedOn: it.revision_info?.amendment_promulgate_date ?? it.law_info?.promulgation_date ?? null,
            effectiveOn: ymd(it.revision_info?.amendment_enforcement_date),
            url: `https://laws.e-gov.go.jp/law/${id}`,
          });
          if (docs.size >= PER_ITEM_LIMIT) break;
        }
      }
      return [...docs.values()].slice(0, PER_ITEM_LIMIT);
    },
    async fetchEffective(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      const res = await client.fetch(`${LAWS_API}?${new URLSearchParams({ law_id: doc.docKey, response_format: "json" })}`, { headers: { Accept: "application/json" } });
      const j = (await res.json()) as { laws?: { revision_info?: { amendment_enforcement_date?: string | null } }[] };
      return ymd(j.laws?.[0]?.revision_info?.amendment_enforcement_date);
    },
  };
}
