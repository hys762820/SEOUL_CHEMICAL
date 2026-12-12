// 일본 세관(customs.go.jp) 화면 읽기(2026-12-10, 88단계). 요청 없음(글자만 다룬다).
//
// 이용조건: 이용규약(/kiyaku.htm) "…どなたでも利用ルールに従って、複製、公衆送信、翻訳・変形等の翻案等、自由に利用できます。商用利用も可能です。"
//   세부 규약(/kyotsu/rules.htm): 별도 표기가 없으면 「公共データ利用規約（第1.0版）」(PDL1.0). 출처 기재 필요, 가공(번역 등)하면 가공했다는 것과 주체를 적는다.
// robots.txt(2026-12-10): "User-agent:* / Disallow:" (전부 허용). PDF 는 받지 않는다.
//
// - 새 소식 /news/index.htm(Shift_JIS): <li><h3><span>12月9日</span> 아래 분류 아이콘(alt 法令·報道資料·その他 …) + 제목 링크 여러 개. 날짜에 연도가 없다 → 위에서부터 월이 커지면 전 해.
//   한 화면에 그해 1월 초부터(2026-12-10: 196줄), 그 전은 old_index.htm.
// - 특수관세 부과 중 /tokusyu/kazeikamotsu_index.htm: 종류(h2 不当廉売関税·相殺関税·緊急関税) → 물품·원산지(h3)마다 표(対象品目·税率·課税期間·根拠政令·関税局長通達·備考).
//   HS 는 "関税率表第2815.20号". 기간 "平成28年8月9日～令和13年12月1日".
// - 특수관세 조사 중 /tokusyu/chosakamotsu_index.htm: 종류(h2) 아래 조사마다 링크 목록(표 없음).
// - 사전교시 회답 검색: POST /searchsv/Result(UTF-8). 처리일 이후(以降) + 처리일 내림차순 100건씩, 쪽 넘김은 StartRange·EndRange.
//   줄: 税番(상세 링크)·一般的品名·貨物概要·登録番号·処理年月日. 같은 등록번호에 품목 줄이 여럿(2026: 41건) → 키는 등록번호 + 税番.
//   상세: 登録番号·税関·処理年月日·一般的品名·税番·関税率·内国税率·貨物概要·分類理由·法令·その他.

export const CUSTOMS_HOME = "https://www.customs.go.jp";
export const CUSTOMS_NEWS = `${CUSTOMS_HOME}/news/index.htm`;
export const CUSTOMS_KAZEI = `${CUSTOMS_HOME}/tokusyu/kazeikamotsu_index.htm`;
export const CUSTOMS_CHOSA = `${CUSTOMS_HOME}/tokusyu/chosakamotsu_index.htm`;
export const CUSTOMS_RULING_FORM = `${CUSTOMS_HOME}/searchsv/jitsv001.jsp`;
export const CUSTOMS_RULING_RESULT = `${CUSTOMS_HOME}/searchsv/Result`;

export type CustomsNews = { date: string; category: string; title: string; url: string; pdf: boolean };
export type CustomsLink = { title: string; url: string };
export type DutyEntry = {
  status: "부과 중" | "조사 중";
  kind: string; // 不当廉売関税·相殺関税·緊急関税
  name: string; // 물품·원산지(h3, 조사 중은 링크 글)
  origins: string[]; // 원산지 나라 코드(KR·CN·TW …), 모르면 빈 목록
  target: string; // 対象品目 원문(조사 중은 빈 글자)
  hs6: string[]; // 対象品目의 HS 6자리
  rate: string;
  period: string; // 課税期間 원문
  startOn: string | null;
  endOn: string | null;
  basis: CustomsLink[]; // 根拠政令(PDF 링크, 받지 않음)
  url: string; // 표 화면(부과 중) 또는 조사 상세 화면
};
export type RulingRow = { regNo: string; hsCode: string; name: string; summary: string; date: string; url: string };
export type RulingDetail = { regNo: string; customs: string; date: string; name: string; hsCode: string; duty: string; reason: string; laws: string; other: string };

