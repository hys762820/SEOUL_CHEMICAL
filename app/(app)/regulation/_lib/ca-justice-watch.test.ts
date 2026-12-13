// 캐나다 감시 법령 목록 시험(104단계). 사이트에 요청하지 않는다: 법령 XML 은 실제 모양을 본뜬 작은 가짜 글.
import { describe, expect, it } from "vitest";
import { CA_WATCH, caLawUrl, createCaJusticeReal } from "../_adapters/overseas/ca-justice/real";
import type { PoliteClient } from "../_adapters/overseas/common";

const xml = (root: string, date: string, body: string) => `<?xml version="1.0"?><${root} xmlns:lims="x" lims:lastAmendedDate="${date}" in-force="yes"><Body>${body}</Body></${root}>`;

describe("캐나다 감시 법령 목록", () => {
  it("기존 3개는 그대로, 104단계 4개를 더함(관세율법은 넣지 않음)", () => {
    expect(CA_WATCH.slice(0, 3).map((w) => [w.id, w.title, w.titleKo])).toEqual([
      ["C-38.8", "Controlled Drugs and Substances Act", undefined],
      ["SOR-2002-359", "Precursor Control Regulations", undefined],
      ["SOR-2013-211", "Explosives Regulations, 2013", undefined],
    ]);
    expect(CA_WATCH.slice(3).map((w) => [w.id, w.kind, w.titleKo])).toEqual([
      ["C-15.31", "acts", "캐나다 환경보호법(1999)"],
      ["SOR-2025-270", "regulations", "특정 유독물질 금지 규정(2025)"],
      ["SOR-89-202", "regulations", "수출통제 목록"],
      ["C.R.C.,_c._604", "regulations", "수입통제 목록"],
    ]);
    expect(CA_WATCH.some((w) => w.id === "C-54.011")).toBe(false);
    expect(caLawUrl(CA_WATCH[6])).toBe("https://laws-lois.justice.gc.ca/eng/regulations/C.R.C.,_c._604/");
  });

  it("법령 XML 마다 마지막 개정일을 읽고, 한국어 이름이 정해진 법령은 같이 넘긴다(요청 7번, 사이트 순서대로)", async () => {
    const urls: string[] = [];
    const client = {
      fetch: async (url: string) => {
        urls.push(url);
        const isAct = /C-38\.8|C-15\.31/.test(url);
        return new Response(xml(isAct ? "Statute" : "Regulation", "2026-06-30", "Potassium permanganate 50 kg"));
      },
    } as unknown as PoliteClient;
    const laws = await createCaJusticeReal().watchLaws!(client);
    expect(urls.length).toBe(7);
    expect(urls[6]).toBe("https://raw.githubusercontent.com/justicecanada/laws-lois-xml/main/eng/regulations/C.R.C.,_c._604.xml");
    expect(laws.map((l) => [l.lawId, l.lastAmendedOn, l.titleKo ?? null])).toEqual([
      ["C-38.8", "2026-06-30", null],
      ["SOR-2002-359", "2026-06-30", null],
      ["SOR-2013-211", "2026-06-30", null],
      ["C-15.31", "2026-06-30", "캐나다 환경보호법(1999)"],
      ["SOR-2025-270", "2026-06-30", "특정 유독물질 금지 규정(2025)"],
      ["SOR-89-202", "2026-06-30", "수출통제 목록"],
      ["C.R.C.,_c._604", "2026-06-30", "수입통제 목록"],
    ]);
  });
});
