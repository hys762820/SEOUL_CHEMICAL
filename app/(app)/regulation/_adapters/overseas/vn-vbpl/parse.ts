// 베트남 국가 법률 데이터베이스(vbpl.vn, 법무부) 화면 읽기(2026-12-10, 12단계). 요청 없음(글자만 다룬다).
//
// 이용 근거: 시행령 52/2015/NĐ-CP(국가 법률 데이터베이스, 2023 개정) 제18조 2항 "기관·조직·개인은 이 DB 의 문서를 무료로 활용·사용할 권리가 있다".
// robots.txt(2026-12-10): Allow: / · Disallow: /api/ · Disallow: /Pages/ → 사이트맵(/sitemap.xml, /sitemap/N.xml)과 상세 화면(/van-ban/chi-tiet/…) HTML 만 쓴다.
//
// - 사이트맵 색인: "Trang tĩnh"(0) · "Trung ương"(1·2) · "Địa phương"(3·4). 중앙만 쓴다. 파일마다 5,000줄, lastmod 가 최근인 순서
//   (2026-12-10: 중앙 1만 줄 = 최근에 고친 중앙 문서 1만 건. 오래 안 고친 문서는 사이트맵에서 빠진다).
// - 상세 화면: Next.js 데이터(self.__next_f.push) 안 initialDoc 에 docNum·title·issueDate·effFrom·effStatus{name,code}·updatedDate(베트남 시간).
//   효력 종료일 칸은 없고, documentRelatedList 는 부록 파일 목록(APPENDIX)뿐이다. 개정·대체 관계·효력 이력은 /api/ 로만 채워져 쓰지 않는다.

export const VBPL_HOME = "https://vbpl.vn";
export const VBPL_SITEMAP_INDEX = `${VBPL_HOME}/sitemap.xml`;
/** 색인을 못 읽을 때 쓰는 중앙 사이트맵(2026-12-10 색인 그대로) */
export const VBPL_CENTRAL_DEFAULT = [`${VBPL_HOME}/sitemap/1.xml`, `${VBPL_HOME}/sitemap/2.xml`];

export type SitemapEntry = { url: string; slug: string; id: string; lastmod: string | null };

export type VbplDoc = {
  id: string;
  docNum: string;
  title: string;
  issueDate: string | null; // YYYY-MM-DD
  effFrom: string | null; // YYYY-MM-DD
  effStatus: string | null; // 원문 이름(예 "Còn hiệu lực"), 없으면 null
  effStatusCode: string | null;
  updatedAt: string | null; // ISO(베트남 시간 +07:00 으로 읽음)
  consolidated: boolean;
};

/** 막힌 주소(robots Disallow)인지. 이 출처는 이런 주소를 어떤 경우에도 부르지 않는다 */
export function isBlockedVbplPath(url: string): boolean {
  const u = new URL(url);
  return u.hostname !== "vbpl.vn" || /^\/(api|Pages)(\/|$)/i.test(u.pathname);
}

/** 색인 → 중앙 사이트맵 주소들("Trung ương" 주석과 "Địa phương" 주석 사이). 모양이 다르면 기본값 */
export function centralSitemaps(indexXml: string): string[] {
  const a = indexXml.indexOf("Trung ương");
  const b = indexXml.indexOf("Địa phương");
  if (a < 0 || b < a) return VBPL_CENTRAL_DEFAULT;
  const locs = [...indexXml.slice(a, b).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).filter((u) => !isBlockedVbplPath(u));
  return locs.length ? locs : VBPL_CENTRAL_DEFAULT;
}

