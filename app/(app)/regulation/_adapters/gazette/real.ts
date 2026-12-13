// 실제 구현: 공공데이터포털 "행정안전부_관보 목록 정보"(15109157) getApiTotalList(2026-12-05, 37단계).
// 주소 https://apis.data.go.kr/1741000/ApiTotalService/getApiTotalList, 변수 serviceKey·pageNo·pageSize(1000 까지 됨)·reqFrom·reqTo(발행일 YYYYMMDD, 필수)·search(제목)·type=1(json).
// 요청 사이 1.1초. 키 값은 오류 글에 넣지 않는다. 응답이 JSON 이 아니거나 resultCode 가 "0" 이 아니면(키 오류 등) 실패로 던진다.
// 예외: 조건에 맞는 관보가 없으면 resultCode "10" + resultMsg "NO_CONTENTS"(totalCount·items 없음)가 온다(2026-12-13 토~일 범위로 확인). 실패가 아니라 0건이다.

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

/** totalCount 가 없거나(실제 응답) 0 일 때만 0건. 빈 글자·null·숫자가 아닌 글자·음수·양수·다른 자료형은 믿지 않는다 */
const isZeroTotal = (v: unknown): boolean => v === undefined || v === 0 || v === "0";

export function parseGazette(json: unknown): { items: GazetteItem[]; total: number } {
  const res = (json as { response?: { resultCode?: string; resultMsg?: string; totalCount?: string; items?: { item?: Raw | Raw[] } } })?.response;
  // 번호만 10 인 다른 오류와 섞이지 않게 글자까지 본다. 건수나 줄이 같이 왔으면 앞뒤가 안 맞는 응답이라 아래에서 실패로 둔다
  if (res?.resultCode === "10" && res.resultMsg?.trim() === "NO_CONTENTS" && isZeroTotal(res.totalCount) && !res.items?.item) return { items: [], total: 0 };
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
        total = Math.max(total, r.total); // 뒤쪽이 "자료 없음"으로 와도 첫 쪽의 전체 건수를 지켜 빠진 쪽을 알아챈다
        out.push(...r.items);
        if (r.items.length < PAGE_SIZE || out.length >= total) break;
      }
      return { items: out, total };
    },
  };
}