const ENT: Readonly<Record<string, string>> = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&ensp;": " " };
/** 태그를 지운 글자(줄바꿈은 공백), 숫자 문자 참조·이름 참조를 푼다 */
export function plain(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&[a-z]+;/gi, (m) => ENT[m] ?? m)
    .replace(/\s+/g, " ")
    .trim();
}
/** 전각 숫자 → 반각 */
export const halfDigits = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const ERA: Readonly<Record<string, number>> = { 令和: 2018, 平成: 1988, 昭和: 1925 };
/** "令和13年12月1日"·"平成28年8月9日"·"令和元年…" → YYYY-MM-DD(없는 날짜면 null) */
export function eraDate(s: string): string | null {
  const m = halfDigits(s).match(/(令和|平成|昭和)\s*(元|\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/);
  if (!m) return null;
  const y = ERA[m[1]] + (m[2] === "元" ? 1 : Number(m[2]));
  const iso = `${y}-${String(m[3]).padStart(2, "0")}-${String(m[4]).padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

/** 세관 주소로 맞춘다(상대 주소, http → https). 세관 밖이면 그대로 */
export function customsUrl(href: string, base: string): string {
  const u = new URL(href, base);
  if (u.hostname === "www.customs.go.jp" || u.hostname === "customs.go.jp") u.protocol = "https:";
  return u.toString();
}

/** 새 소식 화면 → 줄(위에서부터 최신). today(서울 YYYY-MM-DD)로 연도를 정한다 */
export function parseNews(html: string, today: string): CustomsNews[] | null {
  const blocks = [...html.matchAll(/<li><h3><span>\s*(\d+)月(\d+)日\s*<\/span>([\s\S]*?)<\/h3><\/li>/g)];
  if (!blocks.length) return null;
  let year = Number(today.slice(0, 4));
  let prev = Number(today.slice(5, 7));
  const out: CustomsNews[] = [];
  for (const b of blocks) {
    const m = Number(b[1]);
    const d = Number(b[2]);
    if (m > prev) year -= 1;
    prev = m;
    const date = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    for (const it of b[3].matchAll(/alt="([^"]*)"[^>]*\/?>\s*<\/span>(?:&nbsp;|\s)*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const url = customsUrl(it[2], CUSTOMS_NEWS);
      out.push({ date, category: it[1], title: plain(it[3]), url, pdf: /\.pdf(#|$)/i.test(url) });
    }
  }
  return out;
}

const COUNTRY: readonly [RegExp, string][] = [
  [/大韓民国/, "KR"],
  [/中華人民共和国/, "CN"],
  [/台湾/, "TW"],
  [/インド(?!ネシア)/, "IN"],
  [/インドネシア/, "ID"],
  [/ベトナム/, "VN"],
  [/タイ王国|タイ産/, "TH"],
  [/マレーシア/, "MY"],
  [/ロシア/, "RU"],
  [/アメリカ合衆国|米国/, "US"],
];
/** 물품 이름(h3)의 원산지 나라 코드 */
export function originsOf(name: string): string[] {
  const head = name.split(/産(?!業)/).slice(0, -1).join("産"); // 마지막 "産" 앞까지가 원산지 부분
  return COUNTRY.filter(([re]) => re.test(head)).map(([, c]) => c);
}

/** "関税率表第2815.20号" → ["281520"] */
export function hs6Of(target: string): string[] {
  return [...new Set([...halfDigits(target).matchAll(/(\d{4})\.(\d{2})/g)].map((m) => `${m[1]}${m[2]}`))];
}

/** 부과 중 표 화면 → 물품마다. 본문 영역을 못 찾으면 null */
export function parseKazei(html: string): DutyEntry[] | null {
  const a = html.indexOf('id="contents"');
  const b = html.indexOf("contents end", a);
  if (a < 0) return null;
  const body = html.slice(a, b > a ? b : undefined);
  const out: DutyEntry[] = [];
  let kind = "";
  for (const m of body.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>|<h3[^>]*>([\s\S]*?)<\/h3>([\s\S]*?)(?=<h3|<h2|$)/g)) {
    if (m[1] != null) {
      kind = plain(m[1]);
      continue;
    }
    const cellHtml = (label: string) => m[3].match(new RegExp(`<td[^>]*>\\s*${label}\\s*</td>\\s*<td[^>]*>([\\s\\S]*?)</td>\\s*</tr>`))?.[1] ?? "";
    const name = plain(m[2]);
    const target = plain(cellHtml("対象品目"));
    const period = plain(cellHtml("課税期間"));
    const [s, e] = period.split(/[～~〜]/);
    const basisHtml = m[3].match(/根拠政令[\s\S]*?<\/tr>/)?.[0] ?? "";
    out.push({
      status: "부과 중",
      kind,
      name,
      origins: originsOf(name),
      target,
      hs6: hs6Of(target),
      rate: plain(cellHtml("税率")).slice(0, 300),
      period,
      startOn: s ? eraDate(s) : null,
      endOn: e ? eraDate(e) : null,
      basis: [...basisHtml.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((x) => ({ title: plain(x[2]), url: customsUrl(x[1], CUSTOMS_KAZEI) })),
      url: CUSTOMS_KAZEI,
    });
  }
  return out;
}

/** 조사 중 화면 → 조사마다(링크 목록). 본문 영역을 못 찾으면 null */
export function parseChosa(html: string): DutyEntry[] | null {
  const a = html.indexOf('id="contents"');
  if (a < 0) return null;
  const end = html.indexOf("問い合わせ先", a);
  const body = html.slice(a, end > a ? end : html.indexOf("contents end", a));
  const out: DutyEntry[] = [];
  let kind = "";
  for (const m of body.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>|<li><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/li>/g)) {
    if (m[1] != null) {
      kind = plain(m[1]);
      continue;
    }
    const name = plain(m[3]);
    out.push({ status: "조사 중", kind, name, origins: originsOf(name), target: "", hs6: [], rate: "", period: "", startOn: null, endOn: null, basis: [], url: customsUrl(m[2], CUSTOMS_CHOSA) });
  }
  return out;
}

/** 사전교시 검색 화면의 숨은 칸(이름 → 값) */
export function rulingFormFields(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const n = m[0].match(/name="([^"]+)"/)?.[1];
    if (n) out[n] = m[0].match(/value="([^"]*)"/)?.[1] ?? "";
  }
  return out;
}

/** 처리일 이후 검색 본문(내림차순, 100건씩). start 는 1부터 */
export function rulingQuery(hidden: Record<string, string>, since: string, start: number): URLSearchParams {
  const ymd = since.replaceAll("-", "");
  return new URLSearchParams({
    ...hidden,
    $Search_Radio_Target$: "50",
    $Search_Text_Item_All$: "",
    $Search_Combo_Refine_All$: "0",
    $Search_Text_Item_Name$: "",
    $Search_Combo_Refine_Name$: "0",
    $Search_Text_Item_Discription$: "",
    $Search_Combo_Refine_Discription$: "0",
    $Search_Text_Item_CstnoF$: "",
    $Search_Text_Item_CstnoT$: "",
    $Search_Text_Item_EntnoF$: "",
    $Search_Text_Item_EntnoT$: "",
    $Search_Text_Item_Dt$: ymd,
    $Search_Combo_Refine_Dt$: "0",
    $Search_Internal_Dt$: ymd,
    $Search_Internal_Dt_End$: "99999999",
    $Search_Text_Item_SortVal$: "30",
    $Search_Combo_Refine_SortOpt$: "1",
    $Search_Select_Item_Viewcnt$: "100",
    $Search_StartRange$: String(start),
    $Search_EndRange$: String(start + 99),
  });
}

/** 검색 결과 화면 → 전체 건수·줄. 결과 표도 "존재しません"도 없으면 null(화면 모양이 바뀜) */
export function parseRulingList(html: string): { total: number; rows: RulingRow[] } | null {
  if (html.includes("該当する情報は存在しません")) return { total: 0, rows: [] };
  const total = html.match(/([\d,]+)\s*件中の/)?.[1];
  if (!total) return null;
  const rows = [
    ...html.matchAll(
      /<tr><td class='col1'><a href="([^"]+)">([^<]+)<\/a><\/td><td class='col2'>([\s\S]*?)<\/td><td class='col3'>([\s\S]*?)<\/td><td class='col4'>(\d+)<\/td><td class='col5'>(\d{8})<\/td><\/tr>/g,
    ),
  ].map((m) => ({
    url: customsUrl(m[1], CUSTOMS_RULING_RESULT),
    hsCode: m[2].trim(),
    name: plain(m[3]),
    summary: plain(m[4]).slice(0, 300),
    regNo: m[5],
    date: `${m[6].slice(0, 4)}-${m[6].slice(4, 6)}-${m[6].slice(6, 8)}`,
  }));
  return { total: Number(total.replace(/,/g, "")), rows };
}

/** 회답 상세 화면 → 칸들. 표를 못 찾으면 null */
export function parseRulingDetail(html: string): RulingDetail | null {
  const cell = (label: string) => {
    const m = html.match(new RegExp(`<th[^>]*>\\s*${label}\\s*</th>\\s*<td[^>]*>([\\s\\S]*?)</td>`));
    return m ? plain(m[1]) : "";
  };
  const regNo = cell("登録番号");
  if (!regNo) return null;
  const d = cell("処理年月日");
  return {
    regNo,
    customs: cell("税関"),
    date: /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
    name: cell("一般的品名"),
    hsCode: cell("税番"),
    duty: cell("関税率"),
    reason: cell("分類理由").replace(/\s*－+以下余白－+\s*$/, ""),
    laws: cell("法令"),
    other: cell("その他"),
  };
}
