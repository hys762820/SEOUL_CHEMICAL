// 국내 법령 판 줄 화면 글자 시험(107단계). 약사법 2026 개정 이력 모양(공개 법령 정보)으로.
import { describe, expect, it } from "vitest";
import { groupLaws } from "./law-groups";
import { inForceLinkLabel, inForceText, inForceVersion, versionLines, versionPairLabels, versionsOfLaw } from "./law-in-force";
import { LAW_WATCH } from "./law-watch";
import type { LawRowView } from "./screen-data";

const TODAY = "2026-12-11";
const CHAIN = [
  "공포 2025-11-11 제21109호 (일부개정) / 시행 2026-11-12",
  "공포 2026-03-10 제21423호 (타법개정) / 시행 2026-09-11",
  "공포 2026-04-07 제21525호 (타법개정) / 시행 2026-10-08",
  "공포 2026-05-26 제21692호 (일부개정) / 시행 2026-11-27",
  "공포 2026-09-15 제21937호 (일부개정) / 시행 2027-09-16 (시행 예정)",
  "공포 2026-09-22 제21963호 (일부개정) / 시행 2026-12-23 (시행 예정)",
  "공포 2026-10-20 제22102호 (일부개정) / 시행 2027-04-21 (시행 예정)",
  "공포 2026-10-20 제22103호 (타법개정) / 시행 2027-10-21 (시행 예정)",
];

describe("지금 시행 중인 판", () => {
  it("시행일이 오늘 이전인 판 중 가장 늦게 공포된 판(약사법 → 제21692호)", () => {
    const v = inForceVersion(CHAIN, TODAY)!;
    expect([v.promulgatedOn, v.no, v.effectiveOn]).toEqual(["2026-05-26", "21692", "2026-11-27"]);
    expect(inForceText(v)).toBe("지금 시행 중: 공포 2026-05-26 제21692호 / 시행 2026-11-27");
  });
  it("같은 날 공포된 판은 번호가 큰 쪽, 행정규칙은 '발령'", () => {
    const v = inForceVersion(["발령 2026-01-02 제2026-1호 (일부개정) / 시행 2026-01-02", "발령 2026-01-02 제2026-2호 (일부개정) / 시행 2026-01-05"], TODAY)!;
    expect(inForceText(v)).toBe("지금 시행 중: 발령 2026-01-02 제2026-2호 / 시행 2026-01-05");
  });
  it("시행 중인 판을 못 고르면 null(숨김)", () => {
    expect(inForceVersion(["공포 2026-10-20 제22102호 (일부개정) / 시행 2027-04-21 (시행 예정)", "없음 (제정)", null], TODAY)).toBeNull();
  });
});

describe("변경 전·후 칸 이름", () => {
  it("법령 판 줄: '바로 앞 공포 판 / 이번 공포 판', 같은 날 공포면 '같은 날 함께 공포(시행일 다름)'", () => {
    expect(versionPairLabels(CHAIN[6], CHAIN[7])).toEqual({ before: "바로 앞 공포 판", after: "이번 공포 판", note: "같은 날 함께 공포(시행일 다름)" });
    expect(versionPairLabels(CHAIN[3], CHAIN[4])).toEqual({ before: "바로 앞 공포 판", after: "이번 공포 판", note: null });
    expect(versionPairLabels("발령 2026-01-02 제1호 / 시행 2026-01-02", "발령 2026-01-02 제2호 / 시행 2026-01-02")?.note).toBe("같은 날 함께 발령");
  });
  it("판 글자가 아닌 줄은 null(그대로 '변경 전 / 변경 후')", () => {
    expect(versionPairLabels("수입 요건 있음", "수입 요건 없음")).toBeNull();
  });
});

