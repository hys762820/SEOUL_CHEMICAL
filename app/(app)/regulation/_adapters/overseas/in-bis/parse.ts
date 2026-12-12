// 인도 표준국(BIS) 표 2개 읽기(2026-12-09, 86단계). 요청 없음(글자만 다룬다).
//
// 1. Scheme-I 의무 인증 제품 표(서버가 그린 HTML). 화면에 표가 3개(PC 2·휴대폰 1)이고 내용이 조금씩 달라(2026-12-09: 둘째 표에만 사료 QCO 5줄)
//    모두 읽어 합친다. 칸: Sr No. / IS No. / Product / For Notification Details(알림 칸, rowspan 으로 여러 제품 줄을 묶음).
//    개정·철회·시행일 칸은 따로 없다. 알림 칸 안에 <p> 문단으로 "명령 이름" 문단과 "S.O. 번호·날짜" 문단이 번갈아 나온다.
//    묶음 제목 줄(colspan)은 제품 줄과 맞게 이어지지 않아(예: STPP 줄이 "Food & Related Products" 아래) 쓰지 않는다.
// 2. Upcoming QCOs 표: Sr. No. / Ministry/Department / Product / Indian Standard / Enforcement date. 링크 없음.
//    번호 칸은 <th>, 제품 칸은 colspan="2"(2026-12-09) → 줄마다 끝의 4칸을 부처·제품·IS 번호·시행일로 읽는다.
//
// 명령 하나 = (IS 번호 + S.O. 번호, 번호가 없으면 날짜, 그것도 없으면 이름). 종류는 문단 머리말로(bisOrderKind).

import { decodeHtml } from "../common";

/** Scheme-I 제품 줄 하나(같은 줄이 표 여러 개에 있으면 명령을 합친다) */
export type BisProductRow = { isNo: string; product: string; paras: string[] };

/** 명령 하나(알림 칸의 명령 이름 문단 + S.O. 문단) */
export type BisOrder = {
  isNo: string;
  product: string;
  title: string; // 명령 이름 원문(앞 번호 "17. " 뗌)
  ref: string; // S.O. 문단 원문(없으면 빈 글자)
  soNo: string | null; // "S.O. 5309(E)"
  date: string | null; // 관보 날짜 YYYY-MM-DD
  kind: BisKind;
};

/** 종류 원문 값(25단계 화학부 목록 이름 표와 같은 값 + 시행 예정) */
export type BisKind = "Quality Control Order" | "Amendment" | "Withdrawal" | "Extension of enforcement date" | "Upcoming";

/** Upcoming 표 줄 하나 */
export type BisUpcomingRow = { ministry: string; product: string; isNo: string; enforcement: string | null; enforcementRaw: string };

