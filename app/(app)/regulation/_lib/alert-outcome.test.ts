// 111단계: 알림 메일 보낼지·note(받는 사람 0명, 실패, 성공)와 여러 품목 줄 거르기. 메일·DB 를 쓰지 않는다.
import { describe, expect, it } from "vitest";
import { MAIL_RUN_NOTE_WORDS, NO_RECIPIENT_NOTE, isMailRunNote, planNotify, sentOutcome } from "./alert-outcome";
import { changeAlertsOff } from "./alert-scope";
import { changeItemNos, withChangeItems } from "./change-items";

describe("받는 사람 0명", () => {
  it("메일 내용이 있어도 보내지 않는다(모의·실제 같은 규칙)", () => {
    expect(planNotify(true, 0)).toBe("no-recipients");
    expect(planNotify(true, 2)).toBe("send");
    expect(planNotify(false, 2)).toBe("no-changes");
    expect(planNotify(false, 0)).toBe("no-changes");
  });
  it("'보내지 않음' note 는 지난 메일 실행이 아니다 → 다음 메일이 그 기간의 새 해외 문서를 다시 넣는다", () => {
    expect(NO_RECIPIENT_NOTE).toBe("알림 보내지 않음(받는 사람 없음)");
    expect(isMailRunNote(NO_RECIPIENT_NOTE)).toBe(false);
    expect(isMailRunNote("국내 확인 / 알림 없음(변경 내역 없음)")).toBe(true);
  });
});

describe("보낸 뒤", () => {
  it("모의 발송 성공: 보낸 것으로 치고 '알림 모의 발송'", () => {
    const r = sentOutcome({ mode: "mock" }, 3, 2);
    expect(r).toEqual({ sent: true, note: "알림 모의 발송 3건(받는 사람 2명)" });
    expect(isMailRunNote(r.note)).toBe(true);
  });
  it("실제 발송 성공(일부 실패 포함): 보낸 것으로 치고 '알림 실제 발송'(예전 글자 그대로)", () => {
    expect(sentOutcome({ mode: "real", sent: 2, failed: 0 }, 1, 2)).toEqual({ sent: true, note: "알림 실제 발송 1건(받는 사람 2명)" });
    const part = sentOutcome({ mode: "real", sent: 1, failed: 1 }, 1, 2);
    expect(part).toEqual({ sent: true, note: "알림 실제 발송 1건(받는 사람 2명, 실패 1통)" });
    expect(isMailRunNote(part.note)).toBe(true);
  });
  it("실제 발송 전부 실패: 보낸 것으로 치지 않고, 지난 메일 실행도 아님", () => {
    const r = sentOutcome({ mode: "real", sent: 0, failed: 2 }, 4, 2);
    expect(r).toEqual({ sent: false, note: "알림 발송 실패(4건, 받는 사람 2명, 실패 2통)" });
    expect(isMailRunNote(r.note)).toBe(false);
  });
  it("지난 메일 실행 낱말은 세 개 그대로(overseasMailSince 가 같은 목록을 씀)", () => {
    expect([...MAIL_RUN_NOTE_WORDS]).toEqual(["알림 없음", "알림 모의 발송", "알림 실제 발송"]);
  });
});

describe("여러 품목 줄(반덤핑·관보 반덤핑·매점매석)", () => {
  const off = new Set([5, 7]);
  const line = (item_no: number | null) => ({ source: "law", field: "덤핑방지관세 부과", name_ko: "예시 규칙", item_no });
  it("품목 하나라도 알림이 켜져 있으면 넣는다(첫 품목이 꺼져 있어도)", () => {
    const c = withChangeItems(line(5), [5, 9]);
    expect(changeItemNos(c)).toEqual([5, 9]);
    expect(changeAlertsOff(c, off, undefined)).toBe(false);
  });
  it("걸린 품목이 모두 꺼졌을 때만 뺀다", () => {
    expect(changeAlertsOff(withChangeItems(line(5), [5, 7]), off, undefined)).toBe(true);
  });
  it("품목 하나 줄·관련 품목 없는 줄은 예전과 같다", () => {
    expect(changeAlertsOff(line(5), off, undefined)).toBe(true);
    expect(changeAlertsOff(line(9), off, undefined)).toBe(false);
    expect(changeAlertsOff(line(null), off, undefined)).toBe(false);
    // 하나만 적으면 따로 두지 않는다(item_no 로 충분), 겹침·잘못된 번호는 버린다
    const one = withChangeItems({ item_no: 9 as number | null }, [9, 9, 0]);
    expect(changeItemNos(one)).toEqual([9]);
  });
  it("저장할 때 펼쳐도 칸이 늘지 않는다(표에 없는 칸으로 저장이 깨지지 않게)", () => {
    const c = withChangeItems({ item_no: 5 as number | null, name_ko: "덤핑방지관세" }, [5, 9]);
    expect(Object.keys({ ...c })).toEqual(["item_no", "name_ko"]);
  });
});