describe("감시 중인 법령 묶음", () => {
  const w = LAW_WATCH.find((x) => x.kind === "law")!;
  const row = (effectiveOn: string): LawRowView => ({
    watch: w,
    appliesNote: null,
    related: null,
    pastHistory: CHAIN.map((text, i) => ({ detectedAt: `2026-0${(i % 9) + 1}-01`, text })),
    version: { lawKey: "x", lawType: "법률", promulgatedOn: "2026-10-20", promulgationNo: "22103", revisionType: "타법개정", effectiveOn, effectiveDates: [effectiveOn], ministry: "", lastSeenAt: "" },
    url: "https://example.invalid",
  });
  it("최근 공포 판이 시행 전이면 멤버에 '지금 시행 중' 한 줄, 시행 중이면 없음", () => {
    expect(groupLaws([row("2027-10-21")], TODAY)[0].members[0].inForce).toBe("지금 시행 중: 공포 2026-05-26 제21692호 / 시행 2026-11-27");
    expect(groupLaws([row("2026-12-01")], TODAY)[0].members[0].inForce).toBeNull();
  });
});

describe("상세 판 비교에 보일 판", () => {
  const row = (id: number, revisedOn: string, no: number, over = {}) => ({ id, source: "law", field: "개정", key: "L1", revisedOn, afterValue: `공포 ${revisedOn} 제${no}호 (일부개정)`, ...over });

  it("법령 번호가 같은 판만, 최근 공포 판 먼저(같은 날이면 호수 큰 것 먼저)", () => {
    const sel = row(1, "2026-09-15", 10);
    const rows = [sel, row(2, "2026-10-20", 12, { field: "[과거 이력] 개정" }), row(3, "2026-10-20", 13), row(4, "2026-11-01", 14, { key: "L2" }), row(5, "2026-11-02", 15, { field: "국회 본회의 가결" })];
    expect(versionsOfLaw(sel, rows).map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it("판 줄이 아니면 빈 목록", () => {
    const bill = row(1, "2026-09-15", 10, { field: "국회 본회의 가결" });
    expect(versionsOfLaw(bill, [bill, row(2, "2026-10-20", 12)])).toEqual([]);
  });
});

describe("상세 화면 글자(2026-12-13)", () => {
  it("판 글자의 공포·시행을 두 줄로, 뒤에 붙은 줄과 다른 '/'는 그대로", () => {
    expect(versionLines("공포 2026-09-22 제21963호 (일부개정) / 시행 2026-12-23 (시행 예정)\n품목 직접 관련: 가성소다")).toBe(
      "공포 2026-09-22 제21963호 (일부개정)\n시행 2026-12-23 (시행 예정)\n품목 직접 관련: 가성소다",
    );
    expect(versionLines("지금 시행 중: 발령 2026-01-02 제2026-2호 / 시행 2026-01-05")).toBe("지금 시행 중: 발령 2026-01-02 제2026-2호\n시행 2026-01-05");
    expect(versionLines("수입 / 시행 기관 확인")).toBe("수입 / 시행 기관 확인");
  });

  it("'지금 시행 중인 …' 이름: 법률은 법, 나머지는 종류 이름", () => {
    expect(inForceLinkLabel("법률", "일부개정", "2026-12-23", TODAY)).toBe("지금 시행 중인 법");
    expect(inForceLinkLabel("시행령", "일부개정", "2026-10-01", TODAY)).toBe("지금 시행 중인 시행령");
    expect(inForceLinkLabel("고시", null, null, TODAY)).toBe("지금 시행 중인 고시");
  });

  it("시행 중인 판이 없을 줄은 null(원래 이름을 쓴다)", () => {
    expect(inForceLinkLabel("법률", "제정", "2027-01-01", TODAY)).toBeNull();
    expect(inForceLinkLabel("법률", "제정", "2026-10-01", TODAY)).toBe("지금 시행 중인 법");
    expect(inForceLinkLabel("고시", "폐지", "2026-10-01", TODAY)).toBeNull();
    expect(inForceLinkLabel("고시", "폐지", "2027-01-01", TODAY)).toBe("지금 시행 중인 고시");
    expect(inForceLinkLabel("법률", "일부개정", "2026-10-01", TODAY, true)).toBeNull();
  });
});
