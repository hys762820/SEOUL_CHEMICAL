// 일본 농림수산성(maff.go.jp) 비료 고시·통지 목록 화면 읽기(2026-12-10, 90단계). 요청 없음(글자만 다룬다).
//
// 이용조건(/j/use/link.html): "…権利表記の記載がない限り「公共データ利用規約（第1.0版）」…（PDL1.0）に準拠した利用条件の下で、利用することができます。"
//   출처 "出典:農林水産省ウェブサイト(当該ページのURL)", 가공하면 "編集・加工等を行ったことを記載". 상업 이용은 PDL1.0 원문 "商用利用も可能です".
// robots.txt(2026-12-10): 공사 입찰 파일 폴더 9개만 Disallow. 비료 목록은 허용. PDF 는 받지 않는다(HEAD 도 하지 않음).
//
// 목록 /j/syouan/nouan/kome/k_hiryo/kokuji.html(UTF-8, 서버 HTML, 쪽 넘김 없음): <h2>告示</h2>(23줄)·<h2>通知</h2>(22줄)의 <ul><li>.
//   줄 = "07：" 번호 · 짧은 제목(<strong>) · 원문 PDF 링크("「…」(PDF : 1,063KB)") · "（昭和61年2月22日農林水産省告示第284号）"(처음 고시한 날짜·번호).
//   개정 날짜는 줄에 없다 → 줄의 글자(번호·날짜·제목·PDF 크기)가 바뀌는 것으로 본다(같은 이름의 PDF 를 바꿔 넣으면 크기 글자가 바뀐다).

export const MAFF_HOME = "https://www.maff.go.jp";
export const MAFF_FERT_LIST = `${MAFF_HOME}/j/syouan/nouan/kome/k_hiryo/kokuji.html`;

export type FertSection = "告示" | "通知";
export type FertRow = {
  section: FertSection;
  no: string; // "07"
  shortTitle: string; // 짧은 제목(없으면 빈 글자)
  title: string; // 링크 글자(「…」)
  url: string; // 원문(PDF 등) 주소, 받지 않음
  pdfSize: string; // "1,063KB"(없으면 빈 글자)
  dateRaw: string; // 和暦 원문
  date: string | null; // YYYY-MM-DD
  number: string; // "農林水産省告示第284号"·"60農蚕第54号" 등(없으면 빈 글자)
};

const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
const half = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const ERA: Readonly<Record<string, number>> = { 令和: 2018, 平成: 1988, 昭和: 1925 };

/** "昭和61年2月22日" → 1986-02-22(없는 날짜면 null) */
export function maffEraDate(s: string): string | null {
  const m = half(s).match(/(令和|平成|昭和)\s*(元|\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/);
  if (!m) return null;
  const iso = `${ERA[m[1]] + (m[2] === "元" ? 1 : Number(m[2]))}-${String(m[3]).padStart(2, "0")}-${String(m[4]).padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}

/** 목록 화면 → 告示·通知 줄. 두 칸을 못 찾으면 null(화면 모양이 바뀜) */
export function parseFertList(html: string): FertRow[] | null {
  const out: FertRow[] = [];
  const parts = html.split(/<h2>/).slice(1);
  for (const p of parts) {
    const head = plain(p.slice(0, p.indexOf("</h2>")));
    const section: FertSection | null = head === "告示" ? "告示" : head === "通知" ? "通知" : null;
    if (!section) continue;
    const ul = p.slice(0, p.search(/<\/ul>/) >= 0 ? p.search(/<\/ul>/) : undefined);
    for (const li of ul.matchAll(/<li>([\s\S]*?)<\/li>/g)) {
      const a = li[1].match(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!a) continue;
      const text = plain(li[1]);
      const no = text.match(/^(\d+)\s*[：:]/)?.[1] ?? "";
      const link = plain(a[2]);
      const short = plain(li[1].slice(0, li[1].indexOf("<a "))).replace(/^\d+\s*[：:]\s*/, "");
      const tail = plain(li[1].slice(li[1].indexOf("</a>") + 4));
      const paren = tail.match(/（([^）]*)）/)?.[1] ?? "";
      out.push({
        section,
        no,
        shortTitle: short,
        title: link.replace(/\s*\(\s*PDF\s*:\s*[\d,.]+\s*[KM]B\s*\)\s*$/i, ""),
        url: new URL(a[1], MAFF_FERT_LIST).toString(),
        pdfSize: link.match(/PDF\s*:\s*([\d,.]+\s*[KM]B)/i)?.[1]?.replace(/\s+/g, "") ?? "",
        dateRaw: paren,
        date: maffEraDate(paren),
        number: paren.replace(/^.*?日\s*/, ""),
      });
    }
  }
  return out.some((r) => r.section === "告示") ? out : null;
}
