// "용도에 따라" 법령·고시의 한 줄 문장(2026-12-13)
import { describe, expect, it } from "vitest";
import { APPLIES_MEANING, USE_CONDITIONS, USE_DEPENDENT_LAWS, USE_DEPENDENT_RULES, appliesTexts, conditionOfLaw, usageQuestion } from "./applicability";
import { LAW_WATCH } from "./law-watch";
import { judgeDesignationChange } from "./reg-status";

describe("용도에 따라 문장", () => {
  it("용도에 따라인 법률·고시마다 하나씩 있고, 다른 이름은 없다", () => {
    expect(Object.keys(USE_CONDITIONS).sort()).toEqual([...USE_DEPENDENT_LAWS, ...USE_DEPENDENT_RULES].sort());
  });

  it("감시 목록에서 용도에 따라인 것(시행령·시행규칙 포함)은 모두 문장을 찾는다", () => {
    const use = LAW_WATCH.filter((w) => w.applies === "용도에 따라");
    expect(use.length).toBeGreaterThan(12);
    for (const w of use) expect(conditionOfLaw(w.name)?.when, w.name).toBeTruthy();
  });

  it("시행령·시행규칙, 과거 이력, 세관장확인 항목 이름도 그 법률의 문장", () => {
    const when = "의약품·의약외품이나 그 원료로 쓸 때";
    for (const n of ["약사법", "약사법 시행령", "약사법 시행규칙", "[과거 이력] 약사법 > 수입요건"]) expect(conditionOfLaw(n)?.when).toBe(when);
    expect(conditionOfLaw("약사법")?.more).toBe("대한민국약전에 실린 물품도 의약품에 들어갑니다.");
  });

  it("정하지 않은 법령은 문장이 없다(전략물자수출입고시는 배지만)", () => {
    for (const n of ["전략물자수출입고시", "화학물질관리법", "constructor", "", null]) expect(conditionOfLaw(n)).toBeNull();
  });

  it("물류정책기본법 안내는 차량의 최대 적재량 기준", () => {
    const notes = LAW_WATCH.filter((w) => w.name.startsWith("물류정책기본법")).map((w) => w.appliesNote?.text);
    for (const t of [...notes, usageQuestion("물류정책기본법", "요소")]) {
      expect(t).toMatch(/최대 적재량이 위험물 1만L.{1,3}유해화학물질 5톤 이상인 차량/);
      expect(t).not.toContain("일정량");
    }
  });
});

describe("상세 적용 여부 칸의 글", () => {
  it("문장이 있으면 문장만, (i)는 없다", () => {
    expect(appliesTexts("용도에 따라", "식품첨가물의 기준 및 규격")).toEqual({ value: "식품첨가물로 쓸 때", tip: null });
  });

  it("칸에는 문장 한 줄만. 덧붙임과 따로 붙은 설명은 (i)에", () => {
    expect(appliesTexts("용도에 따라", "약사법 시행령")).toEqual({ value: "의약품·의약외품이나 그 원료로 쓸 때", tip: "대한민국약전에 실린 물품도 의약품에 들어갑니다." });
    expect(appliesTexts("용도에 따라", "약사법", "설명").tip).toBe("대한민국약전에 실린 물품도 의약품에 들어갑니다.\n\n설명");
    expect(appliesTexts("용도에 따라", "물류정책기본법", "설명")).toMatchObject({ tip: "설명" });
  });

  it("문장이 없으면 배지 뜻을 짧게, 줄인 뜻은 (i)에. 같으면 (i) 없음", () => {
    expect(appliesTexts("항상", "화학물질관리법")).toEqual({ value: "용도와 상관없이 이 물질에 해당", tip: APPLIES_MEANING["항상"] });
    expect(appliesTexts("용도에 따라", "전략물자수출입고시")).toEqual({ value: "쓰는 용도에 따라 필요", tip: APPLIES_MEANING["용도에 따라"] });
    for (const a of ["확인 필요", "공통 적용", "해당 없음(다른 물질)"] as const) expect(appliesTexts(a, "x")).toEqual({ value: APPLIES_MEANING[a], tip: null });
    expect(appliesTexts("확인 필요", "x", "설명").tip).toBe("설명");
  });

  it("용도에 따라가 아니면 법령 문장을 쓰지 않는다", () => {
    expect(appliesTexts("해당 없음(다른 물질)", "약사법").value).toBe(APPLIES_MEANING["해당 없음(다른 물질)"]);
  });
});

describe("지정 고시 '우리 제품 적용' 칸", () => {
  it("짧은 한 줄과 온전한 설명(조건 있음·없음·해제)", () => {
    const of = (basis: string, kind: "지정" | "해제") => judgeDesignationChange(basis, "2026-12-19", "2026-12-13", kind).product;
    expect(of("이를 25% 이상 함유한 혼합물", "지정")).toMatchObject({ status: "확인 필요", short: "제품 함량을 기준과 비교" });
    expect(of("", "지정")).toMatchObject({ status: "확인 필요", short: "고시 원문의 조건 확인" });
    expect(of("", "해제").short).toBe("다른 규제가 남았는지 확인");
    for (const p of [of("이를 25% 이상 함유한 혼합물", "지정"), of("", "지정"), of("", "해제")]) expect(p.text.length).toBeGreaterThan(p.short.length);
  });
});
