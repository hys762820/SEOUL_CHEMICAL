// 수집 장애 팝업 [닫기] 기억(2026-12-13): 7일 쉬기, 새 출처·새 원인·복구 뒤 재발은 바로 보임
import { describe, expect, it } from "vitest";
import { dismissFailures, visibleFailures, type Dismissable } from "./failure-dismiss";

const vbpl: Dismissable = { label: "해외 규제 · 베트남 국가 법률 DB(vbpl.vn)", item: "", cause: "blocked", firstDay: "2026-12-11" };
const customs: Dismissable = { label: "세관장확인(관세청)", item: "1. 염화칼슘", cause: "timeout", firstDay: "2026-12-12" };
const closed = dismissFailures([vbpl], null, "2026-12-13");

describe("수집 장애 팝업 닫기", () => {
  it("같은 장애는 닫은 날부터 7일 동안 숨기고, 이어지면 7일 뒤 다시 보인다", () => {
    for (const day of ["2026-12-13", "2026-12-16", "2026-12-19"]) expect(visibleFailures([vbpl], closed, day)).toEqual([]);
    expect(visibleFailures([vbpl], closed, "2026-12-20")).toEqual([vbpl]);
    const again = dismissFailures([vbpl], closed, "2026-12-20");
    expect(visibleFailures([vbpl], again, "2026-12-26")).toEqual([]);
    expect(visibleFailures([vbpl], again, "2026-12-27")).toEqual([vbpl]);
  });

  it("다른 출처·다른 품목의 장애는 따로 보인다", () => {
    expect(visibleFailures([vbpl, customs], closed, "2026-12-14")).toEqual([customs]);
    const both = dismissFailures([customs], closed, "2026-12-14");
    expect(visibleFailures([vbpl, customs], both, "2026-12-15")).toEqual([]);
    expect(visibleFailures([vbpl, customs], both, "2026-12-20")).toEqual([vbpl]);
    expect(visibleFailures([{ ...customs, item: "2. 요소" }], both, "2026-12-15")).toHaveLength(1);
  });

  it("원인이 바뀌면 새 장애로 보인다", () => {
    expect(visibleFailures([{ ...vbpl, cause: "server" }], closed, "2026-12-14")).toHaveLength(1);
  });

  it("복구된 뒤 다시 생긴 장애(닫은 날보다 뒤에 시작)는 닫은 기록과 상관없이 보인다", () => {
    expect(visibleFailures([{ ...vbpl, firstDay: "2026-12-14" }], closed, "2026-12-15")).toHaveLength(1);
  });

  it("예전 값(닫은 날 글자)은 그날만 숨기고, 깨진 값·앞날 기록은 믿지 않는다", () => {
    expect(visibleFailures([vbpl], "2026-12-13", "2026-12-13")).toEqual([]);
    expect(visibleFailures([vbpl], "2026-12-13", "2026-12-14")).toEqual([vbpl]);
    for (const raw of [null, "", "{", "[]", "null", "3", '{"x":1}']) expect(visibleFailures([vbpl], raw, "2026-12-13")).toEqual([vbpl]);
    expect(visibleFailures([vbpl], dismissFailures([vbpl], null, "2026-12-20"), "2026-12-13")).toEqual([vbpl]);
  });

  it("기간이 지난 기록은 지우고, 저장하는 값에는 이름·원인·날짜만 있다", () => {
    expect(Object.keys(JSON.parse(dismissFailures([customs], closed, "2026-12-20")))).toEqual(["세관장확인(관세청)|1. 염화칼슘|timeout"]);
    expect(JSON.parse(closed)).toEqual({ "해외 규제 · 베트남 국가 법률 DB(vbpl.vn)||blocked": "2026-12-13" });
  });
});
