// 실제 구현: 유럽연합 집행위원회 Access2Markets(trade.ec.europa.eu/access-to-markets) 화면이 스스로 부르는 JSON 주소(2026-12-05, 44단계).
// **공식 문서가 있는 API 가 아니다.** 예고 없이 바뀔 수 있다 → 바뀌면 실패가 쌓여 "3일 연속 실패" 알림으로 안다.
// - robots.txt(2026-12-05): User-agent * 는 /wp-login.php 와 /access-to-markets/*/search? 만 막음 → /access-to-markets/api/… 허용.
//   화면(HTML)과 /search? 주소는 부르지 않는다.
// - 이용 조건: 집행위 공통 Legal notice(ec.europa.eu/info/legal-notice_en) CC BY 4.0(출처 표시·바꾼 점 표시).
// - 주소: …/api/lastupdate/tariffs/{원산지}/{도착국}/{HS} → {"timestamp":…,"dateFormatted":"04 December 2026"}.
//   품목·원산지를 바꿔도 같은 값(2026-12-05 4번 확인) → 자료 전체의 갱신 시각으로 본다.
//   …/api/tariffs/get/{HS}/{원산지}/{도착국}?lang=EN → [{description, code, measures:[…]}]. 도착국 DE·FR·NL 응답이 같아 DE 하나만 본다(EU 공통).
// - 고르기: 1xx(일반 관세·특혜·할당·관세 중지·보충 단위·소액 화물 관세)는 뺀다. 남는 것은 반덤핑·상계(55x)·추가 관세·세이프가드(69x)·
//   수입 금지·제한·감시(2xx·4xx·7xx) 등. 695 추가 관세는 각주가 다른 나라(예: 러시아·벨라루스)만 가리키고 우리 원산지를 가리키지 않으면 뺀다.
// - 묶기: 같은 조치(번호 + 근거 규정 + 세분 품목 설명)의 회사별 줄(추가 코드, A999 "Other" 빼고)은 한 줄로. 회사 세율 = 조건 중 서류를 내는 조건의 세율.
// - 403·429·503 이거나 JSON 이 아닌 응답(사람 확인 화면일 수 있음)이면 SiteStopError 로 이 사이트만 멈춘다(다시 시도·우회 없음).
// - CELEX 확인(근거 규정 원문 링크용): EU 출판국 CELLAR 자원 주소 HEAD(checkCelex). 2xx·3xx 있음 / 404 없음 / 그 밖 확인 못 함(다음 날 다시).

import { SiteStopError, type CelexCheck, type EuMeasure, type OverseasSiteAdapter, type PoliteClient } from "../common";

const A2M_API = "https://trade.ec.europa.eu/access-to-markets/api";
export const A2M_DEST = "DE";
const STOP_STATUS = [403, 429, 503];
/** CELEX 확인: EU 출판국 CELLAR 자원 주소(2026-12-05: 32023R0752 → 303, 없는 번호 → 404) */
const CELEX_RESOURCE = "https://publications.europa.eu/resource/celex/";
/** 상태 번호를 모두 응답으로 받는다(PoliteClient 가 5xx 를 다시 시도하지 않고 바로 돌려주게) */
const ALL_STATUS = Array.from({ length: 500 }, (_, i) => i + 100);

type RawCondition = { certificateType?: string | null; tariffFormula?: string | null };
type RawMeasure = {
  type?: string;
  measureType?: string;
  origin?: string;
  regulationId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  additionalCodeId?: string | null;
  additionalCodeText?: string | null;
  tariffFormula?: string | null;
  footnotes?: { text?: string | null }[] | null;
  conditions?: RawCondition[] | null;
};
type RawBlock = { description?: string | null; measures?: RawMeasure[] | null };

