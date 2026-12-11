// 실제 구현: 대만 環境部化學物質管理署(www.cha.gov.tw)·環境部主管法規共用系統(oaout.moenv.gov.tw) (2026-12-10, 96단계).
// - 이용조건 「網站資料開放宣告」(cha /cp-75-61-609f2-1.html, 환경부 공통): CC BY 4.0, 상업 이용 가능, "使用時應註明出處", "僅得以原提供機關名義提供公眾使用".
// - robots.txt: 두 사이트 모두 파일 없음(302 로 첫 화면). 부르는 주소는 아래 목록·상세·검색 화면뿐. 다른 사이트(enews·관보·join)는 링크로만 쓰고 부르지 않는다.
// - 개방데이터(data.moenv.gov.tw) API 는 api_key 가 필요해 쓰지 않는다(새 키 없음, 담당자 결정).
// - 한 번에 하나, 요청 사이 2.5초. 403·412·429·503 이거나 사람 확인 화면이면 그날은 멈춘다(TwChaStopError, 우회하지 않음).

import { OVERSEAS_USER_AGENT, humanCheckReason, sleep } from "../common";
import {
  CHA_CONCERN_NEWS,
  CHA_FOOD_RISK,
  CHA_TOXIC_NEWS,
  OAOUT_CHEM_CATEGORY,
  OAOUT_DRAFTS,
  OAOUT_QUERY,
  OAOUT_RULES,
  hiddenFields,
  isChaDetail,
  isoToRoc7,
  parseChaDetail,
  parseChaNews,
  parseFoodRiskList,
  parseLawResult,
  parseOaoutList,
} from "./parse";
import type { TwChaAdapter } from "./types";

const GAP_MS = 2500;
const STOP = [403, 412, 429, 503];
const ALLOWED = [
  (u: URL) => u.hostname === "www.cha.gov.tw" && /^\/(lp-(91|492|338)-1|cp-\d+-[\w-]+)\.html$/.test(u.pathname),
  (u: URL) => u.hostname === "oaout.moenv.gov.tw" && /^\/law\/(index|LawQuery|LawResult)\.aspx$/i.test(u.pathname),
];

export class TwChaStopError extends Error {}

export function createTwChaReal(opts: { onPage?: (name: string, data: string) => void } = {}): TwChaAdapter {
  let calls = 0;
  let nextAt = 0;
  let stopped: string | null = null;
  const request = async (url: string, init: { form?: Record<string, string>; cookie?: string } = {}): Promise<{ html: string; res: Response }> => {
    const u = new URL(url);
    if (!ALLOWED.some((ok) => ok(u))) throw new Error(`화학물질관리서·환경부 법규 목록 밖 주소라 부르지 않음: ${u.hostname}${u.pathname}`);
    if (stopped) throw new TwChaStopError(stopped);
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    calls += 1;
    try {
      const res = await fetch(url, {
        method: init.form ? "POST" : "GET",
        headers: {
          "User-Agent": OVERSEAS_USER_AGENT,
          ...(init.form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
          ...(init.cookie ? { Cookie: init.cookie } : {}),
        },
        body: init.form ? new URLSearchParams(init.form) : undefined,
        redirect: init.form ? "manual" : "follow",
        signal: AbortSignal.timeout(60_000),
      });
      if (STOP.includes(res.status)) {
        stopped = `HTTP ${res.status}: ${u.hostname} 가 요청을 막음, 오늘은 멈춤`;
        throw new TwChaStopError(stopped);
      }
      if (!res.ok && !(init.form && res.status === 302)) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const human = humanCheckReason(html);
      if (human) {
        stopped = `${human}: ${u.hostname} 오늘은 멈춤`;
        throw new TwChaStopError(stopped);
      }
      return { html, res };
    } finally {
      nextAt = Date.now() + GAP_MS;
    }
  };
  const need = <T>(v: T | null, what: string): T => {
    if (v == null) throw new TwChaStopError(`${what} 모양이 아님(화면이 바뀌었을 수 있음)`);
    return v;
  };
  return {
    mode: "real",
    get calls() {
      return calls;
    },
    async rules() {
      const r = need(parseOaoutList((await request(OAOUT_RULES)).html), "환경부 실질 법규 목록");
      opts.onPage?.("rules.json", JSON.stringify(r));
      return r;
    },
    async drafts(page) {
      const r = need(parseOaoutList((await request(page > 1 ? `${OAOUT_DRAFTS}&page=${page}` : OAOUT_DRAFTS)).html), "환경부 초안 예고 목록");
      opts.onPage?.(`drafts-${page}.json`, JSON.stringify(r));
      return r;
    },
    async news(kind) {
      const r = need(parseChaNews((await request(kind === "toxic" ? CHA_TOXIC_NEWS : CHA_CONCERN_NEWS)).html), "화학물질관리서 소식 목록");
      opts.onPage?.(`news-${kind}.json`, JSON.stringify(r));
      return r;
    },
    async detail(url) {
      if (!isChaDetail(url)) return null;
      return parseChaDetail((await request(url)).html);
    },
    async foodRisk() {
      const r = need(parseFoodRiskList((await request(CHA_FOOD_RISK)).html), "57종 식품안전 우려 화학물질 목록");
      opts.onPage?.("food-risk.json", JSON.stringify(r));
      return r;
    },
    async lawSearch(from, to) {
      // 검색 화면을 거친 세션이 있어야 결과가 열린다(결과 주소를 바로 부르면 오류 화면 LR004)
      const g = await request(OAOUT_QUERY);
      const cookie = (g.res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
      const p = "ctl00$cp_content$";
      const post = await request(OAOUT_QUERY, {
        cookie,
        form: {
          ...hiddenFields(g.html),
          [`${p}cbCategoryID${OAOUT_CHEM_CATEGORY}`]: OAOUT_CHEM_CATEGORY,
          [`${p}hfldLawCategory`]: OAOUT_CHEM_CATEGORY,
          [`${p}chkLawTypes1`]: "1",
          [`${p}chkLawTypes3`]: "3",
          [`${p}chkLawTypes8`]: "8",
          [`${p}chkLawTypes2`]: "2",
          [`${p}txtKW`]: "",
          [`${p}chklawname`]: "on",
          [`${p}txtStartDate`]: isoToRoc7(from),
          [`${p}txtEndDate`]: isoToRoc7(to),
          [`${p}chklawnow`]: "on",
          [`${p}btnQuery`]: "查詢",
        },
      });
      const loc = post.res.headers.get("location");
      if (!loc) throw new TwChaStopError("법규 검색 결과 주소가 없음(화면이 바뀌었을 수 있음)");
      const ck = [cookie, ...(post.res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0])].filter(Boolean).join("; ");
      const r = need(parseLawResult((await request(new URL(loc, OAOUT_QUERY).toString(), { cookie: ck })).html), "법규 검색 결과");
      opts.onPage?.("law-search.json", JSON.stringify(r));
      return r;
    },
  };
}
