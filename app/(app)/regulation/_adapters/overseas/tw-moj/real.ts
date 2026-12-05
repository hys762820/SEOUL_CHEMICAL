// 실제 구현: 대만 法務部 全國法規資料庫(law.moj.gov.tw) 법령 화면, 법령 묶음 감시(2026-12-05, 36단계). 캐나다(ca-justice)와 같은 방식.
// - robots.txt: `Disallow: /` + `Allow: /LawClass/LawAll.aspx`(법령 하나 전체 조문 화면)·`/News/NewsDetail.aspx`·`/SearchEngineSitemap.aspx`.
//   그래서 법령마다 LawAll.aspx?pcode=<코드> 화면 1번만 연다. /api/(Open API 파일)와 LawGetFile.ashx(附檔 PDF)는 허용 밖이라 부르지 않는다.
// - 화면 칸(id 로 읽음): 이름 a#hlLawName, 修正日期 tr#trLNNDate("民國 115 年 08 月 26 日" → 민국 + 1911 → 2026-08-26).
//   修正日期가 바뀌면 overseas-check.ts(compareLaws)가 해외 규제 탭에 "법령 개정" 한 줄을 넣는다.
// - 관련 품목은 附表 PDF 를 읽어야 알 수 있어(자동으로 받지 않음) 본문 글자는 넘기지 않는다(text 빈 글자 → 관련 품목 없음, 화면 "확인 필요").
// - 이용 조건: 政府網站資料開放宣告(政府資料開放授權條款 第1版) — 무상·비독점, 상업 이용 포함, 별도 허락 없음, 출처 표시, 악의적 변경 금지.
// - 403·429·503 이나 법령 화면이 아닌 응답(사람 확인 화면일 수 있음)이면 SiteStopError 로 이 사이트만 멈춘다.

import { SiteStopError, decodeHtml, type PoliteClient, type WatchedLaw } from "../common";
import type { OverseasSiteAdapter } from "./types";

const BASE = "https://law.moj.gov.tw";

/** 감시 법령(2026-12-05 담당자가 고름). 이름은 화면에서 읽은 원문(매번 화면 값으로 고친다) */
export const TW_WATCH: readonly { pcode: string; name: string }[] = [
  { pcode: "O0060012", name: "毒性及關注化學物質管理法" },
  { pcode: "O0060013", name: "毒性及關注化學物質管理法施行細則" },
  { pcode: "J0030042", name: "先驅化學品工業原料之種類及申報檢查辦法" },
  { pcode: "L0040084", name: "食品添加物使用範圍及限量暨規格標準" },
  { pcode: "L0030010", name: "管制藥品管理條例" },
  { pcode: "C0000008", name: "毒品危害防制條例" },
  { pcode: "J0090004", name: "貿易法" },
  { pcode: "M0030039", name: "肥料管理法" },
  { pcode: "N0060001", name: "職業安全衛生法" },
  { pcode: "N0060054", name: "危害性化學品標示及通識規則" },
];

export function twLawUrl(pcode: string): string {
  return `${BASE}/LawClass/LawAll.aspx?pcode=${pcode}`;
}

/** "民國 115 年 08 月 26 日" → "2026-08-26". 날짜가 아니면 null */
export function rocToIso(s: string | null | undefined): string | null {
  const m = s?.match(/民國\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (!m) return null;
  const mm = Number(m[2]);
  const dd = Number(m[3]);
  if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return null;
  return `${Number(m[1]) + 1911}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

const plain = (s: string) => decodeHtml(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** 법령 화면 HTML → 이름·修正日期. 법령 화면이 아니면 null */
export function parseLawAll(html: string): { name: string; amendedOn: string | null } | null {
  const name = html.match(/<a id="hlLawName"[^>]*>([^]*?)<\/a>/)?.[1];
  if (!name) return null;
  const row = html.match(/<tr id="trLNNDate">\s*<th>[^]*?<\/th>\s*<td[^>]*>([^]*?)<\/td>/)?.[1] ?? "";
  return { name: plain(name), amendedOn: rocToIso(plain(row)) };
}

export function createTwMojReal(): OverseasSiteAdapter {
  return {
    source: "tw-moj",
    mode: "real",
    async watchLaws(client: PoliteClient): Promise<WatchedLaw[]> {
      const out: WatchedLaw[] = [];
      for (const w of TW_WATCH) {
        let res: Response;
        try {
          res = await client.fetch(twLawUrl(w.pcode), { headers: { Accept: "text/html" } });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/HTTP (403|429|503)/.test(msg)) throw new SiteStopError(`대만 법령 사이트가 요청을 막음(${msg})`);
          throw new Error(`${w.pcode}: ${msg}`);
        }
        const law = parseLawAll(await res.text());
        if (!law) throw new SiteStopError(`${w.pcode}: 법령 화면이 아님(사람 확인 화면일 수 있음)`);
        out.push({ lawId: w.pcode, title: law.name || w.name, url: twLawUrl(w.pcode), lastAmendedOn: law.amendedOn, text: "" });
      }
      return out;
    },
  };
}
