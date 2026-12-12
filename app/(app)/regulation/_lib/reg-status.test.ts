// 규제 상태 6가지(2026-12-12). "값이 없다"를 "해당하지 않는다"로 쓰지 않는지가 핵심. 고유번호·고시번호는 지어낸 것
import { describe, expect, it } from "vitest";
import { buildChemBaseline, NOT_APPLICABLE, NOT_FOUND, NO_DATA, type ChemAdapters, type ChemSource } from "./chem-baseline";
import { customsCollected } from "../_components/item-glance";
import { seoulDate } from "./alert";
import { hazmatStates } from "./hazmat-view";
import {
  byUseStatus,
  designationPhaseText,
  designationStatus,
  hasTransition,
  designationsOf,
  effectiveLabel,
  fireStatus,
  ghsStatus,
  importStatus,
  isNoData,
  judgeDesignationChange,
  riskOverall,
  seaStatus,
  type StatusRow,
} from "./reg-status";

const TODAY = "2026-12-12";
const row = (source: ChemSource, category: string, value: string, noticeInfo = ""): StatusRow => ({ source, category, value, noticeInfo });
const EXISTING = row("A", "기존화학물질", "해당 · 고유번호 KE-00000");
const FUTURE = row("A", "인체등유해성물질", "해당 · 고유번호 2099-1-1 · 함량 인체급성유해성 : 30% · 예외 시행일: 2026년 12월 19일", "가짜고시 제1호");
const NOW = row("A", "인체등유해성물질", "해당 · 고유번호 2099-1-2 · 함량 인체급성유해성 : 5%, 생태유해성 : 2.5%");
const LAW_NO = row("B", "화학물질관리법에 의한 규제", NOT_APPLICABLE);
const LAW_YES = row("B", "화학물질관리법에 의한 규제", "인체급성유해성물질");
const fail = (...s: ChemSource[]) => new Set<ChemSource>(s);

describe("값이 없는 경우", () => {
  it("null·undefined·빈 글자·자료없음·검색 결과 없음은 모두 '모름'이고, '해당 없음'은 아니다", () => {
    for (const v of [null, undefined, "", "  ", "-", NO_DATA, "자료 없음", NOT_FOUND]) expect(isNoData(v)).toBe(true);
    expect(isNoData(NOT_APPLICABLE)).toBe(false);
  });

  it("저장된 줄이 하나도 없으면 정보 없음, 조회가 실패했으면 수집 오류", () => {
    expect([designationStatus([], TODAY), ghsStatus([]), fireStatus([]), seaStatus([])].map((j) => j.status)).toEqual(Array(4).fill("정보 없음"));
    const f = fail("A", "C", "D", "E");
    expect([designationStatus([], TODAY, f), ghsStatus([], f), fireStatus([], f), seaStatus([], f)].map((j) => j.status)).toEqual(Array(4).fill("수집 오류"));
  });

  it("조회가 실패해도 예전 값이 있으면 그 값으로 판단하고 예전 값이라고 알린다", () => {
    expect(designationStatus([EXISTING, NOW], TODAY, fail("A"))).toMatchObject({ status: "조건부 해당", stale: true });
    expect(designationStatus([EXISTING, NOW], TODAY).stale).toBeUndefined();
  });
});

