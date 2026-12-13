// 실제 구현: 일본 e-Gov 법령검색 API v2 키워드 검색(법령 본문 전문 검색).
// 공식 명세: https://laws.e-gov.go.jp/api/2/swagger-ui/lawapi-v2.yaml  GET /api/2/keyword
//   keyword(필수), limit(sentences 위치 수 합의 상한), sentences_limit, sentence_text_size, order(예: -revision_info.amendment_promulgate_date),
//   response_format=json. 응답: {total_count, sentence_count, next_offset, items:[{law_info, revision_info, sentences}]}
// robots.txt 가 따로 없다(주소가 화면을 돌려줌). 인증키 없음.
// 문서 번호 = law_info.law_id(같은 법령이 개정돼도 새 문서로 보지 않는다), 발행일 = 최근 개정 공포일(없으면 공포일).
// 결과가 0건이면 HTTP 404 + {"code":"404001","message":"取得結果が０件です。"}(2026-12-02 실제 응답)라 0건으로 본다. 다른 404는 오류.
// 시행일 = revision_info.amendment_enforcement_date(검색 응답에 들어 있음, 2026-12-02 확인: 輸出貿易管理令 공포 2026-10-09 → 시행 2026-10-16).
//   기존 줄 채우기는 법령 목록 API GET /api/2/laws?law_id=<id> 의 laws[0].revision_info 같은 칸(fetchEffective).
// 쪽 넘기기: limit=100, 응답의 next_offset 을 offset 으로 다시 묻는다. 개정 공포일 최신 순이라 since 보다 이른 날짜가 나오면 멈춘다.
// 부분 일치 빼기(2026-12-03 담당자 결정): 본문 검색이라 "グリセリン"이 "ニトログリセリン"에, "リン酸"이 "ステアリン酸"에도 걸린다.
//   응답의 문장 조각(sentences, 최대 3개·40자)에서 검색어가 나온 자리마다 바로 앞 글자를 보고, 모든 자리가 가타카나(・ 빼고)이면
//   그 품목에는 부분 일치뿐이라 보고 그 품목 결과에서 뺀다. 조각에 검색어가 안 보이면(판단할 수 없음) 남긴다.
//   그래서 걸린 품목이 모두 부분 일치인 문서만 빠지고, 진짜 일치가 하나라도 있으면 그 품목으로 남는다.
//   2026-12-03 올해 이력 조회: 46건 중 6건이 모두 부분 일치.
//   (2026-12-08, 70단계) 앞 글자가 한자 酸·化 이면 다른 물질 이름의 일부로 본다("硝酸尿素" 질산요소, "塩化…").
//   그 밖의 한자(充塡·精製·粗·工業用·食品添加物 같은 꾸밈말)가 앞에 붙은 것은 우리 품목으로 건다("充塡グリセリン").
//   뒤에 다른 물질을 만드는 말(脂肪酸·エステル·樹脂)이 바로 붙어도 부분 일치("グリセリン脂肪酸エステル").
//   "尿素水溶液"처럼 품목 자체를 뜻하는 말은 그대로 남는다.

import { ymd, type PoliteClient } from "../common";
import type { OverseasDoc, OverseasSiteAdapter, SearchQuery } from "./types";

import { chemicalIn } from "../../../_lib/chemical-match";

const API = "https://laws.e-gov.go.jp/api/2/keyword";
const LAWS_API = "https://laws.e-gov.go.jp/api/2/laws";
const PAGE = 100;
/** 한 검색어에서 넘길 쪽 수 상한(2026-12-03: 검색어당 많아야 59건이라 1쪽) */
const MAX_PAGES = 10;
type Item = {
  law_info?: { law_id?: string; law_type?: string; promulgation_date?: string };
  revision_info?: { law_title?: string; amendment_promulgate_date?: string | null; amendment_enforcement_date?: string | null; law_type?: string };
  sentences?: { text?: string }[];
};

/** 가타카나(長音 ー 포함, 中黒 ・ 제외) 또는 한자 酸·化(70단계): 검색어 앞에 바로 붙으면 다른 물질 이름의 일부. 다른 한자(꾸밈말)는 아님 */
const KATAKANA = /[ァ-ヺー-ヿ酸化]/;
/** 검색어 바로 뒤에 붙으면 다른 물질 이름(70단계) */
const OTHER_SUBSTANCE_AFTER = /^(脂肪酸|エステル|樹脂)/;

