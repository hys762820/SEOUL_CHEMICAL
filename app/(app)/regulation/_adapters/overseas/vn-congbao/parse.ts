// 베트남 정부 전자관보(congbao.chinhphu.vn) 읽기 도구(2026-12-08, 63단계). 요청 없이 받은 글자만 읽는다(시험에서도 같이 쓴다).
// - RSS /cac-van-ban-moi-ban-hanh.rss: <item> 마다 description(제목) · pubDate(발행일) · link(/van-ban/<종류>-so-<번호>-<id>.htm).
//   번호·종류·기관은 link 의 주소 이름에서 읽는다(예 "nghi-dinh-so-417-2026-nd-cp-471900" → Nghị định, 417/2026/NĐ-CP, 정부(CP)).
// - 게재 문서 목록 /van-ban-dang-cong-bao/trang-{N}.htm(10건씩): 한 줄 = Ký hiệu(번호) · 제목("Nghị định số 417/2026/NĐ-CP …") ·
//   "Công báo số N ngày YYYY-MM-DD"(게재 관보) · "Ban hành: dd/mm/yyyy"(발행일, 없는 줄도 있음) · 링크.
//   제목 앞 "<종류> số <번호> " 는 떼어 RSS 제목과 같은 모양으로 둔다(같은 문서가 매일·올해 이력에서 같은 제목).
// 저장하는 것은 제목·번호·종류·기관·발행일·링크뿐이다(본문·PDF 를 받지 않는다).

import { decodeHtml } from "../common";
import type { OverseasDoc } from "../common";

export const CONGBAO_HOME = "https://congbao.chinhphu.vn";
export const CONGBAO_RSS = `${CONGBAO_HOME}/cac-van-ban-moi-ban-hanh.rss`;
/** 게재 문서 목록 N쪽(1쪽은 /van-ban-dang-cong-bao.htm) */
export function congbaoListPage(n: number): string {
  return n <= 1 ? `${CONGBAO_HOME}/van-ban-dang-cong-bao.htm` : `${CONGBAO_HOME}/van-ban-dang-cong-bao/trang-${n}.htm`;
}

/** 주소 이름 앞부분 → 베트남어 종류(화면 한국어 이름은 overseas-doc-kinds.ts). 표에 없으면 주소 이름 그대로 */
const VI_KIND_BY_SLUG: Readonly<Record<string, string>> = {
  "nghi-dinh": "Nghị định",
  "thong-tu": "Thông tư",
  "thong-tu-lien-tich": "Thông tư liên tịch",
  "quyet-dinh": "Quyết định",
  "nghi-quyet": "Nghị quyết",
  "nghi-quyet-lien-tich": "Nghị quyết liên tịch",
  luat: "Luật",
  "phap-lenh": "Pháp lệnh",
  lenh: "Lệnh",
  "chi-thi": "Chỉ thị",
  "van-ban-hop-nhat": "Văn bản hợp nhất",
  "cong-dien": "Công điện",
  "hien-phap": "Hiến pháp",
  "thong-bao": "Thông báo",
  "cong-van": "Công văn",
  "huong-dan": "Hướng dẫn",
};

/** 번호 약칭의 대소문자·Đ(주소 이름에는 소문자·d 로만 있다). 표에 없으면 대문자 */
const CODE_CASE: Readonly<Record<string, string>> = { nd: "NĐ", qd: "QĐ", ttg: "TTg", bgddt: "BGDĐT", dct: "ĐCT" };

