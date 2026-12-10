// 실제 구현: 인도 표준국(Bureau of Indian Standards) 표 2개(2026-12-09, 86단계). 하루 2번 요청.
// - Scheme-I 의무 인증 제품 표 SCHEME1_URL(약 1.7MB, 2026-12-09 12.7초) + Upcoming QCOs 표 UPCOMING_URL(약 0.46MB, 2초). 쪽 넘김 없음.
// - ?lang=en 을 붙인다(없으면 ?lang=hi 힌디어 화면으로 302).
// - robots.txt(2026-12-09 우리 UA): /wp-admin/ 만 막음. 두 표 주소는 허용.
// - 이용조건(Copyright Policy, 2026-12-09): "Material featured on the BIS website may be reproduced free of cost. However, the material has to be
//   reproduced accurately and should not be used in a derogatory manner or in a misleading context. Wherever the material is being published or
//   issued to others, the source must be prominently acknowledged. …" → 정확히 옮기고 출처를 밝힌다. 제목·번호·날짜·링크만 쓴다.
//   Terms & Conditions: "should not be construed as a statement of law or used for any legal purposes" → 화면 출처 줄에 "법 해석 자료가 아님".
// - S.O. 원문 PDF 는 받지 않는다(표 화면만).
// - 문서 하나 = 명령 하나(parse.ts ordersOf). 연도와 상관없이 표 전부를 돌려준다(since 를 쓰지 않음, SiteInfo.allYears). 우리 품목에 걸린 줄만 저장된다.
//   doc_type = "S.O. 5309(E) · Withdrawal"(번호 · 종류 원문, 번호가 없으면 "-"), summary = "IS 6100:1984 · 제품 이름"(상세 IS 번호·제품 칸, 품목 맞추기에도 씀),
//   url = 그 표 화면. Upcoming 줄은 종류 "Upcoming"(시행 예정), 시행일 = Enforcement date, version_label = "시행 YYYY-MM-DD"(바뀌면 새 줄처럼 다시 보인다).
//   공포일: Scheme-I = S.O. 날짜, Upcoming = 같은 IS 번호의 가장 늦은 품질관리명령 날짜(없으면 비움).
//   Scheme-I 품질관리명령 중 Upcoming 표에 같은 IS 번호가 있으면 그 명령(가장 늦은 것)의 시행일도 채운다.

import { SiteStopError, type PoliteClient } from "../common";
import { isKey, ordersOf, parseScheme1, parseUpcoming, type BisOrder } from "./parse";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

export const BIS_SCHEME1_URL = "https://www.bis.gov.in/product-certification/products-under-compulsory-certification/scheme-1/?lang=en";
export const BIS_UPCOMING_URL = "https://www.bis.gov.in/upcoming-qcos-notified-and-due-for-implementation/?lang=en";
const ISSUER = "Bureau of Indian Standards";

/** 명령 이름·문서 번호가 없을 때 docKey 에 쓰는 짧은 열쇠 */
const shortKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);

/** 명령 하나의 docKey: "scheme1|IS6100|SO5309E"(번호가 없으면 날짜, 날짜도 없으면 이름) */
export function scheme1Key(o: Pick<BisOrder, "isNo" | "soNo" | "date" | "title">): string {
  const so = o.soNo ? o.soNo.replace(/[^A-Za-z0-9]/g, "").toUpperCase() : null;
  return `scheme1|${isKey(o.isNo)}|${so ?? o.date ?? shortKey(o.title)}`;
}

