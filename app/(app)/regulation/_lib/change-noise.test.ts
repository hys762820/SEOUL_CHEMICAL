// 허위 알림은 막고 진짜 변경은 잡는지(2026-12-12, 1.5단계). 수집 → 비교 → 메일 글까지 메모리에서만 돈다. DB·메일·외부 요청 없음. 값은 지어낸 것.
import { describe, expect, it } from "vitest";
import type { LawAdapter, LawVersion } from "../_adapters/law-go-kr";
import { buildRegulationAlert } from "./alert";
import { buildChemBaseline, type ChemAdapters } from "./chem-baseline";
import { diffListings, designationChange, DESIGNATION_NOTICES, type Listing } from "./chem-designation";
import { LAW_EFFECTIVE_FIELD, LAW_ENDED_FIELD } from "./change-words";
import { customsAllBlank, guardBlanks, normText, sameText } from "./collect-guard";
import { fetchLawVersions, planLaws, type DbLawRow } from "./law-check";
import { noticeCorrection } from "./law-notices";
import type { LawWatch } from "./law-watch";
import { customsFact, factsFromChem, hazmatChanges, planTable, type Change, type ChangeSource, type Fact } from "./regulation-check";
import { HAZMAT_FIELD } from "./hazmat-view";
import { designationStatus, fireStatus, seaStatus, type StatusRow } from "./reg-status";

const ITEM = { no: 91, nameKo: "시험품목", cas: "999999-90-5", hs6: "000000", hsk10: [], sharedCode: "아니오", use: "미확인", note: "" };
const CAS = new Map([[ITEM.cas, { no: ITEM.no, nameKo: ITEM.nameKo }]]);
const TODAY = "2026-12-12";
const mail = (changes: Change[]) => buildRegulationAlert({ changes, failures: [], date: TODAY, to: ["x@example.com"] });

type Cls = { typeName: string; uniqueNo: string; content: string; exception: string; noticeInfo: string; noticeDate: string };
const CLS: Cls = { typeName: "인체등유해성물질", uniqueNo: "2099-1-1", content: "인체급성유해성 : 25%", exception: "", noticeInfo: "가짜고시 제1호", noticeDate: "20260101" };
type Day = { cls?: Cls[]; aFound?: boolean; aThrow?: boolean; hazard?: string; reg?: string; fire?: string; un?: string; cFound?: boolean; cThrow?: boolean; ghs?: boolean; imdg?: string };

/** 하루치 공식 응답(모의) → 비교 줄 */
async function collect(d: Day = {}) {
  const adapters = {
    A: { lookupByCas: async () => { if (d.aThrow) throw new Error("HTTP 500"); return { found: d.aFound ?? true, substances: d.aFound === false ? [] : [{ nameEng: "x", classifications: d.cls ?? [CLS] }] }; } },
    B: { lookupByCas: async () => ({ found: true, chemicals: [{ unNo: "", regulations: [{ code: "O1", upCode: "O", level: 1, name: "위험물안전관리법에 의한 규제", detail: d.reg ?? "해당없음" }], hazards: [{ code: "B02", detail: d.hazard ?? "급성 독성(경구) : 구분4" }] }] }) },
    C: { lookupByCas: async () => { if (d.cThrow) throw new Error("HTTP 500"); return d.cFound === false ? { found: false, material: null } : { found: true, material: { hazardClass: d.fire ?? "제1류 산화성고체 질산염류", unNo: d.un ?? "1486" } }; } },
    D: { lookupByCas: async () => ({ found: true, substances: [{ signalWord: "", mFactor: "", pictograms: [], hazards: d.ghs === false ? [] : [{ item: "산화성 고체", grade: "2", hCode: "H272" }] }] }) },
    E: { lookupByUn: async () => ({ found: true, rows: [{ classCode: d.imdg ?? "5.1", className: "산화성", subsidiary: "", packingGroup: "III", ems: "", stowage: "", specialProvisions: "", segregation: "" }] }) },
  } as unknown as ChemAdapters;
  const b = await buildChemBaseline({ adapters, items: [ITEM as never], delayMs: 0 });
  return { b, facts: factsFromChem(b, CAS) };
}
const saved = (facts: Fact[]) => facts.map((f, i) => ({ ...f, dbId: i + 1, isActive: true }));