/** 문서 번호 비교용(대소문자·Đ/D·기호 무시): "417/2026/NĐ-CP" = "417-2026-nd-cp" */
export function normDocNo(no: string | null | undefined): string {
  return String(no ?? "")
    .replace(/[đĐ]/g, "d")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** 번호의 기관 약칭(마지막 부분): "417/2026/NĐ-CP" → "CP", "120/2026/VBHN-NĐ-NHNN" → "NHNN", "57/2026/QH15" → "QH15" */
export function agencyCodeOf(no: string): string {
  const tail = no.split("/").pop() ?? "";
  return tail.split("-").pop() ?? "";
}

/** 문서 번호의 기관 약칭 → 한국어 이름(화면 발행 기관). 표에 없으면 약칭 그대로 */
const AGENCY_KO: Readonly<Record<string, string>> = {
  CP: "정부",
  TTG: "총리",
  BCT: "산업무역부",
  BTC: "재정부",
  BNNMT: "농업환경부",
  BYT: "보건부",
  BKHCN: "과학기술부",
  NHNN: "국가은행",
  BQP: "국방부",
  BCA: "공안부",
  BXD: "건설부",
  BTP: "법무부",
  BNV: "내무부",
  BNG: "외교부",
  BGDDT: "교육훈련부",
  BVHTTDL: "문화체육관광부",
  BDTTG: "민족종교부",
  VPCP: "정부사무처",
  VPQH: "국회사무처",
  TTCP: "정부감찰원",
  KTNN: "국가감사원",
  TANDTC: "최고인민법원",
  VKSNDTC: "최고인민검찰원",
};

/** 발행 기관 화면 글자: "산업무역부(BCT)". 국회(QH15)·국회 상임위(UBTVQH15)도 */
export function congbaoAgencyKo(numberOrCode: string): string {
  const code = numberOrCode.includes("/") ? agencyCodeOf(numberOrCode) : numberOrCode;
  const key = normDocNo(code);
  if (/^UBTVQH\d*$/.test(key)) return `국회 상임위원회(${code})`;
  if (/^QH\d*$/.test(key)) return `국회(${code})`;
  const ko = AGENCY_KO[key];
  return ko ? `${ko}(${code})` : code;
}

/** 링크 주소 → 문서 id·종류(베트남어)·번호. 주소 모양이 다르면 null */
export function slugInfo(url: string): { id: string; kindVi: string; number: string } | null {
  const m = url.match(/\/van-ban\/([a-z0-9-]+?)-(\d+)\.htm/);
  if (!m) return null;
  const [, slug, id] = m;
  const at = slug.indexOf("-so-");
  if (at < 0) return { id, kindVi: VI_KIND_BY_SLUG[slug] ?? slug, number: "" };
  const kindSlug = slug.slice(0, at);
  const parts = slug.slice(at + 4).split("-").filter(Boolean);
  const num = parts[0] ?? "";
  const year = /^\d{4}$/.test(parts[1] ?? "") ? parts[1] : null;
  const codes = parts.slice(year ? 2 : 1).map((c) => CODE_CASE[c] ?? c.toUpperCase());
  const number = [num, year, codes.join("-")].filter(Boolean).join("/");
  return { id, kindVi: VI_KIND_BY_SLUG[kindSlug] ?? kindSlug, number };
}

/** doc_type 칸: "417/2026/NĐ-CP · Nghị định"(번호 · 종류, 오스트리아·인도 관보와 같은 모양) */
export function congbaoDocType(number: string, kindVi: string): string {
  return `${number} · ${kindVi}`;
}

/** 목록 제목 앞 "<종류> số <번호> " 를 떼고 첫 글자를 대문자로(RSS 제목과 같은 모양). 떼지 못하면 그대로 */
export function stripTitlePrefix(title: string): string {
  const m = title.match(/^[^\d]{2,40}?\s+số\s+\S+\s+/u);
  if (!m) return title.trim();
  const rest = title.slice(m[0].length).trim();
  return rest ? rest[0].toLocaleUpperCase("vi") + rest.slice(1) : title.trim();
}

/** RSS 날짜("Tue, 01 Dec 2026 00:00:00 GMT") → YYYY-MM-DD */
function rssDay(v: string): string | null {
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}

function docOf(url: string, title: string, publishedOn: string | null, numberFromPage?: string): OverseasDoc | null {
  const s = slugInfo(url);
  if (!s || !title) return null;
  const number = numberFromPage?.trim() || s.number;
  return {
    docKey: s.id,
    title,
    docType: congbaoDocType(number, s.kindVi),
    issuer: congbaoAgencyKo(number), // "산업무역부(BCT)"(화면 발행 기관)
    publishedOn,
    effectiveOn: null, // 상세를 열지 않아 시행일은 모른다(화면 "-")
    url: url.startsWith("http") ? url : `${CONGBAO_HOME}${url}`,
  };
}

/** RSS 한 장 → 문서들 */
export function parseCongbaoRss(xml: string): OverseasDoc[] {
  const out: OverseasDoc[] = [];
  for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const desc = item.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/)?.[1] ?? "";
    const title = decodeHtml(desc.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const link = item.match(/<link>\s*([^<\s]+)\s*<\/link>/)?.[1] ?? "";
    const doc = docOf(link, title, rssDay(item.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? ""));
    if (doc) out.push(doc);
  }
  return out;
}

/**
 * 목록 한 쪽 → 문서들, 그 쪽의 가장 늦은 게재 관보 날짜, 가장 늦은 발행일(Ban hành 칸이 있는 줄만).
 * 목록은 발행일 최신 순이다(게재 관보 날짜 순이 아님, 2026-12-08 255쪽 시험). 쪽 넘김은 발행일로 멈춘다.
 */
export function parseCongbaoList(html: string): { docs: OverseasDoc[]; newestIssueDay: string | null; newestIssuedOn: string | null } {
  const s = html.replace(/<svg[\s\S]*?<\/svg>/g, "");
  const docs: OverseasDoc[] = [];
  let newest: string | null = null;
  let newestIssued: string | null = null;
  for (const part of s.split(/<div class="item--vb[^"]*" data-id="/).slice(1)) {
    const block = part.slice(0, 8000);
    const text = decodeHtml(block.replace(/<[^>]+>/g, "|")).replace(/\s+/g, " ");
    const number = text.match(/Ký hiệu:\s*([^|]+)/)?.[1]?.trim() ?? "";
    const a = block.match(/<a[^>]+href="(\/van-ban\/[^"#]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const fullTitle = decodeHtml(a[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const issue = text.match(/Công báo số [0-9A-Za-z-]+ ngày (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const issued = text.match(/Ban hành:\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if (issue && (!newest || issue > newest)) newest = issue;
    const issuedOn = issued ? `${issued[3]}-${issued[2]}-${issued[1]}` : null;
    if (issuedOn && (!newestIssued || issuedOn > newestIssued)) newestIssued = issuedOn;
    const doc = docOf(a[1], stripTitlePrefix(fullTitle), issued ? `${issued[3]}-${issued[2]}-${issued[1]}` : issue, number);
    if (doc) docs.push(doc);
  }
  return { docs, newestIssueDay: newest, newestIssuedOn: newestIssued };
}
