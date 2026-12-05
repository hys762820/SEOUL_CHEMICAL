// 실제 구현: 공공데이터포털 "행정안전부_관보 목록 정보"(15109157) getApiTotalList(2026-12-05, 37단계).
// 주소 https://apis.data.go.kr/1741000/ApiTotalService/getApiTotalList, 변수 serviceKey·pageNo·pageSize(1000 까지 됨)·reqFrom·reqTo(발행일 YYYYMMDD, 필수)·search(제목)·type=1(json).
// 요청 사이 1.1초. 키 값은 오류 글에 넣지 않는다. 응답이 JSON 이 아니거나 resultCode 가 "0" 이 아니면(키 오류 등) 실패로 던진다.

import type { GazetteAdapter, GazetteItem, GazetteQuery } from "./types";

const API = "https://apis.data.go.kr/1741000/ApiTotalService/getApiTotalList";
const PAGE_SIZE = 1000;
const GAP_MS = 1100;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const ymd = (d: string) => d.replace(/-/g, "");

type Raw = {
  cntntSeqNo?: string;
  cntntSj?: string;
  hopePblictDt?: string;
  pblcnInstNm?: string;
  cmplatSeNm?: string;
  basisLawNm?: string;
  crtnYn?: string;
  pdfFilePath?: string;
};

export function parseGazette(json: unknown): { items: GazetteItem[]; total: number } {
  const res = (json as { response?: { resultCode?: string; resultMsg?: string; totalCount?: string; items?: { item?: Raw | Raw[] } } })?.response;
  if (res?.resultCode !== "0") throw new Error(`관보 API 오류 ${res?.resultCode ?? "-"}: ${String(res?.resultMsg ?? "응답 모양이 다름").slice(0, 100)}`);
  const raw = res.items?.item;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const items: GazetteItem[] = [];
  for (const r of list) {
    const seqNo = String(r.cntntSeqNo ?? "").trim();
    const title = String(r.cntntSj ?? "").replace(/\s+/g, " ").trim();
    const m = String(r.hopePblictDt ?? "").match(/^(\d{4})\.(\d{2})\.(\d{2})/);
    if (!seqNo || !title || !m) continue;
    const path = String(r.pdfFilePath ?? "").trim();
    items.push({
      seqNo,
      title,
      publishedOn: `${m[1]}-${m[2]}-${m[3]}`,
      institution: String(r.pblcnInstNm ?? "").trim(),
      editKind: String(r.cmplatSeNm ?? "").trim(),
      basisLaw: String(r.basisLawNm ?? "").trim(),
      isCorrection: String(r.crtnYn ?? "") === "예",
      pdfUrl: path ? new URL(path, "https://gwanbo.go.kr").href : "https://gwanbo.go.kr/",
    });
  }
  return { items, total: Number(res.totalCount ?? items.length) || items.length };
}

export function createGazetteReal(key: string): GazetteAdapter {
  let calls = 0;
  let last = 0;
  return {
    source: "real",
    calls: () => calls,
    async list(q: GazetteQuery, maxPages = 5) {
      const out: GazetteItem[] = [];
      let total = 0;
      for (let page = 1; page <= maxPages; page++) {
        const wait = last + GAP_MS - Date.now();
        if (wait > 0) await sleep(wait);
        const u = new URL(API);
        u.searchParams.set("serviceKey", key);
        u.searchParams.set("pageNo", String(page));
        u.searchParams.set("pageSize", String(PAGE_SIZE));
        u.searchParams.set("reqFrom", ymd(q.from));
        u.searchParams.set("reqTo", ymd(q.to));
        u.searchParams.set("type", "1");
        if (q.search) u.searchParams.set("search", q.search);
        calls += 1;
        last = Date.now();
        const res = await fetch(u, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60_000) });
        const text = await res.text();
        if (!res.ok) throw new Error(`관보 API HTTP ${res.status}: ${text.replace(/\s+/g, " ").slice(0, 120)}`);
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          throw new Error(`관보 API 응답이 JSON 이 아님: ${text.replace(/\s+/g, " ").slice(0, 120)}`);
        }
        const r = parseGazette(json);
        total = r.total;
        out.push(...r.items);
        if (r.items.length < PAGE_SIZE || out.length >= total) break;
      }
      return { items: out, total };
    },
  };
}