/** 사이트맵 파일 → 줄들(상세 화면 주소만) */
export function parseSitemap(xml: string): SitemapEntry[] {
  const out: SitemapEntry[] = [];
  for (const m of xml.matchAll(/<url>\s*<loc>\s*([^<\s]+)\s*<\/loc>\s*(?:<lastmod>\s*([^<\s]+)\s*<\/lastmod>)?/g)) {
    const url = m[1];
    const slug = url.match(/\/van-ban\/chi-tiet\/([^/?#]+)$/)?.[1];
    if (!slug || url.includes("/en/")) continue;
    const id = slug.match(/--([0-9a-f-]+)$/i)?.[1] ?? slug;
    out.push({ url, slug, id, lastmod: m[2] ? m[2].slice(0, 10) : null });
  }
  return out;
}

const fold = (s: string) =>
  s
    .replace(/[Рр]/g, "P") // 키릴 "Р·р"(문서 번호에 섞여 들어옴, 예 432/2026/NĐ-CР)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();

/** 문서 번호 → 주소 조각("60/2026/TT-BYT" → "60-2026-tt-byt") */
export function docNoSlug(docNo: string): string {
  return fold(docNo)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** 제목 → 주소 조각(사이트맵 slug 와 같은 규칙: 성조 빼고 소문자, 글자·숫자 아닌 것은 "-") */
export function titleSlug(title: string): string {
  return fold(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * 주소가 이 문서 번호의 상세 화면인지: slug 가 "<종류>-(so-)<번호>-" 로 시작해야 한다.
 * 번호가 slug 안 어딘가에만 있으면 아니다(예: "28-2026-nd-cp" 는 428/2026·128/2026 에도, 통합본 제목 속 "nghi-dinh-so-25-2026-nd-cp" 에도 들어 있다).
 */
export function slugIsDoc(slug: string, docNo: string): boolean {
  if (slug.startsWith("van-ban-hop-nhat-")) return false;
  const key = docNoSlug(docNo);
  if (!key) return false;
  return new RegExp(`^(?:[a-z]+-){1,4}?(?:so-)?${key.replace(/-/g, "\\-")}-`).test(slug);
}

const KIND_SLUG: Readonly<Record<string, string>> = {
  "nghi-dinh": "NĐ",
  "thong-tu": "TT",
  "quyet-dinh": "QĐ",
  "nghi-quyet": "NQ",
  "thong-tu-lien-tich": "TTLT",
  luat: "Luật",
};

/** 통합본(VBHN) slug → 번호·종류·본문 제목 조각. 통합본이 아니면 null */
export function vbhnOfSlug(slug: string): { no: string; kind: string | null; titleSlug: string } | null {
  const m = slug.replace(/--[0-9a-f-]+$/i, "").match(/^van-ban-hop-nhat-(?:so-)?(\d+)-vbhn-([a-z]+)-(.+)$/);
  if (!m) return null;
  const rest = m[3];
  const kindKey = Object.keys(KIND_SLUG)
    .sort((a, b) => b.length - a.length)
    .find((k) => rest.startsWith(`${k}-`));
  return { no: `${m[1]}/VBHN-${m[2].toUpperCase()}`, kind: kindKey ?? null, titleSlug: kindKey ? rest.slice(kindKey.length + 1) : rest };
}

/** 우리 문서 번호의 종류 기호(TT·NĐ·QĐ·NQ·TTLT) */
export function docNoKind(docNo: string): string | null {
  const m = docNo.replace(/[Рр]/g, "P").match(/\/(TTLT|TT|NĐ|ND|QĐ|QD|NQ)\b/i);
  if (!m) return null;
  return m[1].toUpperCase().replace("ND", "NĐ").replace("QD", "QĐ");
}

/**
 * 통합본이 우리 문서의 통합본인지(slug 기준): 종류가 같고, 통합본 slug 의 제목 부분이 우리 제목 slug 와 같다.
 * 예: 33/VBHN-BCT "thong-tu-quy-dinh-mot-so-bien-phap-thi-hanh-luat-hoa-chat-va-nghi-dinh-so-25-2026-nd-cp-…" ↔ 02/2026/TT-BCT 제목.
 */
export function vbhnMatches(slug: string, docNo: string, title: string): boolean {
  const v = vbhnOfSlug(slug);
  if (!v || !v.kind) return false;
  const kind = docNoKind(docNo);
  if (!kind || KIND_SLUG[v.kind] !== kind) return false;
  const ours = titleSlug(title);
  return ours.length >= 20 && v.titleSlug === ours;
}

const vnTime = (s: unknown): string | null => {
  const v = typeof s === "string" ? s.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) return null;
  const t = Date.parse(`${v.slice(0, 19)}+07:00`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const day = (s: unknown): string | null => (typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);

/** 상세 화면 HTML → initialDoc 값. 못 찾으면 null(화면 모양이 바뀜·사람 확인 화면 등) */
export function parseVbplDetail(html: string): VbplDoc | null {
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    if (!m[1].includes("initialDoc")) continue;
    let s: string;
    try {
      s = JSON.parse(m[1]) as string;
    } catch {
      continue;
    }
    const i = s.indexOf('"initialDoc":');
    if (i < 0) continue;
    const start = i + '"initialDoc":'.length;
    let depth = 0;
    let k = start;
    for (; k < s.length; k++) {
      const c = s[k];
      if (c === '"') {
        k++;
        while (k < s.length && s[k] !== '"') k += s[k] === "\\" ? 2 : 1;
        continue;
      }
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) break;
    }
    let d: Record<string, unknown>;
    try {
      d = JSON.parse(s.slice(start, k + 1)) as Record<string, unknown>;
    } catch {
      return null;
    }
    const st = (d.effStatus ?? null) as { name?: unknown; code?: unknown } | null;
    const name = st && typeof st.name === "string" && st.name.trim() ? st.name.trim() : null;
    return {
      id: String(d.id ?? ""),
      docNum: String(d.docNum ?? ""),
      title: String(d.title ?? ""),
      issueDate: day(d.issueDate),
      effFrom: day(d.effFrom),
      effStatus: name,
      effStatusCode: name && st && typeof st.code === "string" ? st.code : null,
      updatedAt: vnTime(d.updatedDate),
      consolidated: d.isConsolidatedDocument === true,
    };
  }
  return null;
}

/** 두 문서 번호가 같은지(키릴 Р·성조·대소문자 무시) */
export function sameDocNo(a: string, b: string): boolean {
  return docNoSlug(a) === docNoSlug(b) && docNoSlug(a) !== "";
}