/** 문장 조각에서 검색어가 나온 자리마다 바로 앞이 가타카나·酸·化이거나 바로 뒤가 다른 물질 말이면 부분 일치. 한 자리라도 아니면 진짜 일치. 조각에 검색어가 없으면 null(판단 못 함). */
export function onlyPartialMatch(texts: string[], term: string): boolean | null {
  let seen = 0;
  for (const raw of texts) {
    const t = raw.replace(/<[^>]+>/g, "");
    for (let i = t.indexOf(term); i >= 0; i = t.indexOf(term, i + 1)) {
      seen += 1;
      if (KATAKANA.test(t[i - 1] ?? "") || OTHER_SUBSTANCE_AFTER.test(t.slice(i + term.length))) continue;
      // 다른 위치의 독립 명칭 때문에 이 위치의 유도체까지 통과하지 않도록 한 번에 한 자리만 대조한다.
      const left = t.slice(Math.max(0,i - 12),i).split(term).at(-1) ?? "";
      const right = t.slice(i + term.length, i + term.length + 55).split(term)[0];
      if (chemicalIn(left + term + right, term)) return false;
    }
  }
  return seen ? true : null;
}

export function createJpEgovReal(): OverseasSiteAdapter {
  return {
    source: "jp-egov",
    mode: "real",
    async search(client: PoliteClient, q: SearchQuery, since: string): Promise<OverseasDoc[]> {
      const docs = new Map<string, OverseasDoc>();
      for (const term of q.terms) {
        let offset = 0;
        for (let page = 0; page < MAX_PAGES; page++) {
          const url = `${API}?${new URLSearchParams({
            keyword: term,
            limit: String(PAGE),
            offset: String(offset),
            sentences_limit: "3",
            sentence_text_size: "40",
            order: "-revision_info.amendment_promulgate_date",
            response_format: "json",
          })}`;
          const res = await client.fetch(url, { headers: { Accept: "application/json" } }, [404]);
          const j = (await res.json()) as { items?: Item[]; code?: string; next_offset?: number | null };
          if (res.status === 404) {
            if (j.code === "404001") break; // 0건
            throw new Error(`HTTP 404 (${String(j.code ?? "")})`);
          }
          if (!Array.isArray(j.items)) throw new Error("응답 모양이 다릅니다(items 없음)");
          let older = false;
          for (const it of j.items) {
            const published = it.revision_info?.amendment_promulgate_date ?? it.law_info?.promulgation_date ?? null;
            if (!published) continue; // 날짜 없음: 올해인지 알 수 없어 넣지 않는다(추측하지 않음)
            if (published < since) {
              older = true;
              continue;
            }
            const id = it.law_info?.law_id;
            const title = it.revision_info?.law_title;
            if (!id || !title || docs.has(id)) continue;
            if (onlyPartialMatch((it.sentences ?? []).map((x) => String(x.text ?? "")), term) === true) continue; // 부분 일치뿐
            docs.set(id, {
              docKey: id,
              title,
              docType: it.revision_info?.law_type ?? it.law_info?.law_type ?? "",
              issuer: "",
              publishedOn: published,
              effectiveOn: ymd(it.revision_info?.amendment_enforcement_date),
              url: `https://laws.e-gov.go.jp/law/${id}`,
            });
          }
          if (older || j.next_offset == null || j.items.length === 0) break;
          offset = j.next_offset;
        }
      }
      return [...docs.values()];
    },
    async fetchEffective(client: PoliteClient, doc: { docKey: string }): Promise<string | null> {
      const res = await client.fetch(`${LAWS_API}?${new URLSearchParams({ law_id: doc.docKey, response_format: "json" })}`, { headers: { Accept: "application/json" } });
      const j = (await res.json()) as { laws?: { revision_info?: { amendment_enforcement_date?: string | null } }[] };
      return ymd(j.laws?.[0]?.revision_info?.amendment_enforcement_date);
    },
  };
}
