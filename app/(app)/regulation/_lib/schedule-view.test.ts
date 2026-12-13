import { describe, expect, it } from "vitest";
import { parseView, viewHref } from "../_components/view";
import type { Schedule } from "./deadlines";
import { searchTerms } from "./list-search";
import { inRange, monthDays, nearestFirst, searchItems, shiftMonth, toScheduleItem, type ScheduleNames } from "./schedule-view";

const row = (over: Partial<Schedule>): Schedule => ({
  id: "law:1:2026-12-23", date: "2026-12-23", days: 10, stage: "D-14", title: "예시법", source: "국내 법령", kind: "시행", items: [3, 4], href: "https://example.org", ...over,
});
const names: ScheduleNames = {
  itemName: (no) => ({ 3: "인산", 4: "요소" })[no],
  itemWords: (no) => (no === 4 ? ["57-13-6"] : []),
  country: (c) => ({ VN: "베트남" })[c] ?? c,
  linkOf: () => null,
  noticeSource: () => "국민참여입법센터",
};

describe("일정 줄 모양", () => {
  it("법령은 품목과 공포일, 근거 줄이 없으면 원문을 새 창으로 연다", () => {
    expect(toScheduleItem(row({ version: { word: "공포", promulgatedOn: "2026-09-22", no: "1" } }), names)).toMatchObject({
      tag: "시행", tone: "effect", sub: "인산 외 1개 · 2026-09-22 공포", href: "https://example.org", external: true,
    });
    expect(toScheduleItem(row({}), { ...names, linkOf: () => "/regulation?sel=1" })).toMatchObject({ href: "/regulation?sel=1", external: false });
    expect(toScheduleItem(row({ href: "" }), names)).toMatchObject({ href: null, external: false });
  });
  it("예고는 의견 마감, 해외는 나라, 해외 초안의 의견 마감은 의견 마감 색", () => {
    expect(toScheduleItem(row({ id: "notice:1", kind: "의견 마감", all: true }), names)).toMatchObject({ tag: "의견 마감", tone: "comment", sub: "모든 품목 · 국민참여입법센터" });
    const foreign = row({ id: "foreign:1", source: "해외 · VN", items: [4] });
    expect(toScheduleItem(foreign, names)).toMatchObject({ tag: "시행", tone: "foreign", sub: "요소 · 해외 · 베트남" });
    expect(toScheduleItem({ ...foreign, kind: "의견 마감" }, names).tone).toBe("comment");
  });
  it("품목 이름·CAS·법령 이름·종류·나라로 찾는다", () => {
    const items = [toScheduleItem(row({}), names), toScheduleItem(row({ id: "foreign:1", source: "해외 · VN", title: "초안", items: [], kind: "의견 마감" }), names)];
    const hits = (q: string) => searchItems(items, searchTerms(q)).map((i) => i.title);
    expect(hits("인산")).toEqual(["예시법"]);
    expect(hits("57-13-6")).toEqual(["예시법"]);
    expect(hits("베트남")).toEqual(["초안"]);
    expect(hits("의견 마감")).toEqual(["초안"]);
  });
});

describe("범위·달력", () => {
  it("7일·30일은 오늘을 넣고 지난 일정은 따로", () => {
    expect([-1, 0, 7, 8].map((d) => inRange(d, 7))).toEqual([false, true, true, false]);
    expect([30, 31].map((d) => inRange(d, 30))).toEqual([true, false]);
    expect([-1, 0, 400].map((d) => inRange(d, "all"))).toEqual([false, true, true]);
    expect([-1, 0].map((d) => inRange(d, "past"))).toEqual([true, false]);
  });
  it("오늘에 가까운 날부터 늘어놓는다", () => {
    const at = (days: number) => toScheduleItem(row({ id: `law:${days}`, days }), names);
    expect([at(9), at(0), at(3)].sort(nearestFirst).map((i) => i.days)).toEqual([0, 3, 9]);
    expect([at(-9), at(-1)].sort(nearestFirst).map((i) => i.days)).toEqual([-1, -9]);
  });
  it("달력은 일요일부터 주 단위로 채우고 해를 넘긴다", () => {
    const days = monthDays("2026-12");
    expect([days[0], days.at(-1), days.length]).toEqual(["2026-11-29", "2027-01-02", 35]);
    expect(monthDays("2026-02")).toHaveLength(28);
    expect([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });
});

describe("일정 탭 주소", () => {
  it("기본값은 주소에 남기지 않고 잘못된 값은 버린다", () => {
    const v = parseView({ tab: "schedule", range: "7", month: "2026-12", day: "2026-12-23" });
    expect(viewHref(v, {})).toBe("/regulation?tab=schedule&range=7&month=2026-12&day=2026-12-23");
    expect(viewHref(v, { range: 30, month: null, day: null })).toBe("/regulation?tab=schedule");
    expect(parseView({ tab: "schedule", range: "x", month: "2026-13", day: "2026-02-30" })).toMatchObject({ range: 30, month: null, day: null });
  });
  it("범위·날을 바꾸면 1쪽으로, 달만 넘기면 쪽을 유지한다", () => {
    const v = parseView({ tab: "schedule", page: "2" });
    expect(viewHref(v, { month: "2027-01" })).toContain("page=2");
    expect(viewHref(v, { range: "all" })).not.toContain("page");
  });
});