/** run-check.ts 와 같은 순서로 비교 */
async function compare(before: Day, after: Day) {
  const old = saved((await collect(before)).facts);
  const { b, facts } = await collect(after);
  const guard = guardBlanks(old, facts, b.blanks);
  const failures = [...b.failures, ...guard.failures];
  const { plan, changes } = planTable("regulation_chem_facts", old, guard.facts, new Set<ChangeSource>(b.failures.map((f) => f.source)), undefined, guard.held);
  const hz = hazmatChanges(old, guard.facts, plan, new Set(failures.map((f) => `${f.cas}|${f.source}`)));
  // 저장한 뒤 화면이 보는 줄
  const off = new Set(plan.deactivate.map((f) => f.key));
  const upd = new Map(plan.update.map((u) => [u.dbId, u.fact]));
  const rows: StatusRow[] = [...old.filter((f) => !off.has(f.key)).map((f) => upd.get(f.dbId) ?? f), ...plan.insert].map((f) => ({ source: f.source as StatusRow["source"], category: f.row.category, value: f.compare.value, noticeInfo: f.compare.notice_info }));
  return { changes: [...hz, ...changes], failures, rows, plan };
}

describe("허위 알림이 생기지 않아야 하는 경우", () => {
  it("같은 데이터를 되풀이해 받아도 변경 0, 메일 없음", async () => {
    const r = await compare({}, {});
    expect(r.changes).toEqual([]);
    expect(mail(r.changes)).toBeNull();
  });

  it("공백·줄바꿈·전각 글자만 다르면 변경 0", async () => {
    const r = await compare({}, { cls: [{ ...CLS, content: "인체급성유해성:  ２５％", noticeInfo: "가짜고시\n제1호" }], hazard: "급성독성(경구):구분 4", fire: "제1류  산화성고체 질산염류" });
    expect(r.changes).toEqual([]);
  });

  it("분류 이름의 띄어쓰기만 바뀌어도 추가·삭제 쌍이 생기지 않는다", async () => {
    const r = await compare({}, { cls: [{ ...CLS, typeName: "인체등 유해성물질" }] });
    expect(r.changes).toEqual([]);
  });

  it("조회 실패한 날 → 복구한 날 모두 변경 0이고, 실패한 날 지난 값이 남는다", async () => {
    const r = await compare({}, { aThrow: true, cThrow: true });
    expect(r.changes).toEqual([]);
    expect(designationStatus(r.rows, TODAY, new Set(["A"]))).toMatchObject({ status: "조건부 해당", stale: true });
    expect(fireStatus(r.rows, new Set(["C"]))).toMatchObject({ status: "해당", stale: true });
    expect((await compare({}, {})).changes).toEqual([]);
  });

  it("정상 응답인데 결과가 통째로 비면 삭제·비해당이 아니라 지난 값 + 실패 기록", async () => {
    for (const after of [{ aFound: false }, { cls: [] }] as Day[]) {
      const r = await compare({}, after);
      expect(r.changes).toEqual([]);
      expect(r.failures.map((f) => f.source)).toContain("A");
      expect(designationStatus(r.rows, TODAY).status).toBe("조건부 해당");
    }
    expect((await compare({}, { ghs: false })).changes).toEqual([]);
  });

  it("칸 하나만 비어 와도 그 칸만 지키고, 거짓 '위험물 해제'가 나오지 않는다", async () => {
    const un = await compare({}, { un: "" });
    expect(un.changes).toEqual([]);
    expect(seaStatus(un.rows).status).toBe("해당");
    expect(un.failures.map((f) => f.source).sort()).toEqual(["C", "E"]);
    for (const after of [{ fire: "" }, { hazard: "" }, { cFound: false }, { cls: [{ ...CLS, content: "" }] }] as Day[]) {
      const r = await compare({}, after);
      expect(r.changes, JSON.stringify(after)).toEqual([]);
      expect(r.failures.length).toBeGreaterThan(0);
    }
    expect((await compare({ reg: "제1류" }, { reg: "" })).changes).toEqual([]);
  });

  it("세관장확인이 모든 코드에서 한꺼번에 비면 응답 이상으로 본다(코드 하나만 비면 진짜 삭제로 본다)", () => {
    const c = (hs: string) => ({ ...customsFact({ hs_code: hs, law_code: "1", law_name: "가짜법", agency_code: "1", agency_name: "가짜", document_name: "서류", start_date: "" }, new Map()), dbId: 1, isActive: true });
    const old = ["0000000001", "0000000002", "0000000003"].map(c);
    expect(customsAllBlank(old, [])).toBe(true);
    expect(customsAllBlank(old, old.slice(1))).toBe(false);
    expect(customsAllBlank(old.slice(0, 1), [])).toBe(false);
    expect(planTable("regulation_customs_requirements", old, old.slice(1), new Set()).changes.map((x) => x.change_type)).toEqual(["삭제"]);
  });

  it("뜻이 바뀌는 글자는 같은 글자로 보지 않는다", () => {
    expect(sameText("25%", "2.5%")).toBe(false);
    expect(sameText("1 0", "10")).toBe(false);
    expect(sameText("10²", "102")).toBe(false);
    expect(sameText("구분 1", "구분 2")).toBe(false);
    expect(sameText("해당 없음", "해당")).toBe(false);
    expect(normText("염산 및 이를 10% 이상")).toBe(normText("염산 및 이를\n10％ 이상"));
  });
});

