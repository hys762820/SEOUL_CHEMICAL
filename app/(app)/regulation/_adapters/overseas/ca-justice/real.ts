// 실제 구현: 캐나다 법무부 법령(Justice Laws Website) XML, 법령 묶음 감시(2026-12-04, 29단계).
//   법령마다 법무부 공식 공개 저장소 justicecanada/laws-lois-xml 의 영문 XML 1번(0.4~1.3MB). 루트 요소의 lims:lastAmendedDate = 마지막 개정일.
//   색인 Legis.xml(5.3MB)에는 개정일이 없어(현행 기준일만) 부르지 않는다. robots.txt 는 없다(404).
// - 감시 법령(CA_WATCH): 2026-12-04 본문에서 우리 품목 이름이 확인된 3개. ID·제목은 색인 Legis.xml 의 값 그대로.
//     C-38.8        Controlled Drugs and Substances Act (별표 VI 전구물질: Potassium permanganate)
//     SOR-2002-359  Precursor Control Regulations (Potassium permanganate 50 kg)
//     SOR-2013-211  Explosives Regulations, 2013 (Potassium nitrate (CAS RN 7757-79-1) at a concentration of at least 90% w/w)
//   2026-12-10(104단계) 화학물질 수출입 관련 4개 추가(담당자 결정). 본문에 우리 품목 이름·CAS 0건 → 걸린 품목 없이 개정 줄만(품목 칸 "화학물질 전반", 고정 문구 없음):
//     C-15.31         Canadian Environmental Protection Act, 1999(유독물질 목록 별표 1·수출통제 목록 별표 3)
//     SOR-2025-270    Prohibition of Certain Toxic Substances Regulations, 2025(2012년 판 SOR/2012-285 를 2026-06-30 폐지·대체, 2005년 판도 폐지)
//     SOR-89-202      Export Control List(수출입허가법 수출통제 목록)
//     C.R.C., c. 604  Import Control List(수입통제 목록)
//   관세율법(C-54.011)은 넣지 않음(XML 에 관세율표가 없어 품목 0, 1단계 503·다시 받기 239초).
// - 비교·변경 줄 만들기는 overseas-check.ts(compareLaws)가 한다. 본문 글자는 품목 이름·원문 조각을 찾는 데만 쓰고 저장하지 않는다.
// - 이용 조건: Reproduction of Federal Law Order(SI/97-5) — 누구나 무료·허락 없이 복제 가능, 정확성에 주의하고 공식판처럼 보이게 하지 않을 것.
// - 403·429·503 이면 SiteStopError 로 이 사이트만 멈춘다.

import { SiteStopError, decodeHtml, type PoliteClient, type WatchedLaw } from "../common";
import type { OverseasSiteAdapter } from "./types";

const BASE = "https://laws-lois.justice.gc.ca";

export const CA_WATCH: readonly { id: string; kind: "acts" | "regulations"; title: string; titleKo?: string }[] = [
  { id: "C-38.8", kind: "acts", title: "Controlled Drugs and Substances Act" },
  { id: "SOR-2002-359", kind: "regulations", title: "Precursor Control Regulations" },
  { id: "SOR-2013-211", kind: "regulations", title: "Explosives Regulations, 2013" },
  // 104단계: 화면 이름은 한국어(원문 이름은 상세에)
  { id: "C-15.31", kind: "acts", title: "Canadian Environmental Protection Act, 1999", titleKo: "캐나다 환경보호법(1999)" },
  { id: "SOR-2025-270", kind: "regulations", title: "Prohibition of Certain Toxic Substances Regulations, 2025", titleKo: "특정 유독물질 금지 규정(2025)" },
  { id: "SOR-89-202", kind: "regulations", title: "Export Control List", titleKo: "수출통제 목록" },
  { id: "C.R.C.,_c._604", kind: "regulations", title: "Import Control List", titleKo: "수입통제 목록" },
];

/** 사람이 보는 원문 화면 주소 */
export function caLawUrl(w: { id: string; kind: "acts" | "regulations" }): string {
  return `${BASE}/eng/${w.kind}/${w.id}/`;
}

export function createCaJusticeReal(): OverseasSiteAdapter {
  return {
    source: "ca-justice",
    mode: "real",
    async watchLaws(client: PoliteClient): Promise<WatchedLaw[]> {
      const out: WatchedLaw[] = [];
      for (const w of CA_WATCH) {
        let res: Response;
        try {
          res = await client.fetch(`https://raw.githubusercontent.com/justicecanada/laws-lois-xml/main/eng/${w.kind}/${w.id}.xml`);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (/HTTP (403|429|503)/.test(msg)) throw new SiteStopError(`캐나다 법령 사이트가 요청을 막음(${msg})`);
          throw new Error(`${w.id}: ${msg}`);
        }
        const xml = await res.text();
        if (!/<(Statute|Regulation)\b/.test(xml.slice(0, 5000))) throw new SiteStopError(`${w.id}: 법령 XML 이 아님(사람 확인 화면일 수 있음)`);
        // 루트 요소(<Statute …> / <Regulation …>)의 lims:lastAmendedDate
        const root = xml.match(/<(?:Statute|Regulation)\b[^>]*>/)?.[0] ?? "";
        const last = root.match(/lims:lastAmendedDate="(\d{4}-\d{2}-\d{2})"/)?.[1] ?? null;
        const text = decodeHtml(xml.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
        out.push({ lawId: w.id, title: w.title, ...(w.titleKo ? { titleKo: w.titleKo } : {}), url: caLawUrl(w), lastAmendedOn: last, text });
      }
      return out;
    },
  };
}
