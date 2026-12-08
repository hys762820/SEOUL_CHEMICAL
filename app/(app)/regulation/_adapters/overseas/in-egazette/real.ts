// 실제 구현: 인도 관보 egazette.gov.in(The Gazette of India, Department of Publication) 특별호(Extra Ordinary) 목록.
// 2026-12-06 47단계 확인: robots.txt 없음(404). ASP.NET 화면이라 쿠키(ASP.NET_SessionId, ASPFIXATION)와 숨은 칸(__VIEWSTATE 등)이 필요하다.
// - 최근 목록: 첫 화면 GET → postback lnk_Extra_All(302) → RecentUploads.aspx?Category=6 GET(Referer 가 없으면 error.aspx 로 넘김)
//   → 쪽 넘김 postback gvGazetteList Page$2~5. 쪽마다 20줄, 전체 100건(약 3.5일 치). since 보다 이른 Publish Date 가 나오면 멈춘다.
// - 검색(올해 이력·빠진 날 채우기, opts.fill): SearchMenu.aspx → 단추 btnMinistry(302) → SearchMinistry.aspx?id=<세션 번호>
//   → 부처(ddlMinistry) × 달(ddlmonth·ddlyear) 검색, 쪽마다 15줄(Page$N). 결과에는 Category 칸이 있어 주간 관보(Weekly)를 뺀다.
// - 원문 PDF(Download 단추 → ViewPDF.aspx)는 부르지 않는다. 관보마다 고정 주소가 없어 원문 링크는 첫 화면.
// - 인증서: 서버가 Let's Encrypt 중간 인증서를 보내지 않는다 → 이 연결에만 신뢰 목록(ca)에 공개 중간 인증서 2개를 더한다(certs.ts). 확인은 켠 채.
// - 403·412·429·503·사람 확인 화면이면 그 자리에서 멈춘다(SiteStopError, 우회 없음).
// - PC 시험용(환경 변수, 예약 실행에서는 쓰지 않음): REGULATION_EGAZETTE_DUMP=<파일> 이면 받은 줄 중 4개 부처 줄 전부(뺀 까닭 포함)를 JSON 으로 남기고,
//   REGULATION_EGAZETTE_MAX=<수> 이면 이 사이트 요청을 그 수에서 멈춘다(사이트 상한 maxRequests 보다 작게).
// - 고르기(어댑터): 4개 부처(상공부 전체, 화학비료부, 재무부 세입국(Department of Revenue), 환경부)만, 주간 관보 빼고, 인사(임명·발령) 고시 빼고.
//   품목 이름·규제 단어는 overseas-check.ts 가 제목으로 본다(TITLE_RULE_PATTERNS["in-egazette"]).

import { writeFile } from "node:fs/promises";
import https from "node:https";
import tls from "node:tls";
import { SiteStopError, decodeHtml, type ListOptions, type PoliteClient } from "../common";
import { EGAZETTE_EXTRA_CA } from "./certs";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

const HOME = "https://egazette.gov.in/";
const RECENT = "https://egazette.gov.in/RecentUploads.aspx?Category=6";
const MENU = "https://egazette.gov.in/SearchMenu.aspx";
const RECENT_MAX_PAGES = 5;
const SEARCH_MAX_PAGES = 12;
const UA = "regulation-monitor/1.0";
const CA = [...tls.rootCertificates, ...EGAZETTE_EXTRA_CA];

/** 검색 폼의 부처 번호(ddlMinistry, 2026-12-06 확인) */
export const EGAZETTE_MINISTRIES: readonly { id: string; name: RegExp }[] = [
  { id: "9", name: /^Ministry of Commerce and Industry$/i },
  { id: "6", name: /^Ministry of Chemicals and Fertili[sz]ers$/i },
  { id: "18", name: /^Ministry of Finance$/i },
  { id: "378", name: /^Ministry of Environment,\s*Forest\s*and Climate Change$/i },
];

