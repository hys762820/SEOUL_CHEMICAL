// 해외 문서 날짜 종류·효력·매칭 근거, 지정 고시 부칙(2026-12-12). 제목은 공개 문서 이름이거나 지어낸 것
import { describe, expect, it } from "vitest";
import { createUkGovukReal } from "../_adapters/overseas/uk-govuk/real";
import type { PoliteClient } from "../_adapters/overseas/common";
import { addendumOf } from "./designation-addendum";
import { matchEvidence } from "./match-evidence";
import { overseasDateInfo, UNKNOWN_DATE } from "./overseas-dates";

const info = (source: string, docType = "", title = "x", dateBasis: string | null = null) => overseasDateInfo({ source, docType, title, dateBasis });

describe("날짜 종류", () => {
  it("영국 정부 안내문은 공포가 아니라 최종 수정일이고 참고 자료다", () => {
    expect(info("uk-govuk", "guidance")).toMatchObject({ short: "수정", name: "최종 수정일", nature: "참고 자료" });
    expect(info("uk-govuk", "open_consultation").nature).toBe("초안·의견수렴");
  });
  it("법령은 공포일, 관보 문서는 게재일, 개정 감시는 개정일", () => {
    expect(info("jp-egov", "Act")).toMatchObject({ short: "공포", nature: "법령" });
    expect(info("us-fr", "Rule")).toMatchObject({ short: "게재", nature: "법령" });
    expect(info("us-fr", "Proposed Rule").nature).toBe("초안·의견수렴");
    expect(info("us-fr", "Notice").nature).toBe("효력 확인 필요");
    expect(info("ca-justice", "법령 개정").short).toBe("개정");
  });
  it("의견수렴 초안은 게시일, 조사 일정 변경은 찾은 날", () => {
    expect(info("vn-chinhphu-draft", "의견수렴 초안")).toMatchObject({ short: "게시", nature: "초안·의견수렴" });
    expect(info("us-itc", "미국 무역위원회 일정 변경")).toMatchObject({ short: "확인", nature: "참고 자료" });
  });
  it("저장할 때 적어 둔 날짜 종류가 있으면 그것을 쓰고, 예전 줄처럼 모르면 '날짜 유형 미확인'", () => {
    expect(info("uk-hse", "영국 화학물질 목록 갱신", "x", "확인일").name).toBe("확인일");
    expect(info("uk-hse", "영국 화학물질 목록 갱신").name).toBe(UNKNOWN_DATE);
    expect(info("eu-cellar", "Regulation", "x", "문서일").short).toBe("문서일");
    expect(info("새 출처", "").name).toBe(UNKNOWN_DATE);
  });
  it("KOTRA 글은 공개일·참고 자료", () => {
    expect(info("kr-kotra-cn", "KOTRA 동향(참고)")).toMatchObject({ short: "공개", nature: "참고 자료" });
  });
});

describe("영국 최초 게시일", () => {
  const client = (body: unknown) => ({ fetch: async () => new Response(JSON.stringify(body)) }) as unknown as PoliteClient;
  const ask = (body: unknown) => createUkGovukReal().fetchFirstPublished!(client(body), { docKey: "/government/publications/x" });
  it("공식 Content API 의 날짜만 쓰고, 없으면 null(짐작하지 않음)", async () => {
    expect(await ask({ first_published_at: "2014-07-01T00:00:00+01:00", public_updated_at: "2026-12-04T10:03:42+00:00" })).toBe("2014-07-01");
    expect(await ask({ public_updated_at: "2026-12-04T10:03:42+00:00" })).toBeNull();
  });
});

describe("품목에 걸린 근거", () => {
  const e = (source: string, title: string, matchedTerms: string[], itemNos = [10]) => matchEvidence({ source, title, matchedTerms, itemNos });
  it("본문 검색 출처인데 제목에 이름이 없으면 '본문에만'으로 알린다", () => {
    const r = e("jp-egov", "中小企業信用保険法施行規則", ["塩化マグネシウム"]);
    expect(r.where).toBe("body");
    expect(r.text).toContain("관련성 확인 필요");
    // 검색형 출처에 저장된 말은 검색한 말이라 "찾음"이라고 하지 않는다
    expect(r.confirmed).toBe(false);
    expect(r.text).toContain("검색한 말");
    expect(r.text).not.toContain("본문에서 찾음");
    expect(e("eu-cellar", "Commission Regulation", ["본문에 glycerol 언급"])).toMatchObject({ where: "body", confirmed: true });
  });
  it("제목에 이름이나 CAS 가 있으면 제목", () => {
    expect(e("uk-govuk", "Sodium hydroxide: information for the public", ["sodium hydroxide", "caustic soda"]).where).toBe("title");
    expect(e("us-fr", "Notice on 7786-30-3", ["magnesium chloride", "7786-30-3"]).where).toBe("title");
  });
  it("HS 코드로만 걸린 것을 따로 알리고, CAS·HS 를 나눠 담는다", () => {
    expect(e("us-fr", "Tariff notice", ["HS 2827.31"]).where).toBe("hs");
    expect(e("us-fr", "Tariff notice", ["magnesium chloride", "7786-30-3", "HS 2827.31"])).toMatchObject({ where: "body", names: ["magnesium chloride"], cas: ["7786-30-3"], hs: ["HS 2827.31"] });
  });
  it("품목 없이 걸린 문서는 근거 줄을 만들지 않는다", () => {
    expect(e("vn-vanban", "x", ["hóa chất"], [])).toMatchObject({ where: "none", text: "" });
  });
});

describe("지정 고시 부칙(경과조치)", () => {
  const LINES = ["가짜 고시", "제1조(목적) …", "부 칙(2025.08.07.)", "제1조(시행일) 고시한 날부터 시행한다.", "부  칙(2026.09.18.)", "제1조(시행일) 3개월이 경과한 날부터 시행한다.", "제2조(경과조치) 다음 각 호", "1. 수입신고: 2027년 7월 1일", "[별표] 목록", "1 물질"];
  it("그 판 발령일의 부칙만 별표 앞까지", () => {
    expect(addendumOf(LINES, "2026-09-18")).toEqual(["제1조(시행일) 3개월이 경과한 날부터 시행한다.", "제2조(경과조치) 다음 각 호", "1. 수입신고: 2027년 7월 1일"]);
    expect(addendumOf(LINES, "2025-08-07")).toEqual(["제1조(시행일) 고시한 날부터 시행한다."]);
  });
  it("그 판 부칙을 못 찾으면 null(다른 판 부칙을 보이지 않음)", () => {
    expect(addendumOf(LINES, "2026-03-27")).toBeNull();
  });
});
