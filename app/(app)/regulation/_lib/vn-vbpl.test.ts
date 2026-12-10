// 베트남 국가 법률 DB(vbpl.vn) 보조 확인 시험(12단계). 사이트에 요청하지 않는다: 시험 화면은 실제 구조(2026-12-10 받은 화면)를 흉내 낸 작은 글자.
import { describe, expect, it } from "vitest";
import {
  centralSitemaps,
  isBlockedVbplPath,
  parseSitemap,
  parseVbplDetail,
  slugIsDoc,
  vbhnMatches,
  vbhnOfSlug,
  type SitemapEntry,
  type VbplDoc,
} from "../_adapters/overseas/vn-vbpl/parse";
import { createVbplSample } from "../_adapters/overseas/vn-vbpl/sample";
import { failureKeys } from "./failure-streak";
import { VBPL_RUN_SOURCE, isVbplWeeklyDay, pickVbplDetails, planVbpl, type VbplLinkRow, type VbplOurDoc } from "./vn-vbpl";
import { vbplStatusText } from "./vn-vbpl-view";

const NOW = "2026-12-13T21:30:00.000Z"; // 서울 2026-12-14(월) 06:30
const HOST = "https://vbpl.vn/van-ban/chi-tiet/";
const e = (slug: string, lastmod: string): SitemapEntry => parseSitemap(`<url><loc>${HOST}${slug}</loc><lastmod>${lastmod}</lastmod></url>`)[0];

const SITEMAP: SitemapEntry[] = [
  e("nghi-dinh-so-428-2026-nd-cp-ve-kinh-doanh-casino--2addffc0-ee37-11f1-ba88-339b6f88d3fe", "2026-12-03"),
  e("nghi-dinh-so-28-2026-nd-cp-quy-dinh-cac-danh-muc-chat-ma-tuy-va-tien-chat--187050", "2026-04-17"),
  e("thong-tu-14-2026-tt-bvhttdl-ban-hanh-danh-muc-hoa-chat--066eb690-62f3-11f1-9956-bb08f2065437", "2026-07-19"),
  e(
    "van-ban-hop-nhat-so-33-vbhn-bct-thong-tu-quy-dinh-mot-so-bien-phap-thi-hanh-luat-hoa-chat-va-nghi-dinh-so-25-2026-nd-cp--72474ba0-5a4e-11f1-b89c-6937dd384a3f",
    "2026-06-16",
  ),
];
const doc = (over: Partial<VbplOurDoc>): VbplOurDoc => ({
  id: 1,
  source: "vn-vanban",
  docKey: "k28",
  docNo: "28/2026/NĐ-CP",
  title: "Quy định các danh mục chất ma túy và tiền chất",
  effectiveOn: "2026-01-19",
  itemNos: [7],
  matchedTerms: ["tiền chất"],
  ...over,
});
const D28 = doc({});
const D14 = doc({ id: 2, docKey: "k14", docNo: "14/2026/TT-BVHTTDL", title: "Ban hành Danh mục hóa chất", effectiveOn: null });
const D02 = doc({ id: 3, docKey: "k02", docNo: "02/2026/TT-BCT", title: "Quy định một số biện pháp thi hành Luật Hóa chất và Nghị định số 25/2026/NĐ-CP" });
const vb = (over: Partial<VbplDoc>): VbplDoc => ({
  id: "187050",
  docNum: "28/2026/NĐ-CP",
  title: "Nghị định số 28/2026/NĐ-CP",
  issueDate: "2026-01-19",
  effFrom: "2026-01-19",
  effStatus: "Còn hiệu lực",
  effStatusCode: "CHL",
  updatedAt: "2026-04-17T13:42:06.000Z",
  consolidated: false,
  ...over,
});
const link = (d: VbplOurDoc, over: Partial<VbplLinkRow>): VbplLinkRow => ({
  id: d.id,
  doc_source: d.source,
  doc_key: d.docKey,
  doc_no: d.docNo,
  vbpl_url: null,
  vbpl_id: null,
  eff_status: null,
  eff_status_code: null,
  eff_from: null,
  vbpl_updated_at: null,
  sitemap_lastmod: null,
  detail_checked_at: null,
  status_log: [],
  vbhn_url: null,
  vbhn_no: null,
  vbhn_seen_at: null,
  first_seen_at: "2026-12-10T00:00:00.000Z",
  last_seen_at: "2026-12-10T00:00:00.000Z",
  ...over,
});
const URL28 = SITEMAP[1].url;
const URL14 = SITEMAP[2].url;
const linked28 = (over: Partial<VbplLinkRow> = {}) =>
  link(D28, { vbpl_url: URL28, vbpl_id: "187050", eff_status: "Còn hiệu lực", eff_from: "2026-01-19", sitemap_lastmod: "2026-04-17", detail_checked_at: "2026-12-10T00:00:00.000Z", ...over });

