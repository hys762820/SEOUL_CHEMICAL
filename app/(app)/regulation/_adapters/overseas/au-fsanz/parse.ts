// 호주·뉴질랜드 식품기준청(FSANZ) RSS 4개 읽기(2026-12-10, 102단계). RSS 에 상세 화면 본문이 함께 와서 상세는 열지 않는다.
//
// 모양(2026-12-10 확인): <item><title>A1371 - …</title><link>…</link><description>(HTML: 작성 직원 계정 span·작성 시각·"Published <time>4 December 2026</time>"·본문)</description>
//   <dc:creator>직원 계정</dc:creator></item>. 직원 계정(field--name-uid, dc:creator)은 읽는 단계에서 뺀다(저장·화면 없음).
// 회람(Notification Circular): 본문이 제목(<h3>~<h6>, 회람마다 다름) 단위 칸 — "Call for submissions"(… by 11:59pm (Canberra time) 23 December 2026.), "Approval - Food Ministers' Meeting notification",
//   "New applications and proposals" 등. 칸마다 <li><a href="…/applications/a1357-…">A1357 - 제목</a></li>.
// 관보 개정(Gazette notice): "These amendments result from the following applications:" 아래 같은 모양의 <li>.

import { decodeHtml } from "../common";

export type FsanzFeedKey = "applications" | "proposals" | "circulars" | "gazette";
export const FSANZ_HOST = "www.foodstandards.gov.au";
export const FSANZ_FEEDS: Readonly<Record<FsanzFeedKey, { path: string; nameKo: string }>> = {
  applications: { path: "/applications-rss.xml", nameKo: "신청" },
  proposals: { path: "/proposals-rss.xml", nameKo: "제안" },
  circulars: { path: "/notification-rss.xml", nameKo: "회람" },
  gazette: { path: "/gazetter-rss.xml", nameKo: "관보 개정" },
};
export const FSANZ_FEED_KEYS = Object.keys(FSANZ_FEEDS) as FsanzFeedKey[];
export const fsanzFeedUrl = (k: FsanzFeedKey) => `https://${FSANZ_HOST}${FSANZ_FEEDS[k].path}`;

/** 회람·관보에서 번호가 나온 칸의 단계: consult = 의견 수렴, approval = 승인, accepted = 접수(행정 평가 완료), gazette = 관보 게재, other */
export type FsanzStage = "consult" | "approval" | "accepted" | "gazette" | "other";
export type FsanzRef = { num: string; title: string; url: string | null; stage: FsanzStage; deadline: string | null };
export type FsanzItem = {
  /** 짧은 열쇠(같은 글을 한 번만 보려고, 상태에 기억): 신청·제안 = 번호(A1371), 회람 = NC424-26, 관보 개정 = AM253, 못 읽으면 link */
  id: string;
  /** 신청·제안 번호(A1371·P1067·M1024). 회람·관보 글은 null */
  num: string | null;
  title: string;
  /** 게시일(화면 "Published 4 December 2026") YYYY-MM-DD */
  published: string | null;
  url: string;
  /** 본문 글자(직원 계정 뺀 것). 맞춤에만 쓰고 저장하지 않는다 */
  body: string;
  /** 회람·관보: 본문에 나온 번호와 그 칸의 단계·마감일 */
  refs: FsanzRef[];
};

const MORE: Record<string, string> = { rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", eacute: "é" };
const decode = (s: string) => decodeHtml(s.replace(/&([a-z]+);/gi, (m, n: string) => MORE[n.toLowerCase()] ?? m));
export const fsanzText = (html: string) =>
  decode(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** "4 December 2026" → 2026-12-04. 못 읽으면 null */
export function fsanzDate(s: string | null | undefined): string | null {
  const m = String(s ?? "").match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);
  if (!m) return null;
  const mo = MONTHS.indexOf(m[2].toLowerCase());
  return mo < 0 ? null : `${m[3]}-${String(mo + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** 번호: "A1371 - …", 예전 제목 "Application A1016 - …"·"Proposal P1053 - …" */
const NUM = /^\s*(?:Application|Proposal)?\s*([APM]\d{3,4})\b/i;
/** 직원 계정 칸(field--name-uid)과 작성 시각 칸을 뺀 설명 HTML */
const stripStaff = (desc: string) =>
  desc.replace(/<span\b[^>]*field--name-uid[\s\S]*?<\/span>\s*<\/span>/gi, " ").replace(/<span\b[^>]*field--name-created[^>]*>[\s\S]*?<\/span>/gi, " ");

function stageOf(heading: string): FsanzStage {
  if (/call for submissions|consultation paper/i.test(heading)) return "consult";
  if (/^\s*approval\b/i.test(heading)) return "approval";
  if (/^\s*gazette\b/i.test(heading)) return "gazette";
  if (/new applications and proposals/i.test(heading)) return "accepted";
  return "other";
}

/** 설명 HTML 에서 번호 목록(<li><a>번호 - 제목</a>)을 칸(<h2>~<h6> 제목)별 단계와 함께 */
export function fsanzRefs(descHtml: string, gazette: boolean): FsanzRef[] {
  const out: FsanzRef[] = [];
  const parts = gazette ? [{ heading: "", html: descHtml }] : descHtml.split(/<h[2-6]\b[^>]*>/i).map((p, i) => (i === 0 ? { heading: "", html: p } : { heading: fsanzText(p.split(/<\/h[2-6]>/i)[0]), html: p }));
  for (const p of parts) {
    const stage: FsanzStage = gazette ? "gazette" : stageOf(p.heading);
    // "… by 11:59pm (Canberra time) 23 December 2026." / "… (Canberra time) Monday 13 April 2026."
    const dl = fsanzText(p.html).match(/by\s+11:59\s*pm\s*\((?:Canberra|AEST|AEDT)[^)]*\)\s*(?:[A-Za-z]+day,?\s+)?(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
    const deadline = stage === "consult" && dl ? fsanzDate(dl[1]) : null;
    for (const m of p.html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)) {
      const a = m[1].match(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const text = fsanzText(a ? a[2] : m[1]);
      const n = text.match(NUM);
      if (!n) continue;
      out.push({ num: n[1].toUpperCase(), title: text, url: a ? a[1] : null, stage, deadline });
    }
  }
  return out;
}

/** RSS 글자 → 글 목록. 모양이 아니면 null */
export function parseFsanzFeed(key: FsanzFeedKey, xml: string): FsanzItem[] | null {
  if (!/<rss\b/i.test(xml) || !/<channel>/i.test(xml)) return null;
  const out: FsanzItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const it = m[1];
    const title = fsanzText(decode(it.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? ""));
    const link = (it.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "").trim();
    if (!title || !link) continue;
    const desc = stripStaff(decode(it.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? ""));
    const published = fsanzDate(desc.match(/Published\s*<time\b[^>]*>([^<]+)<\/time>/i)?.[1]);
    const body = fsanzText(desc.replace(/<div\b[^>]*id="publish-date"[\s\S]*?<\/div>/i, " "));
    const num = key === "applications" || key === "proposals" ? (title.match(NUM)?.[1]?.toUpperCase() ?? null) : null;
    const nc = title.match(/Notification Circular\s+([\d-]+)/i)?.[1];
    const am = title.match(/Amendment\s+No\.?\s*(\d+)/i)?.[1];
    const id = num ?? (key === "circulars" && nc ? `NC${nc}` : key === "gazette" && am ? `AM${am}` : link);
    out.push({ id, num, title, published, url: link, body, refs: key === "circulars" || key === "gazette" ? fsanzRefs(desc, key === "gazette") : [] });
  }
  return out;
}