describe("유해화학물질 지정", () => {
  it("분류 목록을 받았는데 지정이 없으면 비해당, CAS 가 자료에 없으면 정보 없음", () => {
    expect(designationStatus([EXISTING, LAW_NO], TODAY).status).toBe("비해당");
    expect(designationStatus([row("A", "", NOT_FOUND)], TODAY).status).toBe("정보 없음");
  });

  it("함량 조건이 있으면 조건부 해당이고, 조건 글자는 자료 그대로다(숫자를 코드에 두지 않음)", () => {
    const j = designationStatus([EXISTING, NOW, LAW_YES], TODAY);
    expect(j.status).toBe("조건부 해당");
    expect(j.list.map((g) => g.content)).toEqual(["인체급성유해성 : 5%, 생태유해성 : 2.5%"]);
  });

  it("함량 조건이 없으면 해당", () => {
    expect(designationStatus([row("A", "금지물질", "해당 · 고유번호 1")], TODAY).status).toBe("해당");
  });

  it("시행 전이면 시행일을 알리고, 시행일이 되면 저절로 시행 중이 된다", () => {
    expect(designationsOf([FUTURE])[0]).toMatchObject({ effectiveOn: "2026-12-19", exception: null });
    expect(designationStatus([FUTURE], "2026-12-18").upcomingOn).toBe("2026-12-19");
    expect(designationStatus([FUTURE], "2026-12-19").upcomingOn).toBeNull();
  });

  it("시행 전 지정이 MSDS 에 없는 것은 불일치가 아니지만, 시행 중인데 없으면 확인 필요", () => {
    expect(designationStatus([FUTURE, LAW_NO], TODAY).status).toBe("조건부 해당");
    expect(designationStatus([NOW, LAW_NO], TODAY).status).toBe("확인 필요");
    expect(designationStatus([EXISTING, LAW_YES], TODAY).status).toBe("확인 필요");
  });

  it("한 품목에 지정이 여럿이면 모두 남기고, 하나라도 시행 중이면 시행 예정이 아니다", () => {
    const j = designationStatus([FUTURE, row("A", "사고대비물질", "해당 · 함량 이를 98% 이상 함유한 혼합물")], TODAY);
    expect(j.list.map((g) => g.category)).toEqual(["인체등유해성물질", "사고대비물질"]);
    expect(j.upcomingOn).toBeNull();
  });
});

describe("GHS·소방·해상", () => {
  it("환경부 GHS 분류가 없는 것은 정보 없음이고, MSDS 에 분류가 있으면 알린다", () => {
    const j = ghsStatus([row("D", "GHS 분류", NOT_APPLICABLE), row("B", "유해성·위험성 분류", "급성 독성(경구) : 구분4")]);
    expect(j.status).toBe("정보 없음");
    expect(j.basis).toContain("MSDS");
    expect(ghsStatus([row("D", "GHS 분류", NOT_APPLICABLE), row("B", "유해성·위험성 분류", "자료없음")]).basis).not.toContain("MSDS");
  });

  it("소방청 '비위험물'은 비해당, MSDS 와 다르면 확인 필요, 소방청에 없으면 MSDS 로", () => {
    const C = (v: string) => row("C", "위험물안전관리법 품명", v);
    const B = (v: string) => row("B", "위험물안전관리법에 의한 규제", v);
    expect(fireStatus([C(NOT_APPLICABLE), B(NOT_APPLICABLE)]).status).toBe("비해당");
    expect(fireStatus([C(NOT_APPLICABLE), B("제1류: 질산염류")]).status).toBe("확인 필요");
    expect(fireStatus([C("제1류 산화성고체 질산염류"), B(NOT_APPLICABLE)]).status).toBe("해당");
    expect(fireStatus([row("C", "", NOT_FOUND), B(NOT_APPLICABLE)]).status).toBe("비해당");
    expect(fireStatus([C(NO_DATA)]).status).toBe("정보 없음");
  });

  it("UN 번호 칸이 비어 저장된 '해당 없음'은 해상 위험물 비해당이 아니라 정보 없음", () => {
    expect(seaStatus([row("C", "UN 번호", NOT_APPLICABLE)]).status).toBe("정보 없음");
    expect(seaStatus([row("E", "UN 번호", NOT_APPLICABLE, "MSDS")]).status).toBe("정보 없음");
    expect(seaStatus([row("E", "", NOT_FOUND, "UN 9999")]).status).toBe("확인 필요");
    expect(seaStatus([row("E", "IMDG 등급", "8", "UN 1823")]).status).toBe("해당");
  });

  it("위험 점은 모두 비해당일 때만 비해당", () => {
    const no = { status: "비해당", basis: "" } as const;
    expect(riskOverall([no, no, no])).toBe("비해당");
    expect(riskOverall([no, { status: "정보 없음", basis: "" }])).toBe("확인 안 됨");
    expect(riskOverall([no, { status: "수집 오류", basis: "" }, { status: "조건부 해당", basis: "" }])).toBe("해당");
  });
});