const cellText = (html: string) =>
  decodeHtml(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** IS 번호 비교 열쇠: 공백·대소문자 무시, 뒤의 ": 2024" 같은 연도는 뺀다(Upcoming 표는 "IS 920:1980"처럼 연도를 붙인다) */
export function isKey(isNo: string): string {
  return isNo.replace(/:\s*\d{4}\b.*$/, "").replace(/\s+/g, "").toUpperCase();
}

const productKey = (p: string) => p.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const mon = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
const ymd = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1950 && y <= 2100 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;

/** 글자 안 첫 날짜: "16 /06/2020", "3rd April 2018", "Dt. 17 Feb 2003", "Dated 20 November, 2025", "April 17, 2025". 없으면 null */
export function bisDate(s: string): string | null {
  const cands: { at: number; v: string | null }[] = [];
  const a = /(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/.exec(s);
  if (a) cands.push({ at: a.index, v: ymd(Number(a[3]), Number(a[2]), Number(a[1])) });
  const b = /(\d{1,2})(?:st|nd|rd|th)?\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?,?\s*(\d{4})/i.exec(s);
  if (b) cands.push({ at: b.index, v: ymd(Number(b[3]), mon(b[2]), Number(b[1])) });
  const c = /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i.exec(s);
  if (c) cands.push({ at: c.index, v: ymd(Number(c[3]), mon(c[1]), Number(c[2])) });
  return cands.filter((x) => x.v).sort((x, y) => x.at - y.at)[0]?.v ?? null;
}

/** S.O. 번호 "S.O. 1903(E)". 없으면 null */
export function bisSoNo(s: string): string | null {
  const m = /S\.?\s*O\.?\s*(?:No\.?\s*)?(\d{1,5})\s*\(?\s*E\s*\)?/i.exec(s);
  return m ? `S.O. ${Number(m[1])}(E)` : null;
}

/** S.O. 문단인지(명령 이름 문단이 아닌지) */
function isRefPara(p: string): boolean {
  return /^\(?\s*S\.?\s*O\b/i.test(p) || /^\(\s*Amendment\s+order\b/i.test(p) || /^\(?\s*(?:dated|dt\.?)\s/i.test(p);
}

const CHANGE_WORD = /\b(?:rescind\w*|withdraw\w*|amend\w*|corrigendum|extension)\b/i;

/**
 * 종류(앞에서부터 처음 맞는 것): rescind·withdraw → 철회 / extension → 시행일 연기 / amend·corrigendum → 개정 /
 * 그 밖에 같은 제품 줄에 같은 명령 이름이 앞에 이미 있으면 개정(예: STPP "Sodium Tripolyphosphate (Quality Control) Order, 2020" + "S.O. 534(E)") /
 * 처음 나온 명령 → 품질관리명령.
 */
export function bisOrderKind(title: string, ref: string, seenBase: boolean): BisKind {
  const t = `${title} ${ref}`;
  if (/\brescind|\bwithdraw/i.test(t)) return "Withdrawal";
  if (/\bextension\b/i.test(t)) return "Extension of enforcement date";
  if (/\bamend|\bcorrigendum\b/i.test(t)) return "Amendment";
  return seenBase ? "Amendment" : "Quality Control Order";
}

/** 명령 이름의 바탕(종류 말·앞 번호·문장부호 뺀 것): "Amendment in the Sodium Tripolyphosphate (Quality Control) Order, 2020" → "sodiumtripolyphosphatequalitycontrolorder2020" */
export function orderBase(title: string): string {
  return title
    .replace(/^\s*\d+\.\s*/, "")
    .replace(/^(?:rescind|withdrawal\s+of|amendment\s+in(?:\s+the)?|corrigendum\s+to)\s+/i, "")
    .toLowerCase()
    .replace(/\bthe\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** 알림 칸 문단 → 명령들 */
export function ordersOf(row: BisProductRow): BisOrder[] {
  const out: BisOrder[] = [];
  const bases = new Set<string>();
  let title = "";
  let used = true; // 지금 title 이 이미 S.O. 문단과 짝지어졌는지
  const push = (t: string, ref: string) => {
    const base = orderBase(t);
    const kind = bisOrderKind(t, ref, bases.has(base));
    bases.add(base);
    out.push({ isNo: row.isNo, product: row.product, title: t, ref, soNo: bisSoNo(ref) ?? bisSoNo(t), date: bisDate(ref) ?? bisDate(t), kind });
  };
  for (const p of row.paras) {
    if (isRefPara(p)) {
      if (title) push(title, p);
      used = true;
      continue;
    }
    const t = p.replace(/^\s*\d+\.\s*/, "").trim();
    if (!t) continue;
    // 짝 없는 명령 이름 뒤에 또 이름이 오면: 앞 이름에 개정·철회 말이 있으면 앞 이름을 남긴다(종류가 그 말에 있다)
    if (!used && title && CHANGE_WORD.test(title) && !CHANGE_WORD.test(t)) continue;
    if (!used && title && (bisSoNo(title) || bisDate(title))) push(title, ""); // 이름 문단 안에 번호·날짜가 다 있으면 그것만으로 명령 하나
    title = t;
    used = false;
  }
  if (!used && title) push(title, "");
  return out;
}

/** 표 하나 → 제품 줄(rowspan 을 풀어 알림 칸을 줄마다 채운다). 제목 줄·묶음 줄은 뺀다 */
function gridRows(table: string): BisProductRow[] {
  const out: BisProductRow[] = [];
  const pend = new Map<number, { left: number; html: string }>();
  for (const tr of table.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<t([hd])([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].map((m) => ({ head: m[1].toLowerCase() === "h", attrs: m[2], html: m[3] }));
    if (cells.length === 0 || cells.every((c) => c.head)) continue;
    if (cells.length === 1 && /colspan/i.test(cells[0].attrs)) continue; // 묶음 제목 줄
    const row: (string | null)[] = [null, null, null, null];
    let ci = 0;
    const fill = () => {
      while (ci < 4 && (pend.get(ci)?.left ?? 0) > 0) {
        const p = pend.get(ci)!;
        row[ci] = p.html;
        p.left -= 1;
        ci += 1;
      }
    };
    for (const c of cells) {
      fill();
      if (ci >= 4) break;
      row[ci] = c.html;
      const rs = Number(/rowspan="?(\d+)/i.exec(c.attrs)?.[1] ?? "1");
      if (rs > 1) pend.set(ci, { left: rs - 1, html: c.html });
      ci += Number(/colspan="?(\d+)/i.exec(c.attrs)?.[1] ?? "1");
    }
    fill();
    const isNo = cellText(row[1] ?? "");
    const product = cellText(row[2] ?? "");
    if (!isNo || !/\bIS\b/i.test(isNo)) continue;
    const paras = [...(row[3] ?? "").matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => cellText(m[1])).filter(Boolean);
    // 문단 태그 없이 글자만 있는 칸
    if (paras.length === 0 && cellText(row[3] ?? "")) paras.push(cellText(row[3] ?? ""));
    out.push({ isNo, product, paras });
  }
  return out;
}

/** Scheme-I 화면 → 제품 줄(표 3개 합침, 같은 IS 번호·제품은 문단을 합친다). 표를 못 찾으면 null(사람 확인 화면 등) */
export function parseScheme1(html: string): BisProductRow[] | null {
  const tables = (html.match(/<table[\s\S]*?<\/table>/gi) ?? []).filter((t) => /IS\s*No\.?/i.test(t) && /Product/i.test(t));
  if (tables.length === 0) return null;
  const by = new Map<string, BisProductRow>();
  for (const t of tables) {
    for (const r of gridRows(t)) {
      const k = `${isKey(r.isNo)}|${productKey(r.product)}`;
      const cur = by.get(k);
      if (!cur) by.set(k, { ...r, paras: [...r.paras] });
      else if (r.paras.length > cur.paras.length) cur.paras = [...r.paras]; // 더 긴 알림 칸(더 최근 표)을 쓴다
    }
  }
  return [...by.values()];
}

/** Upcoming 화면 → 줄. 표를 못 찾으면 null */
export function parseUpcoming(html: string): BisUpcomingRow[] | null {
  const table = (html.match(/<table[\s\S]*?<\/table>/gi) ?? []).find((t) => /Enforcement/i.test(t));
  if (!table) return null;
  const out: BisUpcomingRow[] = [];
  for (const tr of table.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells = [...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => cellText(m[1]));
    if (cells.length < 4) continue;
    const [ministry, product, isRaw, when] = cells.slice(-4);
    if (/Indian\s+Standard/i.test(isRaw) || !isRaw) continue; // 제목 줄
    // 번호만 적힌 줄(2026-12-09: "4003 (Part 1):1978" 9줄)은 "IS " 를 붙인다(Scheme-I 표와 같은 열쇠로 맞추게)
    const isNo = /^\d/.test(isRaw) ? `IS ${isRaw}` : isRaw;
    out.push({ ministry, product, isNo, enforcementRaw: when, enforcement: bisDate(when) });
  }
  return out;
}
