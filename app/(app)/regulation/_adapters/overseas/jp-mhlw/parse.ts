// 일본 후생노동성(mhlw.go.jp) "職場における化学物質対策について" 新着 칸 읽기(2026-12-10, 91단계). 요청 없음(글자만 다룬다).
//
// 이용조건(/chosakuken/index.html): "…権利表記の記載がない限り「公共データ利用規約（第1.0版）」（PDL1.0）に準拠した利用条件の下で、利用することができます。"
//   출처 "出典：厚生労働省ホームページ（当該ページのURL）", 가공하면 "編集・加工等を行ったことを記載". 상업 이용은 PDL1.0 원문 "商用利用も可能です".
// robots.txt(2026-12-10): /cgi-bin/·/images/·회수 안내 화면 1개만 Disallow. PDF·엑셀은 받지 않는다.
//
// 화면 /stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/anzeneisei03.html(UTF-8, 서버 HTML):
//   <h3>新着情報</h3> 아래 <ul class="m-listLink"><li><a href>제목<span class="m-icnNew">NEW</span></a></li>(2026-12-10 11줄, 더 보기·과거 목록 없음).
//   줄마다 날짜가 없다. 연결 화면에도 게시일 칸이 없고 날짜는 본문 문장 속(전각 숫자 "令和８年２月20日")에만 있다.

export const MHLW_HOME = "https://www.mhlw.go.jp";
export const MHLW_CHEM_PAGE = `${MHLW_HOME}/stf/seisakunitsuite/bunya/koyou_roudou/roudoukijun/anzen/anzeneisei03.html`;

export type MhlwNews = { title: string; url: string; pdf: boolean; isNew: boolean };
export type MhlwDetail = { title: string; dates: string[]; firstDate: string | null; commentFrom: string | null; deadline: string | null };

const half = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
/** 태그를 지운 원문 글자(전각 숫자 그대로, 제목용) */
const text = (s: string) =>
  s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
/** 날짜 읽기용(전각 숫자 → 반각) */
const plain = (s: string) => half(text(s));
const ERA: Readonly<Record<string, number>> = { 令和: 2018, 平成: 1988 };
const DATE_RE = /(令和|平成)\s*(元|\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/g;
const iso = (m: RegExpMatchArray | string[]) => {
  const s = `${ERA[m[1]] + (m[2] === "元" ? 1 : Number(m[2]))}-${String(m[3]).padStart(2, "0")}-${String(m[4]).padStart(2, "0")}`;
  const t = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s ? s : null;
};

/** 화면 → 新着 줄들. 新着 칸을 못 찾으면 null(화면 모양이 바뀜) */
export function parseShinchaku(html: string): MhlwNews[] | null {
  const a = html.search(/<h3[^>]*>\s*新着情報\s*<\/h3>/);
  if (a < 0) return null;
  const ulStart = html.indexOf("<ul", a);
  const ulEnd = html.indexOf("</ul>", ulStart);
  if (ulStart < 0 || ulEnd < 0) return null;
  const out: MhlwNews[] = [];
  for (const m of html.slice(ulStart, ulEnd).matchAll(/<li>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const isNew = /m-icnNew/.test(m[2]);
    const title = text(m[2].replace(/<span[^>]*m-icnNew[^>]*>[\s\S]*?<\/span>/g, ""));
    const url = new URL(m[1], MHLW_CHEM_PAGE);
    if (url.hostname === "mhlw.go.jp") url.hostname = "www.mhlw.go.jp";
    if (url.hostname === "www.mhlw.go.jp") url.protocol = "https:";
    out.push({ title, url: url.toString(), pdf: /\.pdf$/i.test(url.pathname), isNew });
  }
  return out;
}

/** 연결 화면(HTML) → 제목·본문 날짜·의견 시작일·마감일("…まで（必着）"·"締切"). 제목을 못 찾으면 null */
export function parseMhlwDetail(html: string): MhlwDetail | null {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  if (!h1) return null;
  const start = html.indexOf(h1[0]);
  const endAt = html.indexOf("ページの先頭へ", start);
  const body = plain(html.slice(start, endAt > start ? endAt : undefined));
  const dates = [...body.matchAll(DATE_RE)].map((m) => iso(m)).filter((d): d is string => Boolean(d));
  // 마감: "令和8年10月19日（月）まで（必着）" / "…日（月）まで" 뒤 30자 안에 提出·必着·締切 / "締切 …日"
  let deadline: string | null = null;
  for (const m of body.matchAll(/(令和|平成)\s*(元|\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日\s*(?:[（(][^）)]{1,3}[）)])?\s*(?:\d{1,2}時\d{0,2}分?)?\s*まで(?=([^。]{0,40}))/g)) {
    if (/必着|提出|締切|受付/.test(m[5] ?? "")) deadline = iso(m);
  }
  const from = body.match(/(令和|平成)\s*(元|\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日\s*(?:[（(][^）)]{1,3}[）)])?\s*から[^。]{0,40}(意見|募集|受付)/);
  return { title: text(h1[1]), dates, firstDate: dates[0] ?? null, commentFrom: from ? iso(from) : null, deadline };
}
