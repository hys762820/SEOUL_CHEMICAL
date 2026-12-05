// 실제 구현: 기관 누리집 행정예고 게시판(2026-12-04, 31단계 확인). 서버 화면(HTML)을 읽는다. 키 없음.
//   식약처 "입법/행정예고"  https://www.mfds.go.kr/brd/m_209/list.do  (한 쪽 10건, page, 제목 검색 srchTp=0&srchWord=, 기간 srchFr·srchTo)
//     목록 줄: <div class="num"> · <a href="./view.do?seq=…" class="title"> 제목 · <div class="winfo"> 담당부서 | … · 첨부 이름. 게시일·의견 마감은 상세 view.do?seq= 에서.
//     robots.txt: Allow: /. 저작권정책: 공공누리 자료는 허락 없이 이용, 출처 명시(공공누리 없으면 담당자와 사전 협의).
//   관세청 "행정예고"  https://www.customs.go.kr/kcs/na/ntt/selectNttList.do?mi=2897&bbsId=1366  (listCo 10~50, currPage, 제목 검색 searchType=sj&searchValue=)
//     목록 줄의 <a … data-id(nttSn) data-url(nttSnUrl) title="전체 제목(제출기한:YYYY.MM.DD. 까지)"> · 등록일. robots.txt 비어 있음.
//     저작권보호정책: 공공누리 부착 자료는 별도 허락 없이 이용(유형별 범위).
//   농진청: "행정예고" 게시판이 없어 공지사항 https://www.rda.go.kr/board/board.do?mode=list&prgId=nei_ancmttEntry 를 제목 "행정예고"로 검색
//     (searchKey=subject&searchVal=). 줄: dataNo · 제목 · 담당부서 · 작성일. robots.txt 는 /search·파일 받기만 막음. 저작권정책: 공공누리 유형 범위 안에서 이용, 출처 표시.
// 작성자(담당자 이름) 칸은 읽지 않는다. User-Agent regulation-monitor/1.0, 한 번에 하나, 기관 사이 1초 넘게 띄운다.
// 403·429·503 이나 사람 확인 화면이면 그 기관만 멈춘다(AgencyStopError, 우회하지 않음).

import { AgencyStopError } from "./types";
import type { AgencyCode, AgencyListQuery, AgencyNotice, AgencyNoticesAdapter } from "./types";

const UA = "regulation-monitor/1.0";
const GAP_MS = 1100;
const MFDS = "https://www.mfds.go.kr/brd/m_209/";
const KCS = "https://www.customs.go.kr/kcs/na/ntt/";
const RDA = "https://www.rda.go.kr/board/board.do";