describe("화면 읽기", () => {
  it("막힌 주소(/api/·/Pages/)와 다른 사이트는 부르지 않음", () => {
    expect(isBlockedVbplPath("https://vbpl.vn/api/document/1")).toBe(true);
    expect(isBlockedVbplPath("https://vbpl.vn/Pages/x.aspx")).toBe(true);
    expect(isBlockedVbplPath("https://example.com/van-ban/chi-tiet/x")).toBe(true);
    expect(isBlockedVbplPath(URL28)).toBe(false);
  });

  it("색인: 중앙(Trung ương)만, 모양이 다르면 기본 1·2", () => {
    const idx = `<!-- Trang tĩnh --><sitemap><loc>https://vbpl.vn/sitemap/0.xml</loc></sitemap><!-- Trung ương --><sitemap><loc>https://vbpl.vn/sitemap/1.xml</loc></sitemap><sitemap><loc>https://vbpl.vn/sitemap/2.xml</loc></sitemap><!-- Địa phương --><sitemap><loc>https://vbpl.vn/sitemap/3.xml</loc></sitemap>`;
    expect(centralSitemaps(idx)).toEqual(["https://vbpl.vn/sitemap/1.xml", "https://vbpl.vn/sitemap/2.xml"]);
    expect(centralSitemaps("<x/>")).toEqual(["https://vbpl.vn/sitemap/1.xml", "https://vbpl.vn/sitemap/2.xml"]);
  });

  it("문서 번호 짝: slug 가 '<종류>-(so-)<번호>-' 로 시작해야(428·128·통합본 제목 속 번호는 아님)", () => {
    expect(slugIsDoc(SITEMAP[1].slug, "28/2026/NĐ-CP")).toBe(true);
    expect(slugIsDoc(SITEMAP[0].slug, "28/2026/NĐ-CP")).toBe(false);
    expect(slugIsDoc(SITEMAP[2].slug, "14/2026/TT-BVHTTDL")).toBe(true); // "so-" 없음
    expect(slugIsDoc(SITEMAP[3].slug, "25/2026/NĐ-CP")).toBe(false);
    expect(slugIsDoc("nghi-dinh-so-432-2026-nd-cp-x--1", "432/2026/NĐ-CР")).toBe(true); // 키릴 Р
  });

  it("통합본: 번호·종류와, 우리 제목과 같은 slug 일 때만 짝", () => {
    expect(vbhnOfSlug(SITEMAP[3].slug)).toMatchObject({ no: "33/VBHN-BCT", kind: "thong-tu" });
    expect(vbhnMatches(SITEMAP[3].slug, D02.docNo, D02.title)).toBe(true);
    expect(vbhnMatches(SITEMAP[3].slug, "25/2026/NĐ-CP", D02.title)).toBe(false); // 종류가 다름
    expect(vbhnMatches(SITEMAP[3].slug, D02.docNo, "Quy định một số biện pháp thi hành Luật Hóa chất")).toBe(false); // 제목이 다름
  });

  it("상세: initialDoc 의 번호·시행일·효력 상태·고친 시각(베트남 시간), 상태가 비면 null", () => {
    const payload = (d: Record<string, unknown>) =>
      `<script>self.__next_f.push([1,${JSON.stringify(`x:["$","$L25",null,{"params":{},"initialDoc":${JSON.stringify(d)}}]\n`)}])</script>`;
    const got = parseVbplDetail(
      payload({ id: "187050", docNum: "28/2026/NĐ-CP", title: "T", issueDate: "2026-01-19T00:00:00", effFrom: "2026-01-19T00:00:00", effStatus: { name: "Còn hiệu lực", code: "CHL" }, updatedDate: "2026-04-17T20:42:06", documentRelatedList: [{ relatedType: "APPENDIX" }] }),
    )!;
    expect(got).toMatchObject({ docNum: "28/2026/NĐ-CP", effFrom: "2026-01-19", effStatus: "Còn hiệu lực", effStatusCode: "CHL", updatedAt: "2026-04-17T13:42:06.000Z" });
    expect(parseVbplDetail(payload({ id: "1", docNum: "275/2026/NĐ-CP", effFrom: "2026-08-25T00:00:00" }))!.effStatus).toBeNull();
    expect(parseVbplDetail("<html>no data</html>")).toBeNull();
    expect(vbplStatusText(null)).toBe("효력 상태 미표시(vbpl)");
    expect(vbplStatusText("Hết hiệu lực một phần")).toBe("효력 일부 끝남 (Hết hiệu lực một phần)");
  });
});