/** 두 화면 HTML → 문서. 표를 못 찾으면 SiteStopError(사람 확인 화면일 수 있음) */
export function bisDocs(scheme1Html: string, upcomingHtml: string | null): OverseasDoc[] {
  const rows = parseScheme1(scheme1Html);
  if (!rows) throw new SiteStopError("인도 표준국 Scheme-I 표가 없는 화면(사람 확인 화면일 수 있음): 이 사이트만 멈춤");
  const orders = rows.flatMap(ordersOf);
  const upcoming = upcomingHtml == null ? [] : parseUpcoming(upcomingHtml);
  if (upcoming == null) throw new SiteStopError("인도 표준국 Upcoming QCO 표가 없는 화면(사람 확인 화면일 수 있음): 이 사이트만 멈춤");
  const enforceBy = new Map(upcoming.filter((u) => u.enforcement).map((u) => [isKey(u.isNo), u.enforcement!]));
  // IS 번호마다 가장 늦은 품질관리명령(시행일·Upcoming 공포일을 붙일 곳)
  const lastQco = new Map<string, BisOrder>();
  for (const o of orders) {
    if (o.kind !== "Quality Control Order" || !o.date) continue;
    const k = isKey(o.isNo);
    const cur = lastQco.get(k);
    if (!cur || (cur.date ?? "") < o.date) lastQco.set(k, o);
  }
  const out = new Map<string, OverseasDoc>();
  for (const o of orders) {
    const key = scheme1Key(o);
    if (out.has(key)) continue;
    const k = isKey(o.isNo);
    const effective = lastQco.get(k) === o ? (enforceBy.get(k) ?? null) : null;
    out.set(key, {
      docKey: key,
      title: o.title,
      docType: `${o.soNo ?? "-"} · ${o.kind}`,
      issuer: ISSUER,
      publishedOn: o.date,
      effectiveOn: effective,
      url: BIS_SCHEME1_URL,
      summary: `${o.isNo} · ${o.product}`,
    });
  }
  for (const u of upcoming) {
    const k = isKey(u.isNo);
    const key = `upcoming|${k}|${shortKey(u.product)}`;
    if (out.has(key)) continue;
    out.set(key, {
      docKey: key,
      // 제목에 날짜를 넣지 않는다(시행일이 바뀌어도 제목은 고치지 않아 옛 날짜가 남지 않게). 날짜는 시행일 칸
      title: `${u.product} (${u.isNo})`,
      docType: `- · Upcoming`,
      issuer: u.ministry || ISSUER,
      publishedOn: lastQco.get(k)?.date ?? null,
      effectiveOn: u.enforcement,
      versionLabel: u.enforcement ? `시행 ${u.enforcement}` : null,
      url: BIS_UPCOMING_URL,
      summary: `${u.isNo} · ${u.product}`,
    });
  }
  return [...out.values()];
}

/**
 * 시행 예정 줄의 시행일이 지난번(version_label "시행 YYYY-MM-DD")과 달라졌을 때(매일 확인의 "새 개정", 86단계):
 * 늦춰졌으면 종류 "시행일 연기", 앞당겨졌거나 비교할 날짜가 없으면 "시행일 변경"(연기라고 하지 않음). 이전 시행일은 effective_source 에 "이전 시행일 YYYY-MM-DD".
 * 같은 날짜면 null(아무것도 바꾸지 않음)
 */
export function markEnforcementChange(doc: OverseasDoc, oldLabel: string | null): "later" | "earlier" | "other" | null {
  const before = /(\d{4}-\d{2}-\d{2})/.exec(oldLabel ?? "")?.[1] ?? null;
  const after = doc.effectiveOn ?? null;
  if (before === after) return null;
  const how = before && after ? (after > before ? "later" : "earlier") : "other";
  doc.docType = `- · ${how === "later" ? "Extension of enforcement date" : "Enforcement date changed"}`;
  doc.effectiveSource = before ? `이전 시행일 ${before}` : null;
  return how;
}

/** 시행 예정 줄인지(docKey) */
export const isBisUpcomingKey = (docKey: string) => docKey.startsWith("upcoming|");

export function createInBisReal(): OverseasSiteAdapter {
  return {
    source: "in-bis",
    mode: "real",
    async listRecent(client: PoliteClient): Promise<OverseasDoc[]> {
      const get = async (url: string, what: string) => {
        const res = await client.fetch(url, { headers: { Accept: "text/html" } }, [403, 412, 429, 503]);
        if ([403, 412, 429, 503].includes(res.status)) throw new SiteStopError(`인도 표준국 ${what} HTTP ${res.status}: 이 사이트만 멈춤`);
        return res.text();
      };
      const scheme1 = await get(BIS_SCHEME1_URL, "Scheme-I 표");
      const upcoming = await get(BIS_UPCOMING_URL, "Upcoming QCO 표");
      return bisDocs(scheme1, upcoming);
    },
  };
}
