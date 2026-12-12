import { describe, expect, it } from "vitest";
import { weighBlock } from "../driver-core";

describe("관공서 계근표 사진 (weighBlock)", () => {
  it("관공서 · 출발 전 · 사진 없음 → 막음", () => {
    expect(weighBlock({ gov: true, departedAt: null, weighPhotos: 0 })).toMatch(/계근표/);
  });
  it("사진을 올리면 출발 가능", () => {
    expect(weighBlock({ gov: true, departedAt: null, weighPhotos: 1 })).toBeNull();
  });
  it("아파트 운행은 상관없음", () => {
    expect(weighBlock({ gov: false, departedAt: null, weighPhotos: 0 })).toBeNull();
    expect(weighBlock({ departedAt: null })).toBeNull();
  });
  it("이미 출발했으면 막지 않음 (사무실 대신 입력 등)", () => {
    expect(weighBlock({ gov: true, departedAt: 1, weighPhotos: 0 })).toBeNull();
  });
});