describe("상세를 열 문서 고르기", () => {
  it("매일: 새 짝·처음 확인·lastmod 바뀜만, 못 짝지은 문서는 사이트맵에 나타나면", () => {
    const links = new Map([[`vn-vanban|k28`, linked28()]]);
    expect(pickVbplDetails({ docs: [D28, D14], links, sitemap: SITEMAP, weekly: false }).map((p) => [p.docKey, p.why])).toEqual([["k14", "새 짝"]]);
    const moved = [{ ...SITEMAP[1], lastmod: "2026-12-12" }, SITEMAP[2]];
    expect(pickVbplDetails({ docs: [D28], links, sitemap: moved, weekly: false }).map((p) => p.why)).toEqual(["lastmod 바뀜"]);
    // 사이트맵에서 빠져도 매일은 묻지 않고, 주 1회에는 기억한 주소로 연다
    expect(pickVbplDetails({ docs: [D28], links, sitemap: [], weekly: false })).toEqual([]);
    expect(pickVbplDetails({ docs: [D28], links, sitemap: [], weekly: true }).map((p) => [p.url, p.why])).toEqual([[URL28, "주 1회"]]);
    // 사이트맵을 못 받은 날도 주 1회는 연다
    expect(pickVbplDetails({ docs: [D28], links, sitemap: null, weekly: true })).toHaveLength(1);
  });

  it("주 1회는 일요일(서울)", () => {
    expect(isVbplWeeklyDay(new Date("2026-12-12T21:30:00Z"))).toBe(true); // 서울 12-13 일요일
    expect(isVbplWeeklyDay(new Date(NOW))).toBe(false);
  });
});