const dec = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, "&");
const text = (h: string) => dec(h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const ymd = (y: string, m: string, d: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;

export function createRealAgencyNoticesAdapter(): AgencyNoticesAdapter {
  let calls = 0;
  let last = 0;

  async function get(url: string): Promise<string> {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    calls++;
    let res: Response;
    let body: string;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
      body = await res.text();
    } finally {
      last = Date.now();
    }
    if ([403, 429, 503].includes(res.status)) throw new AgencyStopError(`${new URL(url).host} 가 요청을 받지 않음(HTTP ${res.status})`);
    if (/captcha|cf-chl|challenge-platform|Just a moment|are you a robot/i.test(body.slice(0, 5000))) throw new AgencyStopError(`${new URL(url).host} 사람 확인 화면`);
    if (!res.ok) throw new Error(`${new URL(url).host} HTTP ${res.status}`);
    return body;
  }

  async function mfdsList(q: AgencyListQuery): Promise<AgencyNotice[]> {
    const p = new URLSearchParams({ srchFr: q.from ?? "", srchTo: q.to ?? "", srchWord: q.titleWord ?? "", srchTp: "0", page: String(q.page ?? 1) });
    const html = await get(`${MFDS}list.do?${p}`);
    return [...html.matchAll(/<div class="center_column">\s*<a href="\.\/view\.do\?seq=(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>\s*<div class="winfo">([\s\S]*?)<\/div>/g)].map((m) => ({
      agency: "식약처" as const,
      seq: m[1],
      title: text(m[2]),
      department: text(m[3]).match(/담당부서\s*\|\s*(\S+)/)?.[1] ?? null,
      postedOn: null,
      endsOn: null,
      url: `${MFDS}view.do?seq=${m[1]}`,
    }));
  }

  async function kcsList(q: AgencyListQuery): Promise<AgencyNotice[]> {
    const p = new URLSearchParams({ mi: "2897", bbsId: "1366", listCo: String(q.size ?? 10), currPage: String(q.page ?? 1) });
    if (q.titleWord) {
      p.set("searchType", "sj");
      p.set("searchValue", q.titleWord);
    }
    const html = await get(`${KCS}selectNttList.do?${p}`);
    const out: AgencyNotice[] = [];
    for (const tr of html.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
      const a = tr[0].match(/<a[^>]*data-id="(\d+)"[^>]*data-url="([0-9a-f]+)"[^>]*title="([^"]*)"/);
      const date = tr[0].match(/data-table="date">\s*(\d{4})\.(\d{2})\.(\d{2})/);
      if (!a || !date) continue;
      const title = dec(a[3]).trim();
      const end = title.match(/제출기한\s*[:：]?\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/);
      out.push({
        agency: "관세청",
        seq: a[1],
        title,
        department: null,
        postedOn: ymd(date[1], date[2], date[3]),
        endsOn: end ? ymd(end[1], end[2], end[3]) : null,
        url: `${KCS}selectNttInfo.do?mi=2897&bbsId=1366&nttSn=${a[1]}&nttSnUrl=${a[2]}`,
      });
    }
    return out;
  }

  async function rdaList(q: AgencyListQuery): Promise<AgencyNotice[]> {
    const p = new URLSearchParams({ mode: "list", prgId: "nei_ancmttEntry", searchKey: "subject", searchVal: q.titleWord ?? "행정예고", currPage: String(q.page ?? 1) });
    const html = await get(`${RDA}?${p}`);
    const out: AgencyNotice[] = [];
    for (const tr of html.matchAll(/<tr\s*>[\s\S]*?<\/tr>/g)) {
      const no = tr[0].match(/dataNo=(\d+)/)?.[1];
      const title = tr[0].match(/aria-label="제목">([\s\S]*?)<\/td>/)?.[1];
      const dept = tr[0].match(/aria-label="담당부서">([\s\S]*?)<\/td>/)?.[1];
      const date = tr[0].match(/aria-label="작성일">\s*(\d{4})-(\d{2})-(\d{2})/);
      if (!no || !title) continue;
      out.push({
        agency: "농진청",
        seq: no,
        title: text(title),
        department: dept ? text(dept) || null : null,
        postedOn: date ? ymd(date[1], date[2], date[3]) : null,
        endsOn: null,
        url: `${RDA}?mode=view&prgId=nei_ancmttEntry&dataNo=${no}`,
      });
    }
    return out;
  }

  return {
    source: "real",
    calls: () => calls,
    list(agency: AgencyCode, q: AgencyListQuery = {}) {
      return agency === "식약처" ? mfdsList(q) : agency === "관세청" ? kcsList(q) : rdaList(q);
    },
    async mfdsDetail(seq) {
      const t = text(await get(`${MFDS}view.do?seq=${encodeURIComponent(seq)}`));
      const posted = t.match(/등록일\s*(\d{4})-(\d{2})-(\d{2})/);
      const end = t.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*까지/);
      const dept = t.match(/담당부서\s*\|?\s*([^\s|]+)/);
      return {
        postedOn: posted ? ymd(posted[1], posted[2], posted[3]) : null,
        endsOn: end ? ymd(end[1], end[2], end[3]) : null,
        department: dept?.[1] ?? null,
      };
    },
  };
}