/** 4개 부처 안인지(재무부는 세입국 Department of Revenue 만: 관세청 CBIC 고시) */
export function egazetteKeepMinistry(ministry: string, department: string): boolean {
  const m = ministry.replace(/\s+/g, " ").trim();
  if (!EGAZETTE_MINISTRIES.some((x) => x.name.test(m))) return false;
  if (/^Ministry of Finance$/i.test(m)) return /Department of Revenue/i.test(department);
  return true;
}

/** 인사 고시(임명·발령·승진 등)는 뺀다 */
export const EGAZETTE_PERSONNEL = /\b(appointment|appointed|posting|transfer of|promotion|deputation|nomination of|nominated|retirement|re-?employment|additional charge)\b/i;

/**
 * 제목 끝 관보 시스템 꼬리말을 뗀다. 2026-12-06 받은 227줄에서 본 모양:
 * "( New Gazette, Impacted Rule : … )", "( Amendment, Impacted Rule : … )", "( Addendum, Impacted Rule : … )", 빈 "( , , , , , , )".
 * 제목 안의 다른 괄호("ITC (HS)", "(Conformity Assessment)" 등)는 그대로 둔다.
 */
const TAIL = /\s*\(\s*(?:,|[A-Za-z ]{0,30},\s*Impacted Rule\b|New Gazette\b|Amendment,|Corrigendum,|Addendum,|Repeal,|Rescission,)/;
export function egazetteTitle(subject: string): string {
  return subject.split(TAIL)[0].replace(/\s+/g, " ").trim();
}

const MON: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
/** "05-Dec-2026" → "2026-12-05" */
export function egazetteDate(s: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s.trim());
  const mm = m ? MON[m[2].toLowerCase()] : undefined;
  return m && mm ? `${m[3]}-${mm}-${m[1].padStart(2, "0")}` : null;
}

type Row = Record<string, string>;

/** gvGazetteList 표 → 머리줄 이름을 열쇠로 한 줄들 */
export function parseGazetteTable(html: string): Row[] {
  const table = html.match(/<table[^>]*id="gvGazetteList"[\s\S]*?<\/table>/i)?.[0];
  if (!table) return [];
  const text = (s: string) => decodeHtml(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const trs = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1]);
  const head = [...(trs[0] ?? "").matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => text(m[1]));
  const rows: Row[] = [];
  for (const tr of trs.slice(1)) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => text(m[1]));
    if (cells.length < head.length - 1 || !/^\d+\.$/.test(cells[0] ?? "")) continue; // 쪽 번호 줄 등은 건너뜀
    rows.push(Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""])));
  }
  return rows;
}

function hiddenFields(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<input[^>]+type="hidden"[^>]*>/gi)) {
    const name = m[0].match(/name="([^"]+)"/)?.[1];
    if (name) out[name] = decodeHtml(m[0].match(/value="([^"]*)"/)?.[1] ?? "");
  }
  return out;
}

type Res = { status: number; location: string; body: string };

/** 사이트 하나와의 대화(쿠키·Referer). 요청마다 client.run 으로 간격·상한을 지킨다 */
class Session {
  private cookies = new Map<string, string>();
  private readonly client: PoliteClient;

  // 실행 파일(node 타입 지우기)이 읽을 수 있게 매개변수 속성 대신 따로 적는다
  constructor(client: PoliteClient) {
    this.client = client;
  }

  private once(url: string, form: Record<string, string> | null, referer: string | null): Promise<Res> {
    return new Promise((resolve, reject) => {
      const body = form ? new URLSearchParams(form).toString() : null;
      const headers: Record<string, string> = { "User-Agent": UA, Accept: "text/html,*/*" };
      if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      if (referer) headers.Referer = referer;
      if (body) {
        headers["Content-Type"] = "application/x-www-form-urlencoded";
        headers["Content-Length"] = String(Buffer.byteLength(body));
      }
      const req = https.request(url, { method: form ? "POST" : "GET", headers, ca: CA, timeout: 60_000 }, (res) => {
        for (const c of res.headers["set-cookie"] ?? []) {
          const kv = c.split(";")[0];
          const i = kv.indexOf("=");
          if (i > 0) this.cookies.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
        }
        const type = String(res.headers["content-type"] ?? "");
        if (/pdf|octet-stream/i.test(type)) {
          res.destroy(); // PDF 는 받지 않는다
          resolve({ status: res.statusCode ?? 0, location: "", body: "" });
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (d: Buffer) => chunks.push(d));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, location: String(res.headers.location ?? ""), body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      });
      req.on("timeout", () => req.destroy(new Error("60초 안에 응답 없음")));
      req.on("error", reject);
      if (body) req.write(body);
      req.end();
    });
  }