/** 원산지 ISO2 → 각주에서 그 나라를 가리키는 영어 이름 */
const ORIGIN_NAMES: Record<string, string[]> = { CN: ["China"], IN: ["India"], VN: ["Viet Nam", "Vietnam"] };
/** 각주에 나오면 "특정 나라만" 가리키는 것으로 보는 이름들 */
const COUNTRY_WORDS = ["Russian Federation", "Russia", "Belarus", "China", "India", "Viet Nam", "Vietnam", "United States", "Türkiye", "Turkey", "Ukraine", "Iran", "Korea"];

async function getJson(client: PoliteClient, url: string): Promise<unknown> {
  const res = await client.fetch(url, { headers: { Accept: "application/json" } }, STOP_STATUS);
  if (STOP_STATUS.includes(res.status)) throw new SiteStopError(`Access2Markets 가 요청을 막음(HTTP ${res.status})`);
  const text = await res.text();
  const t = text.trim();
  if (!(t.startsWith("[") || t.startsWith("{"))) throw new SiteStopError("Access2Markets 응답이 JSON 이 아님(사람 확인 화면일 수 있음)");
  return JSON.parse(t);
}

/** dd/mm/yyyy → YYYY-MM-DD. 01/01/3000(끝 없음)·빈 값은 null */
export function a2mDate(v: string | null | undefined): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((v ?? "").trim());
  if (!m || m[3] === "3000") return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

const plain = (s: string | null | undefined) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** 695 추가 관세: 각주가 다른 나라만 가리키면 true(뺀다) */
function onlyOtherCountries(m: RawMeasure, origin: string): boolean {
  const text = (m.footnotes ?? []).map((f) => plain(f.text)).join(" ");
  const named = COUNTRY_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, "i").test(text));
  if (named.length === 0) return false;
  return !(ORIGIN_NAMES[origin] ?? []).some((n) => named.includes(n) || new RegExp(`\\b${n}\\b`, "i").test(text));
}

/** 일반 관세가 아닌 조치인지(1xx 는 일반 관세·특혜·할당·중지·단위) */
export function isTradeMeasure(m: RawMeasure, origin: string): boolean {
  const code = String(m.measureType ?? "");
  if (/^1\d\d$/.test(code)) return false;
  if (/additional dut/i.test(m.type ?? "") && onlyOtherCountries(m, origin)) return false;
  return true;
}

const pct = (v: string) => {
  const m = /^\s*([\d.]+)\s*%\s*$/.exec(v);
  return m ? Number(m[1]) : null;
};

/** 회사 세율들 → "5.60%~27.10%"(퍼센트면 범위, 아니면 다른 값만 " / ") */
export function rateRange(rates: string[]): string {
  const uniq = [...new Set(rates.filter(Boolean))];
  if (uniq.length <= 1) return uniq[0] ?? "";
  const nums = uniq.map(pct);
  if (nums.every((n) => n !== null)) {
    const sorted = uniq.map((r, i) => ({ r, n: nums[i]! })).sort((a, b) => a.n - b.n);
    return `${sorted[0].r}~${sorted[sorted.length - 1].r}`;
  }
  return uniq.join(" / ");
}

