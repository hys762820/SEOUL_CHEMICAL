import { describe, expect, it, vi } from "vitest";
import { actionFor, domesticDates, filterSchedule, pendingVersions, schedule, type Deadline } from "./deadlines";
import { extraDates } from "./deadline-data";
import { addDays } from "./effective-text";
import type { LawRowView } from "./screen-data";
import type { NoticeView } from "./notice-view";
import type { AdRuleView } from "./antidumping-view";

vi.mock("./overseas-check", () => ({ OVERSEAS_TABLE: "regulation_overseas_docs" }));

const today = "2028-02-28";
const base: Deadline = { id: "a", date: today, title: "예시", source: "국내 법령", kind: "시행", items: [3], href: "" };
const at = (days: number) => ({ ...base, id: String(days), date: addDays(today, days) });
const law = {
  watch: { kind: "law", name: "예시법", applies: "항상" },
  version: { lawKey: "123", effectiveOn: today, effectiveDates: [today, today, at(7).date, at(31).date] },
  endsOn: at(30).date, related: { all: true, items: [] }, url: "https://example.org",
} as unknown as LawRowView;
const notice = { id: 1, kind: "행정", title: "예시", lawName: "예시법", endsOn: today, status: "" } as NoticeView;

describe("시행·대응 일정", () => {
  it.each([
    [-30, "최근 30일 경과"], [-1, "최근 30일 경과"], [0, "오늘"], [1, "D-1"],
    [2, "D-7"], [7, "D-7"], [8, "D-14"], [14, "D-14"], [15, "D-30"], [30, "D-30"], [31, "30일 이후"],
  ] as const)("윤년 기준 %i일 차를 겹치지 않게 분류한다", (days, stage) => {
    expect(schedule([at(days)], today)[0]).toMatchObject({ days, stage });
  });
  it("없는 날짜, 31일 전은 빼고 오늘부터 가까운 날짜 순으로 정렬한다", () => {
    expect(schedule([at(-2), at(-31), at(1), at(0), at(-1), at(1), { ...base, date: "2028-02-30" }], today)
      .map((r) => r.days)).toEqual([0, 1, -1, -2]);
  });
  it("중복 시행일과 종료 후 날짜를 빼고 일부 조항과 적용 종료를 구분한다", () => {
    const rows = schedule(domesticDates([law], [], new Map()), today);
    expect(rows.map((r) => r.kind)).toEqual(["시행", "일부 조항 시행", "적용 종료"]);
    expect(actionFor(rows[1])).toContain("준비 서류");
  });
  it("취소·기한 미상·비해당은 제외하고 공통 법령은 품목 선택과 무관하게 남긴다", () => {
    const notices: NoticeView[] = [notice, { ...notice, id: 2, endsOn: null }, { ...notice, id: 3, status: "취소" },
      { ...notice, id: 4, applies: "해당 없음(다른 물질)" }];
    const groups = new Map([["예시법", { all: false, items: [{ no: 3, nameKo: "품목", reason: "" }], reason: "" }]]);
    const rows = schedule(domesticDates([law], notices, groups), today);
    expect(rows).toHaveLength(4);
    expect(filterSchedule(rows, "3", "의견 마감")).toHaveLength(1);
    expect(filterSchedule(rows, "4", "")).toHaveLength(3);
  });
  it("반덤핑 확인 후보와 기간 미상은 확정 기한으로 잡지 않는다", () => {
    const rule = { id: 1, periodEnd: today, matched: [{ no: 3, level: "걸림" }, { no: 4, level: "확인 필요" }] } as AdRuleView;
    const rows = domesticDates([], [], new Map(), [rule, { ...rule, id: 2, periodEnd: null }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].items).toEqual([3]);
  });
  it("연말을 넘기는 예고와 경과한 예고의 확인 항목은 다르다", () => {
    const n = { ...base, kind: "의견 마감" as const, date: "2027-01-01" };
    const [tomorrow] = schedule([n], "2026-12-31");
    expect(tomorrow.days).toBe(1);
    expect(actionFor(tomorrow)).toContain("제출");
    expect(actionFor(schedule([n], "2027-01-02")[0])).toContain("재예고");
  });
  it("해외 초안은 의견 기한만 쓰고 종료 표시된 미래 기한은 제외한다", async () => {
    const draft = { id: 1, source: "vn-chinhphu-draft", country: "VN", title: "예시", comment_to: at(7).date,
      effective_on: today, item_nos: [3], comment_status: "open" };
    const q = { select: () => q, or: () => q, order: () => q, in: () => q, eq: () => q, limit: () => ({ data: [] }),
      range: () => ({ data: [draft, { ...draft, id: 2, comment_status: "closed" },
        { ...draft, id: 3, source: "vn-vanban", effective_on_multi: true }] }) };
    const result = await extraDates({ from: (name: string) => {
      if (name === "regulation_changes") throw new Error("조회 실패");
      return q;
    } } as never, today);
    expect(result.missing).toEqual(["국내 지정 변경"]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({ date: at(7).date, kind: "의견 마감" });
    expect(result.rows[1]).toMatchObject({ date: today, kind: "시행", detail: "복수 시행일 · 원문 확인" });
  });
  it("해외 조회 실패 시 국내 지정 변경과 오류 출처를 함께 남긴다", async () => {
    const q = { select: () => q, or: () => q, gte: () => q, order: () => q,
      range: () => ({ data: [{ id: 1, field: "예시", effective_on: today, item_no: 3 }] }) };
    const db = { from: (name: string) => {
      if (name !== "regulation_changes") throw new Error("조회 실패");
      return q;
    } };
    const result = await extraDates(db as never, today);
    expect(result.missing).toEqual(["해외 규제"]);
    expect(result.rows[0]).toMatchObject({ date: today, items: [3], kind: "지정 변경" });
  });
  // 2026-12-13: 법령마다 가장 최근 공포 판 하나만 보아 일정에서 빠졌던 시행일 7개. 마지막 값이 최근 판이다(공포번호는 지어낸 값)
  it("먼저 공포되고 아직 시행 전인 판의 시행일도 각각 한 줄로 넣는다", () => {
    const missed: Record<string, string[]> = {
      약사법: ["2026-12-23", "2027-04-21", "2027-09-16"],
      화장품법: ["2027-04-29", "2027-09-16"],
      "마약류 관리에 관한 법률": ["2027-09-16"],
      물류정책기본법: ["2027-09-23"],
    };
    const now = "2026-12-13";
    const laws = Object.entries(missed).map(([name, dates], k) => ({
      watch: { kind: "law", name, applies: "항상" },
      version: { lawKey: String(k), promulgationNo: "29999", promulgatedOn: "2026-12-01", effectiveOn: "2028-01-01", effectiveDates: [] },
      pastHistory: [
        { detectedAt: "2026-12-02", text: "공포 2026-12-01 제29999호 / 시행 2028-01-01" },
        ...dates.map((d, i) => ({ detectedAt: "2026-10-01", text: `공포 2026-09-22 제2000${i}호 / 시행 ${d}` })),
        { detectedAt: "2025-01-01", text: "공포 2024-01-02 제10000호 / 시행 2025-01-02" },
      ],
      endsOn: null, related: { all: true, items: [] }, url: "https://example.org",
    })) as unknown as LawRowView[];
    const rows = schedule(domesticDates(laws, [], new Map()), now);
    for (const [name, dates] of Object.entries(missed)) {
      expect(rows.filter((r) => r.title === name).map((r) => r.date)).toEqual([...dates, "2028-01-01"]);
    }
    expect(rows.find((r) => r.title === "약사법")).toMatchObject({ days: 10, kind: "시행", version: { no: "20000", promulgatedOn: "2026-09-22" } });
    // 홈 기한이 쓰는 값도 같은 날짜(최근 판은 홈이 따로 넣으므로 뺀다)
    expect(pendingVersions(laws[0], now).map((v) => v.effectiveOn)).toEqual(missed.약사법);
  });
});