describe("진짜 변경은 잡아야 한다(국내 화학물질 자료)", () => {
  const kinds = async (a: Day, b: Day) => (await compare(a, b)).changes.map((c) => `${c.change_type}:${c.field}`);
  it("새 지정, 함량 기준 변경, 시행일 변경, 유해성 등급 변경", async () => {
    expect(await kinds({}, { cls: [CLS, { ...CLS, typeName: "사고대비물질" }] })).toEqual(["추가:사고대비물질"]);
    expect(await kinds({}, { cls: [{ ...CLS, content: "인체급성유해성 : 10%" }] })).toEqual(["값 변경:인체등유해성물질 > 값"]);
    expect(await kinds({ cls: [{ ...CLS, exception: "시행일: 2026년 12월 19일" }] }, { cls: [{ ...CLS, exception: "시행일: 2027년 3월 19일" }] })).toEqual(["값 변경:인체등유해성물질 > 값"]);
    expect(await kinds({}, { hazard: "급성 독성(경구) : 구분3" })).toEqual(["값 변경:유해성·위험성 분류 > 값"]);
  });
  it("지정이 여럿일 때 하나가 빠지면 해제로 잡는다", async () => {
    expect(await kinds({ cls: [CLS, { ...CLS, typeName: "사고대비물질" }] }, {})).toEqual(["삭제:사고대비물질"]);
  });
  it("고시가 바뀌면서 함량 조건이 없어진 것은 칸 누락이 아니라 변경이다", async () => {
    expect(await kinds({}, { cls: [{ ...CLS, content: "", noticeInfo: "가짜고시 제2호" }] })).toHaveLength(2);
  });
  it("소방청이 '비위험물'이라고 적으면 위험물 해제로 잡고 메일에 넣는다", async () => {
    const r = await compare({}, { fire: "비위험물 비위험물" });
    expect(r.changes.map((c) => c.field)).toContain(HAZMAT_FIELD.C);
    expect(mail(r.changes)?.text).toContain("시험품목");
  });
  it("원본에 '자료없음'이라고 적힌 것은 빈칸이 아니라 바뀐 값이다", async () => {
    expect(await kinds({}, { hazard: "자료없음" })).toEqual(["값 변경:유해성·위험성 분류 > 값"]);
  });
});

