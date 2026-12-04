// 실제 구현: 공공데이터포털 "대한무역투자진흥공사_중국 글로벌 이슈 모니터링 정보"(15146888, 2026-12-04 32단계).
// 주소 https://apis.data.go.kr/B410001/chinaGlobalIssueMonitoring/getChinaGlobalIssueMonitoring (키 serviceKey, type=json).
// - 무역관(search3)은 명세에 필수지만 없어도 전체가 온다(2026-12-04 시험). 무역관 칸이 빈 글(19건)도 받으려고 지정하지 않는다.
// - 공개일(othbcDt) 최신순. 매일은 numOfRows=20 한 번, 올해 이력(since 가 60일보다 이전)은 100건씩 끝까지(2026-12-04 전체 86건).
// - 문서 번호 = nttSn, 제목 = nttSj, 요약 = smmarCn(원문 그대로, HTML 글자만 풂), 공포일 칸 = 공개일, 원문 링크 = fileLink(첨부 보고서 내려받기).
//   KOTRA 누리집(dream.kotra.or.kr)은 robots.txt 전체 금지라 열지 않는다(링크는 API 가 준 값만 쓴다).
// - 응답이 JSON 이 아니거나 resultCode 가 "00" 이 아니면(키 오류 등) 이 사이트만 실패로 남긴다. 키 값은 오류 글에 넣지 않는다.

import { decodeHtml, seoulDaysAgo, type PoliteClient } from "../common";
import { KOTRA_DOC_TYPE, type OverseasDoc, type OverseasSiteAdapter } from "./types";

const API = "https://apis.data.go.kr/B410001/chinaGlobalIssueMonitoring/getChinaGlobalIssueMonitoring";
const DAILY_ROWS = 20;
const HISTORY_ROWS = 100;
const HISTORY_MAX_PAGES = 5;

/** decodeHtml 에 없는 이름 글자(요약에 나옴: &middot; &lsquo; &rsquo; &rarr; 등) */
const NAMED: Record<string, string> = {
  middot: "·", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", rarr: "→", larr: "←", hellip: "…", ndash: "–", mdash: "—", bull: "•", times: "×", sim: "∼",
};

/** HTML 글자만 풀고(태그 없음) 원문 그대로. 줄바꿈은 남기고 줄 안 공백만 하나로 */
export function kotraText(s: unknown): string {
  const raw = String(s ?? "").replace(/&([a-z]+);/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
  return decodeHtml(raw)
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

type Item = { nttSn?: string; nttSj?: string; smmarCn?: string; othbcDt?: string; kbc?: string; fileLink?: string };

export function parseKotra(json: unknown): { docs: OverseasDoc[]; total: number } {
  const res = (json as { response?: { header?: { resultCode?: string; resultMsg?: string }; body?: { totalCnt?: string; itemList?: { item?: Item | Item[] } } } })
    ?.response;
  const code = res?.header?.resultCode;
  if (code !== "00") throw new Error(`KOTRA API 오류 ${code ?? "-"}: ${String(res?.header?.resultMsg ?? "응답 모양이 다름").slice(0, 100)}`);
  const raw = res?.body?.itemList?.item;
  const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const docs: OverseasDoc[] = [];
  for (const it of items) {
    const key = String(it.nttSn ?? "").trim();
    const title = kotraText(it.nttSj).replace(/\n/g, " ");
    if (!key || !title) continue;
    const day = String(it.othbcDt ?? "").slice(0, 10);
    const kbc = String(it.kbc ?? "").trim();
    const link = String(it.fileLink ?? "").trim();
    docs.push({
      docKey: key,
      title,
      docType: KOTRA_DOC_TYPE,
      issuer: kbc ? `KOTRA ${kbc}` : "KOTRA",
      publishedOn: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null,
      effectiveOn: null,
      url: /^https?:\/\//.test(link) ? link : "https://www.data.go.kr/data/15146888/openapi.do",
      summary: kotraText(it.smmarCn) || null,
    });
  }
  return { docs, total: Number(res?.body?.totalCnt ?? docs.length) || docs.length };
}

export function createKrKotraCnReal(key: string): OverseasSiteAdapter {
  return {
    source: "kr-kotra-cn",
    mode: "real",
    async listRecent(client: PoliteClient, since: string): Promise<OverseasDoc[]> {
      const history = since < seoulDaysAgo(60);
      const rows = history ? HISTORY_ROWS : DAILY_ROWS;
      const out: OverseasDoc[] = [];
      for (let page = 1; page <= (history ? HISTORY_MAX_PAGES : 1); page++) {
        const u = new URL(API);
        u.searchParams.set("serviceKey", key);
        u.searchParams.set("type", "json");
        u.searchParams.set("numOfRows", String(rows));
        u.searchParams.set("pageNo", String(page));
        const res = await client.fetch(u.href, { headers: { Accept: "application/json" } });
        const text = await res.text();
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          // 키 오류는 XML(SERVICE_KEY_IS_NOT_REGISTERED_ERROR 등)로 올 수 있다. 앞부분만(키는 응답에 없다)
          throw new Error(`KOTRA API 응답이 JSON 이 아님: ${text.replace(/\s+/g, " ").slice(0, 120)}`);
        }
        const { docs, total } = parseKotra(json);
        out.push(...docs);
        if (docs.length < rows || out.length >= total) break;
      }
      // 공개일이 since 이후인 글만(올해 이력은 since 를 2021-01-01 처럼 준다)
      return out.filter((d) => (d.publishedOn ?? "") >= since);
    },
  };
}
