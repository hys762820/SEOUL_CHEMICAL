import { describe, expect, it } from "vitest";
import { parseFloorFilter, pickByFloor } from "./floor-filter";

describe("pickByFloor", () => {
  it("하한율 있음·없음으로 거른다", () => {
    const points = [{ hasFloor: true }, { hasFloor: false }];
    expect(pickByFloor(points, "all")).toHaveLength(2);
    expect(pickByFloor(points, "no")).toEqual([{ hasFloor: false }]);
    expect(pickByFloor(points, "yes")).toEqual([{ hasFloor: true }]);
  });

  it("모르는 값은 전체로 본다", () => {
    expect(parseFloorFilter("x").value).toBe("all");
  });
});