describe("지정 고시 별표 비교", () => {
  const L = (m: Record<string, string>): Listing => ({ rows: 999, complete: true, file: "x", byCas: new Map(Object.entries(m)), basis: new Map(Object.entries(m)) });
  const V = { kind: "admrul", lawKey: "1", name: "x", lawType: "", versionKey: "9", promulgatedOn: "2026-12-01", promulgationNo: "2099-2", revisionType: "일부개정", effectiveOn: "2027-03-01", ministry: "", status: "현행" } as unknown as LawVersion;
  const items = [ITEM];
  it("지정·해제·함량 변경을 나누고, 기준이 같으면 남기지 않고, 목록이 덜 왔으면 비교하지 않는다", () => {
    const k = (a: Listing, b: Listing) => diffListings(a, b, items).map((d) => d.kind);
    expect(k(L({}), L({ [ITEM.cas]: "급성 25%" }))).toEqual(["지정"]);
    expect(k(L({ [ITEM.cas]: "급성 25%" }), L({}))).toEqual(["해제"]);
    expect(k(L({ [ITEM.cas]: "급성 25%" }), L({ [ITEM.cas]: "급성 10%" }))).toEqual(["기준 변경"]);
    expect(k(L({ [ITEM.cas]: "급성 25%" }), L({ [ITEM.cas]: "급성 25%" }))).toEqual([]);
    expect(k(L({ [ITEM.cas]: "급성 25%" }), { ...L({}), complete: false })).toEqual([]);
  });
  it("메일에 시행일과 남은 날이 나온다", () => {
    const d = diffListings(L({}), L({ [ITEM.cas]: "급성 25%" }), items)[0];
    expect(mail([designationChange(DESIGNATION_NOTICES[0], V, d, false)])?.text).toContain("2027-03-01 시행 (D-79)");
  });
});