/** 응답 한 HS6 × 원산지 → 고른·묶은 조치들 */
export function pickMeasures(blocks: RawBlock[], hs6: string, origin: string): EuMeasure[] {
  const groups = new Map<string, { base: EuMeasure; main: string[]; companies: string[] }>();
  for (const b of blocks) {
    const goodsDesc = plain(b.description);
    for (const m of b.measures ?? []) {
      if (!isTradeMeasure(m, origin)) continue;
      const key = [m.measureType, m.regulationId ?? "", goodsDesc].join("|");
      const g =
        groups.get(key) ??
        {
          base: {
            hs6,
            origin,
            measureType: String(m.measureType ?? ""),
            measureName: plain(m.type),
            measureOrigin: plain(m.origin),
            goodsDesc,
            regulationId: String(m.regulationId ?? ""),
            rate: "",
            companyRates: "",
            companyCount: 0,
            startOn: a2mDate(m.startDate),
            endOn: a2mDate(m.endDate),
          },
          main: [],
          companies: [],
        };
      const addId = String(m.additionalCodeId ?? "").trim();
      const isCompany = addId !== "" && addId !== "A999" && !/^other$/i.test(plain(m.additionalCodeText));
      if (isCompany) {
        const withDoc = (m.conditions ?? []).find((c) => c.certificateType && c.tariffFormula);
        g.companies.push((m.tariffFormula ?? withDoc?.tariffFormula ?? "").trim());
      } else {
        g.main.push((m.tariffFormula ?? "").trim());
      }
      // 같은 조치의 시작일은 가장 이른 날, 끝일은 가장 늦은 날(줄마다 같은 것이 보통)
      const s = a2mDate(m.startDate);
      if (s && (!g.base.startOn || s < g.base.startOn)) g.base.startOn = s;
      groups.set(key, g);
    }
  }
  return [...groups.values()].map((g) => ({
    ...g.base,
    rate: [...new Set(g.main.filter(Boolean))].join(" / "),
    companyRates: rateRange(g.companies),
    companyCount: g.companies.length,
  }));
}

export function createEuA2mReal(): OverseasSiteAdapter {
  return {
    source: "eu-a2m",
    mode: "real",
    async measuresLastUpdate(client) {
      const j = (await getJson(client, `${A2M_API}/lastupdate/tariffs/CN/${A2M_DEST}/281512?lang=EN`)) as { timestamp?: number };
      if (typeof j.timestamp !== "number") throw new Error("Access2Markets 갱신 시각(timestamp)이 없음");
      return String(j.timestamp);
    },
    async fetchMeasures(client, hs6, origin) {
      if (!/^\d{6}$/.test(hs6) || !/^[A-Z]{2}$/.test(origin)) throw new Error(`HS6·원산지 형식이 아닙니다: ${hs6} ${origin}`);
      const j = await getJson(client, `${A2M_API}/tariffs/get/${hs6}/${origin}/${A2M_DEST}?lang=EN`);
      if (!Array.isArray(j)) throw new Error("Access2Markets 관세 응답이 목록이 아님");
      return pickMeasures(j as RawBlock[], hs6, origin);
    },
    async checkCelex(client, celexList) {
      // EU 출판국 CELLAR 자원 주소(publications.europa.eu/resource/celex/<번호>)에 HEAD 1번씩(리다이렉트는 따라가지 않음).
      // 2xx·3xx = 있음(있는 번호는 303 으로 CELLAR 문서에 연결), 404 = 없음, 그 밖(5xx·시간 초과 등) = 확인 못 함 → 다음 날 다시.
      // SPARQL 창구는 2026-12-05 가장 가벼운 질의에도 504 라 쓰지 않는다. robots.txt(User-agent *)는 /resource 를 막지 않는다.
      const out: CelexCheck = { found: new Set(), missing: [], unknown: [] };
      for (const celex of [...new Set(celexList.filter((c) => /^3\d{4}[RLD]\d{4}$/.test(c)))]) {
        try {
          // 모든 상태 번호를 응답으로 받아(acceptStatus) 여기서 나눈다. 403·429 는 막힌 것으로 보고 이 사이트를 멈춘다.
          const res = await client.fetch(`${CELEX_RESOURCE}${celex}`, { method: "HEAD", redirect: "manual" }, ALL_STATUS);
          if (res.status === 403 || res.status === 429) throw new SiteStopError(`EU 출판국이 요청을 막음(HTTP ${res.status})`);
          if (res.status >= 200 && res.status < 400) out.found.add(celex);
          else if (res.status === 404) out.missing.push(celex);
          else out.unknown.push(`${celex}: HTTP ${res.status}`);
        } catch (e) {
          if (e instanceof SiteStopError) throw e;
          out.unknown.push(`${celex}: ${(e instanceof Error ? e.message : String(e)).slice(0, 80)}`);
        }
      }
      return out;
    },
  };
}
