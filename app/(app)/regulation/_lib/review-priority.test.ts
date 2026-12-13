import { describe, expect, it } from "vitest";
import { buildRegulationAlert, type AlertLawNotice } from "./alert";
import { priority } from "./review-priority";
import { DESIGNATION_FIELD } from "./designation-view";

const date = "2026-12-13";
const base = { date, changes: [], failures: [], to: ["test@example.invalid"] };
const notice = (title: string, endsOn: string | null): AlertLawNotice =>
  ({ kind: "행정", title, endsOn, url: "https://example.invalid" });

describe("검토 우선순위", () => {
  it.each([
    ["2026-12-12", "일반"], [date, "긴급"], ["2026-12-20", "긴급"], ["2026-12-21", "중요"],
    ["2027-01-12", "중요"], ["2027-01-13", "일반"], ["2026-02-30", "중요"], [null, "중요"],
  ])("의견 마감 %s → %s", (due, level) => {
    expect(priority({ target: "notice", due }, date).level).toBe(level);
  });
  it("비해당·취소·지정 기준 변경을 구별한다", () => {
    expect(priority({ target: "overseas", due: date, excluded: true }, date).level).toBe("참고");
    expect(priority({ target: "notice", due: date, canceled: true }, date).level).toBe("중요");
    expect(priority({ target: "change", field: DESIGNATION_FIELD.basis }, date).level).toBe("중요");
  });
  it("10건 이후 임박 예고도 빠뜨리지 않고 기한순으로 표시한다", () => {
    const lawNotices = [notice("나중", "2027-03-01"), ...Array.from({ length: 11 }, (_, i) =>
      notice("내일-" + i, "2026-12-14")), notice("당일", date)];
    const mail = buildRegulationAlert({ ...base, lawNotices })!;
    expect(mail.subject).toContain("[긴급]");
    expect(mail.text.indexOf("당일")).toBeLessThan(mail.text.indexOf("내일-0"));
    expect(mail.text).toContain("내일-10");
    expect(mail.text).not.toContain("나중");
    expect(mail.html).toContain("내일-10");
    expect(mail.text).toContain("외 1건");
  });
  it("철회 문서에 의견 마감 독촉을 붙이지 않는다", () => {
    const mail = buildRegulationAlert({ ...base, lawNotices: [{ ...notice("예시", date), note: "취소됨" }] })!;
    expect(mail.text).toContain("취소·철회 확인");
    expect(mail.text).not.toContain("의견 마감");
  });
  it("해외 문서 제목을 안전하게 표시하고 변경이 없으면 메일을 만들지 않는다", () => {
    expect(buildRegulationAlert(base)).toBeNull();
    const mail = buildRegulationAlert({ ...base, overseasDocs: [{ country: "예시", items: [], title: "<문서>",
      kind: "초안", url: "", due: date, comment: true }] })!;
    expect(mail.html).toContain("&lt;문서&gt;");
    expect(mail.text).toContain("의견 마감 오늘");
  });
  it("상세 링크가 제목과 화살표를 포함하고 번호가 없으면 목록임을 알린다", () => {
    const mail = buildRegulationAlert({ ...base, lawNotices: [
      { ...notice("상세 예고", date), id: 57, day: date }, notice("목록 예고", null),
    ] })!;
    const rows = mail.html.split("</a>");
    expect(rows[0]).toContain("&amp;sel=57");
    expect(rows[0]).toContain("상세 예고");
    expect(rows[0]).toContain("›");
    expect(rows[0]).not.toContain("목록 보기");
    expect(rows[1]).toContain("목록 보기");
    expect(mail.html).not.toContain("새 해외 규제 문서");
  });
});
