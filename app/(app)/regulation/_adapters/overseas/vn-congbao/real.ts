// 실제 구현: 베트남 정부 전자관보(congbao.chinhphu.vn) 게재 문서(2026-12-08, 63단계).
// - robots.txt "User-agent: * Allow: /"(2026-12-08 확인). 이용 조건: 정부 포털 하단 문구(다시 실을 때 출처 표시). 제목·번호·날짜·링크만 쓴다.
// - 매일(fill 아님): RSS 1번(최근 게재 문서 50건, 약 3주). since(매일은 30일 전) 이후 발행일만.
// - 올해 이력(fill): 게재 문서 목록을 1쪽부터 2초 간격으로 넘긴다. 목록은 발행일(Ban hành) 최신 순이라(게재 관보 날짜 순이 아님),
//   두 쪽 연달아 그 쪽의 가장 늦은 발행일이 since 보다 앞이면 멈춘다(2026-01-01 까지 약 238쪽, 2026-12-08 시험: 236쪽부터 모두 2025년 발행).
//   발행일이 since 이후인 문서만 돌려준다. 문서 상세·PDF 는 열지 않는다.
// - 403·412·429·503·사람 확인 화면이면 PoliteClient 가 SiteStopError 로 이 사이트만 멈춘다(우회하지 않는다).
// - 통합 문서(Văn bản hợp nhất, 번호에 VBHN: 이미 나온 개정을 합친 정리본)는 돌려주지 않는다(저장 안 함, 2026-12-08 담당자 결정.
//   vn-vanban 과 같은 규칙 isConsolidated). 품목이 걸려도 화면·카드·메일·DB 어디에도 넣지 않는다.
// - 부속표(65단계): 제목에 수출 단어가 있는 새 문서만 overseas-check.ts 가 fetchAnnexLines 로 상세 화면 1번 + 첨부 DOCX 1번(10MB 이하).
//   상세 화면에는 조문 본문이 없고(2026-12-08 시험 45건 모두) 첨부가 서명 PDF·PDF·DOCX 세 가지라 DOCX 만 받아 메모리에서 읽는다(저장·임시 파일 없음).
// 제목에서 품목 찾기·화학 전반 판단은 overseas-check.ts 가 한다(_lib/vn-congbao.ts).

import type { ListOptions, PoliteClient } from "../common";
import { isConsolidated } from "../vn-vanban/real";
import { CONGBAO_RSS, congbaoDocxUrl, congbaoListPage, docxDocumentXml, docxLines, parseCongbaoList, parseCongbaoRss } from "./parse";
import type { OverseasDoc, OverseasSiteAdapter } from "./types";

/** 첨부 DOCX 크기 상한 */
const MAX_DOCX_BYTES = 10 * 1024 * 1024;

/** 올해 이력 쪽 넘김 상한(요청 상한 SiteInfo.maxRequests 300 안) */
const MAX_PAGES = 255;

export function createVnCongbaoReal(): OverseasSiteAdapter {
  return {
    source: "vn-congbao",
    mode: "real",
    async listRecent(client: PoliteClient, since: string, opts: ListOptions = {}): Promise<OverseasDoc[]> {
      // since 이후 발행 + 통합 문서(VBHN) 아님
      const after = (d: OverseasDoc) => (!d.publishedOn || d.publishedOn >= since) && !isConsolidated(d.docType) && !d.docType.endsWith(" · Văn bản hợp nhất");
      if (!opts.fill) {
        const res = await client.fetch(CONGBAO_RSS);
        return parseCongbaoRss(await res.text()).filter(after);
      }
      const out = new Map<string, OverseasDoc>();
      let olderPages = 0; // 가장 늦은 발행일이 since 보다 앞인 쪽이 연달아 몇 쪽인지
      for (let n = 1; n <= MAX_PAGES; n++) {
        const res = await client.fetch(congbaoListPage(n));
        const page = parseCongbaoList(await res.text());
        if (page.docs.length === 0) break; // 목록 끝(또는 화면 모양이 바뀜)
        for (const d of page.docs) if (after(d) && !out.has(d.docKey)) out.set(d.docKey, d);
        olderPages = page.newestIssuedOn && page.newestIssuedOn < since ? olderPages + 1 : 0;
        if (olderPages >= 2) break;
      }
      return [...out.values()];
    },
    async fetchAnnexLines(client: PoliteClient, doc: { url: string }): Promise<string[] | null> {
      const page = await client.fetch(doc.url);
      const docx = congbaoDocxUrl(await page.text());
      if (!docx) return null;
      const res = await client.fetch(docx);
      const len = Number(res.headers.get("content-length") ?? "0");
      if (len > MAX_DOCX_BYTES) {
        await res.body?.cancel();
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_DOCX_BYTES) return null;
      const xml = docxDocumentXml(buf);
      return xml ? docxLines(xml) : null;
    },
  };
}
