// 113단계: 판이 그대로인 법률은 시행일을 다시 묻지 않고 표 값을 쓴다(월요일은 전부 다시 확인). 실제 API·DB 를 쓰지 않는다.
import { describe, expect, it } from "vitest";
import type { LawVersion } from "../_adapters/law-go-kr";
import { fetchLawVersions, isLawFullCheckDay, reuseEffectiveDates, type DbLawRow } from "./law-check";
import type { LawWatch } from "./law-watch";

const hit = (over: Partial<LawVersion> = {}): LawVersion =>
  ({ kind: "law", lawKey: "L1", name: "시험법", lawType: "법률", versionKey: "V2", promulgatedOn: "2026-10-20", promulgationNo: "100", revisionType: "일부개정", effectiveOn: "2027-04-21", ministry: "시험부", ...over }) as LawVersion;
const old = (over: Partial<DbLawRow> = {}): DbLawRow =>
  ({ id: 1, kind: "law", lawKey: "L1", name: "시험법", versionKey: "V2", promulgatedOn: "2026-10-20", promulgationNo: "100", revisionType: "일부개정", effectiveOn: "2027-04-21", effectiveDates: ["2027-04-21", "2027-10-21"], isActive: true, firstSeenOn: "2026-12-01", ...over }) as DbLawRow;

describe("reuseEffectiveDates", () => {
  it("판이 그대로고 시행일이 목록 안이면 표의 시행일·목록을 그대로", () => {
    expect(reuseEffectiveDates(hit(), old(), false)).toMatchObject({ effectiveOn: "2027-04-21", effectiveDates: ["2027-04-21", "2027-10-21"] });
  });
  it("월요일(전부 다시 확인)·판 바뀜·공포번호 바뀜·표에 목록 없음·오늘 시행일이 목록 밖이면 다시 묻는다(null)", () => {
    expect(reuseEffectiveDates(hit(), old(), true)).toBeNull();
    expect(reuseEffectiveDates(hit({ versionKey: "V3" }), old(), false)).toBeNull();
    expect(reuseEffectiveDates(hit({ promulgationNo: "101" }), old(), false)).toBeNull();
    expect(reuseEffectiveDates(hit(), old({ effectiveDates: null }), false)).toBeNull();
    expect(reuseEffectiveDates(hit({ effectiveOn: "2027-05-01" }), old(), false)).toBeNull(); // 시행일 정정 흔적
    expect(reuseEffectiveDates(hit(), undefined, false)).toBeNull(); // 처음 보는 법령
  });
  it("월요일인지(서울)", () => {
    expect(isLawFullCheckDay("2026-12-14")).toBe(true); // 월
    expect(isLawFullCheckDay("2026-12-11")).toBe(false); // 금
  });
});

describe("fetchLawVersions 요청 수", () => {
  const watch = [{ name: "시험법", kind: "law", query: "시험법" }] as unknown as LawWatch[];
  const adapter = () => {
    const calls: string[] = [];
    return {
      calls,
      a: {
        source: "sample",
        searchCurrent: async () => (calls.push("current"), [hit()]),
        searchHistory: async () => (calls.push("history"), [hit({ effectiveOn: "2027-04-21" }), hit({ effectiveOn: "2027-10-21" })]),
        getBaseEffective: async () => (calls.push("base"), "2027-04-21"),
      } as never,
    };
  };
  it("판이 그대로면 연혁·원문 요청을 하지 않는다", async () => {
    const { a, calls } = adapter();
    const r = await fetchLawVersions(a, "2026-12-11", watch, 0, { known: new Map([["law|L1", old()]]), fullCheck: false });
    expect(calls).toEqual(["current"]);
    expect(r.reused).toBe(1);
    expect(r.found[0].version.effectiveDates).toEqual(["2027-04-21", "2027-10-21"]);
  });
  it("월요일이나 표가 없으면 예전처럼 연혁·원문까지", async () => {
    const mon = adapter();
    await fetchLawVersions(mon.a, "2026-12-14", watch, 0, { known: new Map([["law|L1", old()]]), fullCheck: true });
    expect(mon.calls).toEqual(["current", "history", "base"]);
    const none = adapter();
    const r = await fetchLawVersions(none.a, "2026-12-11", watch, 0);
    expect(none.calls).toEqual(["current", "history", "base"]);
    expect(r.reused).toBe(0);
  });
});
