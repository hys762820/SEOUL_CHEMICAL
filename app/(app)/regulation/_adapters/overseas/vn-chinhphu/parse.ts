// 베트남 정부 포털 법령 초안 의견수렴(chinhphu.vn/du-thao-vbqppl) 화면 읽기(2026-12-10, 11단계). 요청 없음(글자만 다룬다).
//
// - 목록 https://chinhphu.vn/du-thao-vbqppl(ASP.NET): 한 화면에 "CÁC DỰ THẢO VĂN BẢN ĐANG LẤY Ý KIẾN"(의견수렴 중, 쪽 넘김 없음)과
//   "… ĐÃ HẾT HẠN LẤY Ý KIẾN"(마감, 10건씩, __doPostBack('…grvDocsList2','Page$N')). 줄: 제목 → "Ngày bắt đầu: dd/mm/yyyy" →
//   "Ngày kết thúc: dd/mm/yyyy" → 조회 수 → "Xem toàn văn"(상세) → 첨부(datafiles.chinhphu.vn/cpp/files/…) → "Xem các góp ý"(줄 끝).
//   날짜에 시각·시간대는 없다. 2011년 무렵 옛 줄은 시작일이 비어 있다.
// - 상세 /du-thao-vbqppl/<슬러그>-<번호>: "제목 | (dd-mm-yyyy) 게시일 | 소개 문장 | Xem toàn văn | Các file đính kèm | …". 담당 부처는 정해진 칸이 없고
//   소개 문장 맨 앞("Bộ Tài chính đang dự thảo …", "Bộ Nội vụ đang xin ý kiến …")에서만 읽는다. 마감이면 "Dự thảo này đã hết hạn lấy góp ý!".
// - 첨부는 이름·공식 링크만 읽는다(받지 않음).

import { decodeHtml } from "../common";

export const CHINHPHU_HOME = "https://chinhphu.vn";
export const CHINHPHU_DRAFT_LIST = `${CHINHPHU_HOME}/du-thao-vbqppl`;
/** 마감 표 쪽 넘김 postback 대상 */
export const CHINHPHU_CLOSED_GRID = "ctrl_190849_102$grvDocsList2";

export type DraftAttachment = { name: string; url: string };
/** 목록 한 줄 */
export type DraftListItem = {
  id: string; // 상세 주소 끝 번호(중복 제거 기준)
  url: string;
  title: string;
  commentFrom: string | null; // 의견수렴 시작일 YYYY-MM-DD(비면 null, 게시일로 채우지 않음)
  commentTo: string | null; // 마감일(원문 값 그대로, 예: 7970 의 2027-12-11)
  commentFromRaw: string | null;
  commentToRaw: string | null;
  status: "open" | "closed"; // 포털 목록 구분(의견수렴 중 표 / 마감 표)
  attachments: DraftAttachment[];
};
export type DraftListPage = {
  open: DraftListItem[];
  closed: DraftListItem[];
  currentPage: number | null; // 마감 표의 지금 쪽
  hasNextPage: boolean;
  formFields: Record<string, string>; // 다음 쪽 postback 에 쓸 숨은 칸
};
export type DraftDetail = { id: string; title: string; postedOn: string | null; intro: string; agency: string | null; expired: boolean };

/** 베트남어 글자에 쓰이는 라틴 이름 문자(&agrave; 등, 상세 화면 소개 문장에 나옴). 공용 decodeHtml 이 풀지 않는 것만 */
const LATIN: Readonly<Record<string, string>> = Object.fromEntries(
  [
    ["a", "àáâãả"],
    ["e", "èéê"],
    ["i", "ìí"],
    ["o", "òóôõ"],
    ["u", "ùú"],
    ["y", "ý"],
  ].flatMap(([base, chars]) => {
    const names = { à: "grave", á: "acute", â: "circ", ã: "tilde", è: "grave", é: "acute", ê: "circ", ì: "grave", í: "acute", ò: "grave", ó: "acute", ô: "circ", õ: "tilde", ù: "grave", ú: "acute", ý: "acute" } as Record<string, string>;
    return [...chars].filter((c) => names[c]).flatMap((c) => [
      [`${base}${names[c]}`, c],
      [`${base.toUpperCase()}${names[c]}`, c.toUpperCase()],
    ]);
  }),
);
export const decodeVi = (s: string) => decodeHtml(s).replace(/&([A-Za-z]+);/g, (m, n: string) => LATIN[n] ?? m);

const text = (html: string) =>
  decodeVi(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " | "))
    .replace(/\s+/g, " ")
    .replace(/(\s*\|\s*)+/g, " | ");

