// 실제 구현: 식약처 수입식품정보마루(https://impfood.mfds.go.kr) 목록·상세 화면(2026-12-09, 78단계 확인). 키 없음.
//   통관단계 검사지시  목록 /CFCII02F01/getCntntsList?page=&limit=&cntntsView=list&searchCondition=(all|sj|ctnt)&searchInpText=
//                      줄: <a href="javascript:fnCntntsDetail('674931')">제목</a> · <dd>본문 앞부분</dd> · <span class="reg_date">YYYY-MM-DD</span>
//                      상세 /CFCII02F02/getCntntsDetail?cntntsSn=  (board_body 안 "○ 품 목 : …", "○ 검사대상 : …", "○ 해외제조회사 : …(독일)" 같은 줄)
//   수입금지제품       목록 /CFCII03F01/getCntntsList (검색 값은 검사지시와 같음), 상세 /CFCII03F02/getCntntsDetail?cntntsSn= ("O 대상국가 : …", "O 대상품목 : …")
//   수입식품 부적합    목록 /CFCEE01F01?page=&limit=&srchClassCd=5(식품첨가물)&searchCondition=pdNm&searchInpText=
//                      카드: 제품한글명 · 품목명 · 제조국가 · 제조/수출회사 · 위반내역 · 처리기관 · 부적합일자 · 줄 번호 id="2026…". 상세 화면 없음.
//   주의: searchCondition 을 빼고 검색어만 넣으면 검색이 안 되고 전체가 나온다.
//   robots.txt 없음(404). 저작권: 식약처 공공저작물(저작권법 24조의2) 허락 없이 이용, 출처 표시.
// User-Agent regulation-monitor/1.0, 한 번에 하나, 요청 사이 2.2초. 403·412·429·503 이나 사람 확인 화면이면 멈춘다(ImpfoodStopError, 우회하지 않음).

import { ImpfoodStopError } from "./types";
import type { ImpfoodAdapter, ImpfoodBoard, ImpfoodDetail, ImpfoodListQuery, ImpfoodPost } from "./types";

const UA = "regulation-monitor/1.0";
const GAP_MS = 2200;
const HOST = "https://impfood.mfds.go.kr";
const SCREEN: Record<"order" | "ban", { list: string; detail: string }> = {
  order: { list: "/CFCII02F01/getCntntsList", detail: "/CFCII02F02/getCntntsDetail" },
  ban: { list: "/CFCII03F01/getCntntsList", detail: "/CFCII03F02/getCntntsDetail" },
};

const dec = (s: string) =>
  s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&middot;/g, "·").replace(/&amp;/g, "&");
const text = (h: string) => dec(dec(h.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " "))).replace(/\s+/g, " ").trim();
/** 제목 "프랑스산 탄산나트륨 검사강화" → "프랑스"(모든국가·기타는 null) */
export const countryFromTitle = (title: string) => {
  const c = title.match(/^\s*(?:\[[^\]]*\]\s*)?([가-힣]{2,12})산\s/)?.[1] ?? null;
  return c && !/^(모든|기타|전체|수입)/.test(c) ? c : null;
};

/** 상세 본문을 항목 단위로 나눈다: "○ 제조회사 :" 다음 줄 "NOVACARB", "(프랑스)" 처럼 값이 다음 줄로 넘어간 것도 붙인다 */
export function detailEntries(bodyHtml: string): string[] {
  const lines = dec(bodyHtml.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|td|dd|dt|h\d)>/gi, "\n").replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const out: string[] = [];
  const startsEntry = (l: string) => /^([○●◦ㅇOo■□▶\-·•*※]|[가-하]\.|\d+\.|\(\d+\))\s*/.test(l) || /^[가-힣\s]{1,10}:/.test(l);
  for (const l of lines) {
    const prev = out.at(-1);
    if (prev != null && !startsEntry(l) && /:\s*$|:\s*\S/.test(prev) && prev.length < 300) out[out.length - 1] = `${prev} ${l}`;
    else out.push(l);
  }
  return out;
}

/** "○ 품 목 : 탄산나트륨(무수)" → ["품목", "탄산나트륨(무수)"] */
export function entryLabel(entry: string): { label: string; value: string } | null {
  const m = entry.match(/^(?:[○●◦ㅇOo■□▶\-·•*※]|[가-하]\.|\d+\.|\(\d+\))?\s*([가-힣/\s]{1,12}?)\s*:\s*(.*)$/);
  return m ? { label: m[1].replace(/\s+/g, ""), value: m[2].trim() } : null;
}