describe("계획", () => {
  const run = (links: Map<string, VbplLinkRow>, details: Map<string, VbplDoc | null | Error>, docs = [D28, D14, D02], sitemap: SitemapEntry[] | null = SITEMAP, weekly = false) => {
    const picks = pickVbplDetails({ docs, links, sitemap, weekly });
    return planVbpl({ docs, links, sitemap, picks, details, now: NOW });
  };

  it("첫 실행: 짝·효력 상태·통합본은 기준만(알림 0), 빈 시행일은 조용히 채움", () => {
    const p = run(new Map(), new Map([[URL28, vb({})], [URL14, vb({ id: "x", docNum: "14/2026/TT-BVHTTDL", effFrom: "2026-07-20" })]]));
    expect(p.alerts).toEqual([]);
    expect(p.counts).toMatchObject({ matched: 2, newPairs: 2, unmatched: 1, vbhnBaseline: 1, vbhnNew: 0 });
    expect(p.links).toHaveLength(3);
    expect(p.links.find((l) => l.doc_no === "02/2026/TT-BCT")).toMatchObject({ vbpl_url: null, vbhn_no: "33/VBHN-BCT" });
    expect(p.fills).toEqual([{ id: 2, docNo: "14/2026/TT-BVHTTDL", effectiveOn: "2026-07-20" }]);
  });

  it("효력 상태: 끝남·정지·더는 적용 안 됨으로 바뀌면 알림 줄, 빈칸→있음·시행 전→있음은 기록만", () => {
    const links = new Map([[`vn-vanban|k28`, linked28()], ["other|x", link(D14, { doc_source: "vn-congbao", doc_key: "x" })]]);
    const ended = run(links, new Map([[URL28, vb({ effStatus: "Hết hiệu lực một phần", updatedAt: "2026-12-12T17:00:00.000Z" })]]), [D28], [{ ...SITEMAP[1], lastmod: "2026-12-13" }]);
    expect(ended.alerts).toHaveLength(1);
    expect(ended.alerts[0]).toMatchObject({ source: "vn-vbpl", doc_type: "효력 상태 바뀜", url: URL28, item_nos: [7], published_on: "2026-12-13" });
    expect(String(ended.alerts[0].doc_key)).toBe("status:28-2026-nd-cp@het-hieu-luc-mot-phan@2026-12-14");
    expect((ended.alerts[0].matched_terms as string[]).at(-1)).toBe("효력: 효력 있음 (Còn hiệu lực) → 효력 일부 끝남 (Hết hiệu lực một phần)");
    expect(ended.links[0].status_log.at(-1)).toMatchObject({ field: "effStatus", from: "Còn hiệu lực", to: "Hết hiệu lực một phần", alerted: true });
    for (const [from, to] of [
      [null, "Còn hiệu lực"],
      ["Chưa có hiệu lực", "Còn hiệu lực"],
    ] as const) {
      const quiet = run(new Map([...links, [`vn-vanban|k28`, linked28({ eff_status: from })]]), new Map([[URL28, vb({ effStatus: to })]]), [D28], SITEMAP, true);
      expect(quiet.alerts).toEqual([]);
      expect(quiet.quiet).toEqual([{ docNo: "28/2026/NĐ-CP", field: "효력 상태", from, to }]);
    }
  });

  it("시행일: 우리 시행일이 있으면 덮어쓰지 않고, vbpl 시행일이 바뀌면 기록만", () => {
    const links = new Map([[`vn-vanban|k28`, linked28()]]);
    const p = run(links, new Map([[URL28, vb({ effFrom: "2026-02-01" })]]), [D28], SITEMAP, true);
    expect(p.fills).toEqual([]);
    expect(p.alerts).toEqual([]);
    expect(p.quiet).toEqual([{ docNo: "28/2026/NĐ-CP", field: "시행일", from: "2026-01-19", to: "2026-02-01" }]);
  });

  it("통합본: 이미 보던 문서에 새로 나타나면 한 번만 알림, 이미 기억한 통합본은 다시 알리지 않음", () => {
    const links = new Map([[`vn-vanban|k28`, linked28()], [`vn-vanban|k02`, link(D02, { detail_checked_at: null })]]);
    const p = run(links, new Map(), [D02]);
    expect(p.alerts.map((a) => [a.doc_type, a.doc_key, (a.matched_terms as string[]).at(-1)])).toEqual([
      ["통합본 생김", "vbhn:02-2026-tt-bct", "통합본 33/VBHN-BCT(개정됐을 수 있음, 원문 확인)"],
    ]);
    const again = run(new Map([...links, [`vn-vanban|k02`, link(D02, { vbhn_url: SITEMAP[3].url, vbhn_no: "33/VBHN-BCT" })]]), new Map(), [D02]);
    expect(again.alerts).toEqual([]);
    // 짝 표에 없던 문서(새로 저장된 문서)를 처음 볼 때 이미 있는 통합본은 기준
    const fresh = run(new Map([[`vn-vanban|k28`, linked28()]]), new Map(), [D02]);
    expect(fresh.alerts).toEqual([]);
    expect(fresh.counts.vbhnBaseline).toBe(1);
  });

  it("상세 번호가 다르면 짝짓지 않고, 요청 실패는 그대로 두고 다음에 다시", () => {
    const wrong = run(new Map([[`vn-vanban|k28`, linked28()]]), new Map([[URL14, vb({ docNum: "15/2026/TT-BVHTTDL" })]]), [D14]);
    expect(wrong.links[0].vbpl_url).toBeNull();
    expect(wrong.problems[0].why).toContain("문서 번호가 다름");
    const fail = run(new Map([[`vn-vanban|k28`, linked28()]]), new Map([[URL28, new Error("HTTP 500")]]), [D28], SITEMAP, true);
    expect(fail.links).toEqual([]);
    expect(fail.problems[0].why).toContain("HTTP 500");
  });
});

describe("어댑터·실행 기록", () => {
  it("샘플 구현도 막힌 주소는 부르지 않음, 요청 수는 실제와 같게(색인 1 + 파일마다 1)", async () => {
    const a = createVbplSample({ sitemaps: ["<x/>", "<x/>"], details: {} });
    await a.centralSitemap();
    expect(a.calls).toBe(3);
    await expect(a.detail("https://vbpl.vn/api/x")).rejects.toThrow("막힌 주소");
  });

  it("3일 연속 실패 알림 이름: 해외 규제 · 베트남 국가 법률 DB(vbpl.vn)", () => {
    expect(failureKeys({ source: VBPL_RUN_SOURCE, startedAt: NOW, success: false, error: "사이트맵: HTTP 503" })).toEqual([{ label: "해외 규제 · 베트남 국가 법률 DB(vbpl.vn)", key: "" }]);
  });
});