/** dd/mm/yyyy 또는 dd-mm-yyyy → YYYY-MM-DD(없는 날짜면 null) */
export function vnDay(v: string | null | undefined): string | null {
  const m = String(v ?? "").match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

/** 줄 묶음(제목 … "Xem các góp ý") → 목록 줄들 */
function itemsOf(section: string, status: DraftListItem["status"]): DraftListItem[] {
  const out: DraftListItem[] = [];
  const seen = new Set<string>();
  for (const blk of section.split(/Xem các góp ý\s*<\/a>/).slice(0, -1)) {
    const links = [...blk.matchAll(/href="\/?(du-thao-vbqppl\/[^"]*-(\d+))"/g)];
    if (!links.length) continue;
    const [, path, id] = links[links.length - 1];
    if (seen.has(id)) continue;
    seen.add(id);
    const t = text(blk);
    const pre = t.split("Ngày bắt đầu")[0];
    const skip = new Set(["Xem toàn văn", "DỰ THẢO", "TẢI VỀ", "TRÍCH YẾU DỰ THẢO", "Trích yếu dự thảo", "TẬP TIN", "Xem các góp ý", "Gửi góp ý"]);
    const segs = pre.split("|").map((x) => x.trim()).filter((x) => x && !skip.has(x) && !/^CÁC DỰ THẢO VĂN BẢN/.test(x));
    const from = t.match(/Ngày bắt đầu:[\s|]*([0-9/]+)/)?.[1] ?? null;
    const to = t.match(/Ngày kết thúc:[\s|]*([0-9/]+)/)?.[1] ?? null;
    const attachments: DraftAttachment[] = [];
    for (const m of blk.matchAll(/href=['"](https?:\/\/datafiles\.chinhphu\.vn\/cpp\/files\/[^'"]+)['"]/g)) {
      const url = decodeVi(m[1]);
      if (attachments.some((a) => a.url === url)) continue;
      attachments.push({ url, name: decodeVi(decodeURIComponent(url.split("/").pop() ?? url)) });
    }
    out.push({
      id,
      url: `${CHINHPHU_HOME}/${path}`,
      title: segs[segs.length - 1] ?? "",
      commentFrom: vnDay(from),
      commentTo: vnDay(to),
      commentFromRaw: from,
      commentToRaw: to,
      status,
      attachments,
    });
  }
  return out;
}

/** 목록 화면 → 의견수렴 중·마감 줄, 쪽 정보, 다음 postback 숨은 칸. 두 표를 못 찾으면 null(화면 모양이 바뀜·사람 확인 화면 등) */
export function parseDraftList(html: string): DraftListPage | null {
  const a = html.indexOf("CÁC DỰ THẢO VĂN BẢN ĐANG LẤY");
  const b = html.indexOf("ĐÃ HẾT HẠN LẤY Ý KIẾN");
  if (a < 0 || b < 0) return null;
  const pagerAt = html.indexOf("grid-pager", b);
  const closedSec = html.slice(b, pagerAt > 0 ? pagerAt : undefined);
  const pager = pagerAt > 0 ? html.slice(pagerAt, pagerAt + 4000) : "";
  const current = Number(pager.match(/<span>(\d+)<\/span>/)?.[1] ?? "") || null;
  const pages = [...pager.matchAll(/Page\$(\d+)/g)].map((m) => Number(m[1]));
  const formFields: Record<string, string> = {};
  const form = html.match(/<form[^>]*action="\/du-thao-vbqppl"[\s\S]*?<\/form>/)?.[0] ?? "";
  for (const m of form.matchAll(/<input[^>]*>/g)) {
    const name = m[0].match(/name="([^"]*)"/)?.[1];
    const type = m[0].match(/type="([^"]*)"/)?.[1] ?? "text";
    if (!name || type === "submit" || type === "image") continue;
    formFields[name] = decodeVi(m[0].match(/value="([^"]*)"/)?.[1] ?? "");
  }
  return {
    open: itemsOf(html.slice(a, b), "open"),
    closed: itemsOf(closedSec, "closed"),
    currentPage: current,
    hasNextPage: current != null && (pages.some((p) => p > current) || /Page\$(?:Next|Last)/.test(pager)),
    formFields,
  };
}

/** 소개 문장 맨 앞의 기관 이름("Bộ Tài chính đang dự thảo …"). 기관 이름 모양이 아니면 null(부처 미확인) */
export function agencyOfIntro(intro: string): string | null {
  const m = intro.match(/^\s*(.{2,90}?)\s+(?:đang|đã)\s+(?:dự thảo|xây dựng|soạn thảo|chủ trì|xin ý kiến|lấy ý kiến|tổ chức lấy ý kiến)/i);
  if (!m) return null;
  const name = m[1].trim();
  // \b 는 "Bộ" 끝의 "ộ" 를 단어 글자로 보지 않아 쓰지 않는다(뒤가 빈칸이거나 끝)
  return /^(Bộ|Ủy ban|Uỷ ban|Ngân hàng|Thanh tra|Văn phòng|Cơ quan|Tổng cục|Cục|Hội đồng|Viện|Kiểm toán|Tòa án|Toà án|Chính phủ|Đài|Thông tấn|Ban)(?=\s|$)/iu.test(name) ? name : null;
}

/** 상세 화면 → 게시일·소개·부처·마감 표시. 제목·게시일 줄을 못 찾으면 null */
export function parseDraftDetail(html: string, id: string): DraftDetail | null {
  const t = text(html);
  const m = t.match(/Lấy ý kiến nhân dân về dự thảo VBQPPL \| (.+?) \| \((\d{2}-\d{2}-\d{4})\) \| (.+?) \| Xem toàn văn/);
  if (!m) return null;
  return { id, title: m[1].trim(), postedOn: vnDay(m[2]), intro: m[3].trim(), agency: agencyOfIntro(m[3]), expired: /hết hạn lấy góp ý/i.test(t) };
}
