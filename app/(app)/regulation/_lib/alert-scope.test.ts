import { describe, expect, it } from "vitest";
import { changeAlertsOff, lawAlertsOff, noticeAlertsOff } from "./alert-scope";
import type { LawItems } from "./change-words";

const li = (nos: number[], all = false): LawItems => ({ all, reason: "", items: nos.map((no) => ({ no, nameKo: `품목${no}`, reason: "" })) });
const laws = new Map<string, LawItems>([
  ["꺼진법", li([5, 7])], ["섞인법", li([5, 9])], ["모든법", li([], true)], ["덤핑방지관세 부과 규칙", li([5, 9])], ["예시 매점매석행위 금지 고시", li([5, 7])],
]);
const off = new Set([5, 7]);
const row = (source: string, name_ko: string, item_no: number | null = null, field = "개정") => ({ source, name_ko, item_no, field });

describe("알림 끈 품목만 걸린 줄을 뺀다", () => {
  it("법령은 관련 품목이 모두 꺼졌을 때만. 모든 품목·관련 품목 없음은 남는다", () => {
    const hide = (name: string) => changeAlertsOff(row("law", name), off, laws);
    expect([hide("꺼진법"), hide("섞인법"), hide("모든법"), hide("모르는법")]).toEqual([true, false, false, false]);
    expect([lawAlertsOff(laws.get("꺼진법"), off), lawAlertsOff(li([]), off), lawAlertsOff(null, off)]).toEqual([true, false, false]);
  });
  it("규제·지정 고시 줄은 그 품목으로 본다", () => {
    expect(changeAlertsOff(row("customs", "품목5", 5), off, laws)).toBe(true);
    expect(changeAlertsOff(row("law", "꺼진법", 9, "유해화학물질 지정"), off, laws)).toBe(false);
  });
  it("첫 품목만 저장되는 반덤핑·매점매석 줄은 묶음의 다른 품목이 켜져 있으면 남긴다", () => {
    expect(changeAlertsOff(row("law", "예시 규칙", 5, "덤핑방지관세 부과"), off, laws)).toBe(false);
    expect(changeAlertsOff(row("law", "예시 공고", 5, "관보 매점매석·긴급수급조정 공고"), off, laws)).toBe(true);
  });
  it("끈 품목이 없거나 관련 품목을 못 읽으면 빼지 않는다", () => {
    expect(changeAlertsOff(row("customs", "품목5", 5), new Set(), laws)).toBe(false);
    expect(changeAlertsOff(row("law", "꺼진법"), off, undefined)).toBe(false);
  });
  it("예고는 법령의 관련 품목과 본문에 나온 품목을 같이 본다", () => {
    expect(noticeAlertsOff({ lawName: "꺼진법" }, off, laws)).toBe(true);
    expect(noticeAlertsOff({ lawName: "꺼진법", mentionNos: [9] }, off, laws)).toBe(false);
    expect(noticeAlertsOff({ lawName: "모든법", mentionNos: [5] }, off, laws)).toBe(false);
  });
});