describe("법령 개정·시행일 정정·폐지", () => {
  const ver = (o: Partial<LawVersion> = {}) => ({ kind: "law", lawKey: "L1", name: "시험법", lawType: "법률", versionKey: "V1", promulgatedOn: "2026-12-05", promulgationNo: "100", revisionType: "일부개정", effectiveOn: "2027-01-01", effectiveDates: ["2027-01-01"], ministry: "", status: "현행", ...o }) as LawVersion;
  const row = (o: Partial<DbLawRow> = {}) => ({ id: 1, kind: "law", lawKey: "L1", name: "시험법", versionKey: "V1", promulgatedOn: "2026-12-05", promulgationNo: "100", revisionType: "일부개정", effectiveOn: "2027-01-01", effectiveDates: ["2027-01-01"], isActive: true, firstSeenOn: "2026-12-01", ...o }) as DbLawRow;
  const watch = { name: "시험법", kind: "law", query: "시험법", applies: "공통 적용" } as unknown as LawWatch;
  const plan = (v: LawVersion, r = row()) => planLaws([r], { found: [{ watch, version: v }], failures: [], queried: 1 }, TODAY).changes;

  it("실행 버전의 감시 목록에 없는 다른 법령은 끄지 않고 같은 판을 다시 확인하면 복구한다", () => {
    const current = row();
    const empty = planLaws([current], { found: [], failures: [], queried: 0 }, TODAY);
    expect(empty.deactivate).toEqual([]);
    const restored = planLaws([{ ...current, isActive: false }], {
      found: [{ watch, version: ver() }], failures: [], queried: 1,
    }, TODAY);
    expect(restored.update).toMatchObject([{ id: current.id, changed: false }]);
    expect(restored.changes).toEqual([]);
  });

  it("같은 판이면 0, 새 판이면 개정, 시행일만 정정되면 시행일 변경", () => {
    expect(plan(ver())).toEqual([]);
    expect(plan(ver({ versionKey: "V2", promulgatedOn: "2026-12-10", promulgationNo: "101" })).map((c) => c.field)).toEqual(["개정"]);
    const c = plan(ver({ effectiveOn: "2027-06-01", effectiveDates: ["2027-06-01"] }));
    expect(c).toMatchObject([{ field: LAW_EFFECTIVE_FIELD, effective_on: "2027-06-01" }]);
    expect(mail(c)?.text).toContain("시행일 바뀜");
  });
  it("고시 시행일과 조항별 날짜 변경을 감지한다", () => {
    expect(plan(ver({kind:"admrul", effectiveOn:"2027-02-02"}), row({kind:"admrul"}))).toMatchObject([{field: LAW_EFFECTIVE_FIELD}]);
    const r = row({effectiveDates:["2027-01-01","2027-03-03"]});
    expect(plan(ver({effectiveDates:["2027-01-01","2027-04-04"]}),r)[0].after_value).toContain("2027-04-04");
    expect(plan(ver({effectiveDates:["2027-03-03","2027-01-01"]}),r)).toEqual([]);
    expect(plan(ver({effectiveDates:[],baseMissing:true}),r)).toEqual([]);
  });
  it("시행일이 여러 개인 판은 고르는 날이 달라져도 알리지 않는다(거짓 알림 막기)", () => {
    const dates = ["2027-01-01", "2027-06-01"];
    expect(plan(ver({ effectiveOn: "2027-06-01", effectiveDates: dates }), row({ effectiveDates: dates }))).toEqual([]);
    expect(plan(ver({ effectiveOn: "2027-06-01", effectiveDates: ["2027-06-01"] }), row({ effectiveDates: null }))).toEqual([]);
  });

  const adapter = (o: { current?: LawVersion[]; history?: LawVersion[] | Error }) =>
    ({ source: "sample", searchCurrent: async () => o.current ?? [], searchHistory: async () => { if (o.history instanceof Error) throw o.history; return o.history ?? []; } }) as unknown as LawAdapter;
  const run = async (o: Parameters<typeof adapter>[0], r = row()) => {
    const f = await fetchLawVersions(adapter(o), TODAY, [watch], 0);
    return { f, p: planLaws([r], f, TODAY) };
  };
  it("현행에 없고 연혁만 남으면 폐지(또는 이름 변경)로 한 번만 알린다", async () => {
    const o = { current: [ver({ lawKey: "L2", name: "다른법" })], history: [ver({ status: "연혁" })] };
    const { f, p } = await run(o);
    expect(f.failures).toEqual([]);
    expect(p.changes).toMatchObject([{ change_type: "삭제", field: LAW_ENDED_FIELD, name_ko: "시험법" }]);
    expect(p.deactivate).toEqual([1]);
    expect(mail(p.changes)?.text).toContain("폐지 또는 이름 변경, 원문 확인");
    expect((await run(o, row({ isActive: false }))).p.changes).toEqual([]);
  });
  it("근거가 모자라면(연혁에 현행 판이 있음, 연혁도 없음, 연혁 조회 실패) 폐지라고 하지 않고 실패로 남긴다", async () => {
    for (const history of [[ver()], [], new Error("HTTP 500")]) {
      const { f, p } = await run({ history });
      expect(f.failures).toHaveLength(1);
      expect(p.changes).toEqual([]);
    }
  });
});

describe("입법예고 정정·취소", () => {
  const n = (ends_on: string | null, status = "") => ({ ends_on, status });
  it("취소와 마감일 변경만 알리고, 수정 표시나 빈칸 채움은 알리지 않는다", () => {
    expect(noticeCorrection(n("2026-12-20"), n("2026-12-20", "취소"))).toBe("취소됨");
    expect(noticeCorrection(n("2026-12-20", "취소"), n("2026-12-20", "취소"))).toBeUndefined();
    expect(noticeCorrection(n("2026-12-20"), n("2026-12-30"))).toBe("마감일 바뀜(2026-12-20 → 2026-12-30)");
    expect(noticeCorrection(n("2026-12-20"), n("2026-12-20", "수정"))).toBeUndefined();
    expect(noticeCorrection(n(null), n("2026-12-20"))).toBeUndefined();
  });
});