  async go(url: string, opts: { form?: Record<string, string>; referer?: string } = {}): Promise<Res> {
    const max = Number(process.env.REGULATION_EGAZETTE_MAX ?? "");
    if (max > 0 && this.client.calls >= max) throw new Error(`시험 요청 상한 ${max}번에 닿음(REGULATION_EGAZETTE_MAX)`);
    const r = await this.client.run(() => this.once(url, opts.form ?? null, opts.referer ?? null));
    if ([403, 412, 429, 503].includes(r.status)) throw new SiteStopError(`HTTP ${r.status}: 이 사이트는 오늘 멈춤`);
    if (/captcha|are you a robot|verify you are human/i.test(r.body)) throw new SiteStopError("사람 확인 화면: 이 사이트는 오늘 멈춤");
    if (r.status >= 400) throw new Error(`HTTP ${r.status} ${url}`);
    if (r.status >= 300 && /error\.aspx/i.test(r.location)) throw new Error(`사이트가 오류 화면으로 넘김(${url})`);
    return r;
  }

  /** postback: 지금 화면의 숨은 칸 + 바꿀 칸으로 같은 주소에 POST */
  postback(pageUrl: string, html: string, fields: Record<string, string>): Promise<Res> {
    return this.go(pageUrl, { form: { ...hiddenFields(html), __EVENTTARGET: "", __EVENTARGUMENT: "", ...fields }, referer: pageUrl });
  }
}

function toDoc(r: Row): OverseasDoc | null {
  const gid = (r["Gazette ID"] ?? "").trim();
  const ministry = (r["Ministry / Organization"] ?? "").replace(/\s+/g, " ").trim();
  const dept = (r["Department"] ?? "").trim();
  const office = (r["Office"] ?? "").trim();
  const title = egazetteTitle(r["Subject"] ?? "");
  const published = egazetteDate(r["Publish Date"] ?? "");
  if (!gid || !title) return null;
  if (/weekly/i.test(r["Category"] ?? "")) return null; // 주간 관보는 쓰지 않는다
  if (!egazetteKeepMinistry(ministry, dept)) return null;
  if (EGAZETTE_PERSONNEL.test(title)) return null;
  const na = (s: string) => !s || /^not applicable$/i.test(s);
  return {
    docKey: gid,
    title,
    docType: `${gid} · Extra Ordinary`, // 화면: 종류 "관보 고시", 번호 = 관보 번호(overseas-doc-kinds.ts)
    issuer: [ministry, na(dept) ? "" : dept, na(office) ? "" : office].filter(Boolean).join(" · "),
    publishedOn: published,
    effectiveOn: null,
    url: HOME,
  };
}