/** 상세 본문에서 대상 줄·회사·국가 */
export function parseDetail(bodyHtml: string): ImpfoodDetail {
  const targets: string[] = [];
  let company: string | null = null;
  let country: string | null = null;
  for (const e of detailEntries(bodyHtml)) {
    const kv = entryLabel(e);
    if (!kv || !kv.value) continue;
    if (/^(품목|대상제품|대상품목|검사대상|대상|대상식품)$/.test(kv.label)) targets.push(kv.value);
    else if (/^(해외제조회사|제조회사|해외제조업소|제조업소|해외수출회사|수출회사|해외작업장|제조\/수출회사)$/.test(kv.label) && !company) company = kv.value;
    else if (/^(대상국가|제조국|제조국가|국가)$/.test(kv.label) && !country) country = kv.value;
  }
  // "NOVACARB (프랑스)" → 회사 NOVACARB, 국가 프랑스
  if (company) {
    const p = company.match(/^(.*?)\s*\(([가-힣]{2,12})\)\s*$/);
    if (p) {
      company = p[1].trim() || null;
      country ??= p[2];
    }
  }
  // "LIANYUNGANG … CO.,LTD사에서 제조한 염화칼슘" → 회사
  if (!company) for (const t of targets) company ??= t.match(/^(.+?)\s*사에서\s*(?:제조|생산|수출)한/)?.[1]?.trim() ?? null;
  return { targets, company, country };
}

export function createRealImpfoodAdapter(): ImpfoodAdapter {
  let calls = 0;
  let last = 0;

  async function get(path: string, params: Record<string, string>): Promise<string> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    calls++;
    const url = `${HOST}${path}?${new URLSearchParams(params)}`;
    let res: Response;
    let body: string;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
      body = await res.text();
    } finally {
      last = Date.now();
    }
    if ([403, 412, 429, 503].includes(res.status)) throw new ImpfoodStopError(`수입식품정보마루가 요청을 받지 않음(HTTP ${res.status})`);
    if (/captcha|cf-chl|challenge-platform|Just a moment|are you a robot/i.test(body.slice(0, 5000))) throw new ImpfoodStopError("수입식품정보마루 사람 확인 화면");
    if (!res.ok) throw new Error(`수입식품정보마루 HTTP ${res.status}`);
    return body;
  }

  const totalOf = (html: string) => Number((html.match(/총\s*<strong>([\d,]+)<\/strong>/)?.[1] ?? "0").replace(/,/g, ""));

  async function list(board: ImpfoodBoard, q: ImpfoodListQuery): Promise<{ total: number; posts: ImpfoodPost[] }> {
    if (board === "fail") {
      const html = await get("/CFCEE01F01", {
        page: String(q.page),
        limit: String(q.limit),
        srchClassCd: "5",
        searchCondition: "pdNm",
        searchInpText: q.titleWord ?? "",
      });
      const posts: ImpfoodPost[] = [];
      for (const card of html.split(/<h4[\s>]/).slice(1)) {
        const span = (title: string) => text(card.match(new RegExp(`title="${title}"[^>]*>([^<]*)<`))?.[1] ?? "") || null;
        const labeled = (label: string) => {
          const m = card.match(new RegExp(`<strong>${label}</strong>\\s*<span title="([^"]*)"`));
          return m ? text(m[1]) || null : null;
        };
        const id = card.match(/id="(\d{10,14})"/)?.[1];
        const title = span("제품한글명");
        const postedOn = span("부적합일자");
        if (!id || !title || !postedOn || !/^\d{4}-\d{2}-\d{2}$/.test(postedOn)) continue;
        const p = new URLSearchParams({ srchClassCd: "5", searchCondition: "pdNm", searchInpText: title });
        posts.push({
          board,
          id,
          title,
          postedOn,
          url: `${HOST}/CFCEE01F01?${p}#${id}`,
          country: span("제조국가"),
          company: labeled("제조\\/수출회사"),
          itemName: span("품목명"),
          violation: labeled("위반내역\\(시험항목\\/기준\\/결과\\)") ?? labeled("위반내역[^<]*"),
        });
      }
      return { total: totalOf(html), posts };
    }
    const html = await get(SCREEN[board].list, {
      page: String(q.page),
      limit: String(q.limit),
      cntntsView: "list",
      searchCondition: q.titleWord ? "sj" : "all",
      searchInpText: q.titleWord ?? "",
    });
    const posts: ImpfoodPost[] = [];
    for (const m of html.matchAll(/fnCntntsDetail\(&#39;(\d+)&#39;\)">([\s\S]*?)<\/a>[\s\S]*?class="reg_date"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*</g)) {
      const title = text(m[2]);
      posts.push({
        board,
        id: m[1],
        title,
        postedOn: m[3],
        url: `${HOST}${SCREEN[board].detail}?cntntsSn=${m[1]}`,
        country: countryFromTitle(title),
        company: null,
        itemName: null,
        violation: null,
      });
    }
    return { total: totalOf(html), posts };
  }

  async function detail(board: "order" | "ban", id: string): Promise<ImpfoodDetail> {
    const html = await get(SCREEN[board].detail, { cntntsSn: id });
    const start = html.indexOf('class="board_body"');
    if (start < 0) throw new Error(`수입식품정보마루 상세(${id})에서 본문을 찾지 못함`);
    const endCands = [html.indexOf('class="filelist', start), html.indexOf('class="board_view_paging"', start)].filter((i) => i > 0);
    const body = html.slice(start, endCands.length ? Math.min(...endCands) : start + 20000).replace(/^[^>]*>/, "");
    return parseDetail(body.replace(/<script[\s\S]*?<\/script>/g, ""));
  }

  return { source: "real", list, detail, calls: () => calls };
}