describe("세관장확인", () => {
  const r = (...a: string[]) => a.map((applies) => ({ applies }));
  it("확인 필요 줄만 있으면 비해당이 아니라 확인 필요", () => {
    expect(importStatus(r("확인 필요", "용도에 따라")).status).toBe("확인 필요");
    expect(importStatus(r("항상", "확인 필요")).status).toBe("해당");
    expect(importStatus(r("해당 없음(다른 물질)")).status).toBe("비해당");
  });
  it("요건이 조회되지 않은 것과 조회 실패를 나눈다", () => {
    expect(importStatus([]).status).toBe("비해당");
    expect(importStatus([], true).status).toBe("수집 오류");
    expect(byUseStatus([], true).status).toBe("수집 오류");
    expect(byUseStatus(r("용도에 따라")).status).toBe("조건부 해당");
  });
});

describe("지정 고시 변경 줄: 물질과 제품을 나눔", () => {
  it("제품 함량 정보가 없으면 어떤 품목·어떤 함량이든 제품 적용은 확인 필요", () => {
    for (const basis of ["인체급성유해성 25%", "생태유해성 2.5%", "사고대비물질: 가짜 및 이를 98% 이상 함유한 혼합물", "지정"])
      expect(judgeDesignationChange(basis, "2026-12-19", TODAY, "지정").product.status).toBe("확인 필요");
  });
  it("조건은 고시에서 읽은 글자 그대로, 시행 전이면 시행일을 같이", () => {
    expect(judgeDesignationChange("인체급성유해성 25%", "2026-12-19", TODAY, "지정")).toMatchObject({ condition: "인체급성유해성 25%", substance: { status: "지정 예정", upcomingOn: "2026-12-19" } });
    expect(judgeDesignationChange("지정", "2026-01-01", TODAY, "지정")).toMatchObject({ condition: null, substance: { status: "해당", upcomingOn: null } });
  });
});

describe("시행 전날·당일·다음 날(서울 날짜)", () => {
  const E = "2026-12-19";
  const at = (kind: "지정" | "기준 변경" | "해제") => ["2026-12-18", "2026-12-19", "2026-12-20"].map((d) => judgeDesignationChange("인체급성유해성 25%", E, d, kind).substance);
  it("날짜는 서울 자정에 바뀐다(UTC 15시)", () => {
    expect(seoulDate(new Date("2026-12-18T14:59:59Z"))).toBe("2026-12-18");
    expect(seoulDate(new Date("2026-12-18T15:00:00Z"))).toBe("2026-12-19");
    expect(judgeDesignationChange("x", E, seoulDate(new Date("2026-12-18T14:59:59Z")), "지정").substance.status).toBe("지정 예정");
    expect(judgeDesignationChange("x", E, seoulDate(new Date("2026-12-18T15:00:00Z")), "지정").substance.status).toBe("해당");
  });
  it("지정: 전날은 '지정 예정'이고 효력이 없다고 말한다. 당일부터 해당", () => {
    const [b, t, a] = at("지정");
    expect([b.status, t.status, a.status]).toEqual(["지정 예정", "해당", "해당"]);
    expect(b.text).toContain("아직 효력이 없습니다");
    expect(b.text).toContain("D-1");
    expect(t.text).toContain("오늘(2026-12-19)부터");
    expect(a.text).toContain("시행 중");
  });
  it("해제: 전날까지는 지금 지정이 적용되고, 당일부터 해제", () => {
    const [b, t, a] = at("해제");
    expect([b.status, t.status, a.status]).toEqual(["해제 예정", "지정 해제", "지정 해제"]);
    expect(b.text).toContain("지금 지정이 그대로 적용");
  });
  it("기준 변경: 전날까지는 지금 기준이 적용된다고 말한다", () => {
    const [b, t] = at("기준 변경");
    expect([b.status, t.status]).toEqual(["기준 변경 예정", "해당"]);
    expect(b.text).toContain("지금 기준이 적용");
  });
  it("폐지 판: 전날까지 폐지 예정, 당일부터 폐지. 다른 개정은 시행", () => {
    expect(["2026-12-18", E, "2026-12-20"].map((d) => effectiveLabel("타법폐지", E, d))).toEqual(["폐지 예정", "폐지", "폐지"]);
    expect(effectiveLabel("일부개정", E, TODAY)).toBe("시행");
  });
  it("시행일을 모르면 효력을 정하지 않는다", () => {
    for (const k of ["지정", "기준 변경", "해제"] as const) expect(judgeDesignationChange("x", null, TODAY, k).substance).toMatchObject({ status: "확인 필요", upcomingOn: null });
    expect(designationPhaseText(null, TODAY)).not.toContain("시행 중");
  });
  it("품목 상세의 지정 줄도 같은 날짜 규칙", () => {
    expect(designationPhaseText(E, "2026-12-18")).toContain("지금은 효력 없음");
    expect(designationPhaseText(E, E)).toContain("오늘");
    expect(designationPhaseText(E, "2026-12-20")).toContain("시행 중");
  });
  it("부칙에 경과조치·유예가 있으면 알린다. 부칙을 못 읽었으면 있다고도 없다고도 하지 않는다", () => {
    expect(hasTransition(["제1조(시행일) …", "제2조(경과조치) …"])).toBe(true);
    expect(hasTransition(["제1조(시행일) 고시한 날부터"])).toBe(false);
    expect(hasTransition(null)).toBe(false);
  });
});