/** since(YYYY-MM-DD)가 든 달부터 이번 달까지 [달, 연도] */
function monthsFrom(since: string, now = new Date()): [number, number][] {
  const out: [number, number][] = [];
  let y = Number(since.slice(0, 4));
  let m = Number(since.slice(5, 7));
  const ey = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(now));
  const em = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", month: "2-digit" }).format(now));
  while (y < ey || (y === ey && m <= em)) {
    out.push([m, y]);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

const pages = (html: string) => new Set([...html.matchAll(/Page\$(\d+)/g)].map((m) => Number(m[1])));

export function createInEgazetteReal(): OverseasSiteAdapter {
  return {
    source: "in-egazette",
    mode: "real",
    async listRecent(client: PoliteClient, since: string, opts: ListOptions = {}): Promise<OverseasDoc[]> {
      const s = new Session(client);
      const all = new Map<string, Row>();
      // 1) 최근 특별호 목록
      const home = await s.go(HOME);
      const pb = await s.postback(HOME, home.body, { __EVENTTARGET: "lnk_Extra_All" });
      if (!/RecentUploads\.aspx/i.test(pb.location)) throw new Error("View All 로 넘어가지 않음(화면 모양이 다름)");
      let page = await s.go(RECENT, { referer: HOME });
      let oldest: string | null = null;
      for (let p = 1; p <= RECENT_MAX_PAGES; p++) {
        const rows = parseGazetteTable(page.body);
        if (p === 1 && rows.length === 0) throw new Error("최근 목록 표가 비었음(화면 모양이 다름)");
        for (const r of rows) {
          all.set(r["Gazette ID"], r);
          const d = egazetteDate(r["Publish Date"] ?? "");
          if (d && (!oldest || d < oldest)) oldest = d;
        }
        if ((oldest && oldest < since) || !pages(page.body).has(p + 1)) break; // since 보다 이른 줄이 나오면 멈춘다
        page = await s.postback(RECENT, page.body, { __EVENTTARGET: "gvGazetteList", __EVENTARGUMENT: `Page$${p + 1}` });
      }
      // 2) 최근 목록이 since 까지 닿지 않으면 부처 × 달 검색으로 채운다(올해 이력, 지난 확인 뒤 빠진 날)
      if (opts.fill && (!oldest || oldest > since)) {
        const menu = await s.go(MENU, { referer: HOME });
        const go = await s.go(MENU, { form: { ...hiddenFields(menu.body), btnMinistry: "Search by Ministry" }, referer: MENU });
        if (!/SearchMinistry\.aspx/i.test(go.location)) throw new Error("부처 검색 화면으로 넘어가지 않음(화면 모양이 다름)");
        const searchUrl = new URL(go.location, HOME).href;
        let cur = await s.go(searchUrl, { referer: MENU });
        for (const [month, year] of monthsFrom(since)) {
          for (const min of EGAZETTE_MINISTRIES) {
            cur = await s.postback(searchUrl, cur.body, {
              ddlMinistry: min.id,
              rdb_Option: "0",
              ddlmonth: String(month),
              ddlyear: String(year),
              "ImgSubmitDetails.x": "20",
              "ImgSubmitDetails.y": "10",
            });
            for (let p = 1; p <= SEARCH_MAX_PAGES; p++) {
              for (const r of parseGazetteTable(cur.body)) all.set(r["Gazette ID"], r);
              if (!pages(cur.body).has(p + 1)) break;
              cur = await s.postback(searchUrl, cur.body, { __EVENTTARGET: "gvGazetteList", __EVENTARGUMENT: `Page$${p + 1}` });
            }
          }
        }
      }
      const dump = process.env.REGULATION_EGAZETTE_DUMP;
      if (dump) {
        const rows = [...all.values()]
          .filter((r) => egazetteKeepMinistry((r["Ministry / Organization"] ?? "").replace(/\s+/g, " ").trim(), r["Department"] ?? ""))
          .map((r) => ({
            gazetteId: r["Gazette ID"],
            publishDate: egazetteDate(r["Publish Date"] ?? ""),
            ministry: r["Ministry / Organization"],
            department: r["Department"],
            office: r["Office"],
            subject: r["Subject"],
            title: egazetteTitle(r["Subject"] ?? ""),
            category: r["Category"] ?? "Extra Ordinary(최근 목록)",
            excluded: /weekly/i.test(r["Category"] ?? "") ? "주간 관보" : EGAZETTE_PERSONNEL.test(egazetteTitle(r["Subject"] ?? "")) ? "인사 고시" : (egazetteDate(r["Publish Date"] ?? "") ?? "") < since ? "since 전" : "",
          }));
        await writeFile(dump, JSON.stringify(rows, null, 1), "utf8");
      }
      const out: OverseasDoc[] = [];
      for (const r of all.values()) {
        const d = toDoc(r);
        if (d && d.publishedOn && d.publishedOn >= since) out.push(d);
      }
      return out;
    },
  };
}
