import { describe, expect, it } from "vitest";
import { contractToCall, fitDrivers, type Driver } from "../fleet";

// 가명 기사만 쓴다.
const d = (id: string, active: boolean, employment?: Driver["employment"], regions: string[] = []): Driver => ({
  id, name: `기사 ${id}`, capacityKg: 5000, regions, active, employment,
});
const on = (list: Driver[]) => list.filter((x) => x.active).map((x) => x.id);

describe("오늘 기사 수 맞추기: 정직원 · 용달", () => {
  it("모자라면 정직원을 먼저 켜고, 용달은 저절로 켜지 않는다", () => {
    const list = [d("1", true, "direct"), d("2", false, "contract"), d("3", false, "direct")];
    expect(on(fitDrivers(list, 3, []))).toEqual(["1", "3"]);
  });

  it("용달이 있으면 새 기사를 만들지 않고, 연락해 볼 용달을 알려 준다", () => {
    const list = [d("1", true, "direct"), d("2", false, "contract")];
    const next = fitDrivers(list, 3, []);
    expect(next).toHaveLength(2);
    expect(contractToCall(next, 3)).toEqual({ short: 2, candidates: [list[1]] });
  });

  it("용달이 없으면 예전처럼 새 기사를 더한다", () => {
    expect(fitDrivers([d("1", true)], 2, [])).toHaveLength(2);
  });

  it("남으면 용달부터 끈다", () => {
    const list = [d("1", true, "contract", ["r"]), d("2", true, "direct")];
    expect(on(fitDrivers(list, 1, ["r"]))).toEqual(["2"]);
  });
});