describe("새 품목", () => {
  it("아직 조회하지 않은 세관장확인은 비해당이 아니라 정보 없음", () => {
    expect(importStatus([], false, false).status).toBe("정보 없음");
    expect(byUseStatus([], false, false).status).toBe("정보 없음");
    expect(importStatus([{ applies: "항상" }], false, false).status).toBe("해당");
    const d = (o: object) => ({ chem: [{}], log: [], lastSeenAt: "2026-12-12T00:00:00Z", ...o }) as never;
    expect(customsCollected(d({}))).toBe(true);
    expect(customsCollected(d({ chem: [] }))).toBe(false);
    expect(customsCollected(d({ log: [{ action: "코드 변경", changedAt: "2026-12-12T03:00:00Z" }] }))).toBe(false);
    expect(customsCollected(d({ log: [{ action: "알림 끄기", changedAt: "2026-12-12T03:00:00Z" }] }))).toBe(true);
  });
});

describe("수집: 빈칸을 '해당 없음'으로 저장하지 않는다", () => {
  const item = { no: 99, nameKo: "시험품목", cas: "999999-90-5", hs6: "000000", hsk10: [], sharedCode: "아니오", use: "미확인", note: "" };
  const run = async (hazardClass: string, hazards: { code: string; detail: string }[]) => {
    const adapters = {
      A: { lookupByCas: async () => ({ found: false, substances: [] }) },
      B: { lookupByCas: async () => ({ found: true, chemicals: [{ unNo: "", regulations: [], hazards }] }) },
      C: { lookupByCas: async () => ({ found: true, material: { hazardClass, unNo: "" } }) },
      D: { lookupByCas: async () => ({ found: false, substances: [] }) },
      E: { lookupByUn: async () => ({ found: false }) },
    } as unknown as ChemAdapters;
    const { rows } = await buildChemBaseline({ adapters, items: [item as never], delayMs: 0 });
    const of = (s: string, c: string) => rows.find((r) => r.source === s && r.category === c)?.value;
    return { fire: of("C", "위험물안전관리법 품명"), hazard: of("B", "유해성·위험성 분류"), rows };
  };

  it("소방청 품명이 비었으면 자료없음, '비위험물'이라고 적혀 있으면 해당 없음", async () => {
    expect((await run("", [])).fire).toBe(NO_DATA);
    expect((await run("비위험물 비위험물", [])).fire).toBe(NOT_APPLICABLE);
  });
  it("MSDS 유해성 분류 칸이 없으면 자료없음", async () => {
    expect((await run("비위험물", [])).hazard).toBe(NO_DATA);
    expect((await run("비위험물", [{ code: "B02", detail: "해당없음" }])).hazard).toBe(NOT_APPLICABLE);
  });
  it("자료없음은 위험물 지정·해제 비교에서 '모름'이라 가짜 해제가 생기지 않는다", () => {
    expect(hazmatStates([{ source: "C", category: "위험물안전관리법 품명", value: NO_DATA }]).C.known).toBe(false);
  });
});
