import { describe, expect, it } from "vitest";
import { matchNoticeLaw, noticeCorrection, planNotices } from "./law-notices";
import { noticeEvent, noticeState, trackedStatus, type NoticeView } from "./notice-view";
import { nextPublication } from "./notice-screen";
import { planAgencyNotices } from "./agency-notices";
import { planGazetteNotices, gazetteNoticeAlerts } from "./gazette-notices";
import type { LawNotice } from "../_adapters/lawmaking";

const title = "공급망 안정화 업무 위탁기관 지정고시 제정안 행정예고";
const row = { kind: "행정", title, seq: "1", open: true, status: "", endsOn: "2026-12-14" } as LawNotice;
const db = (data: unknown[]) => {
  const query = { select: () => query, eq: () => query, like: () => query, in: () => ({ data }), data };
  return { from: () => query } as never;
};

describe("예고 추적", () => {
  it("같은 제목이라도 공고번호와 부처가 일치하는 관보에만 기한을 붙인다", async () => {
    const old = { id: 7, notice_seq: "관보:a", kind: "행정", notice_no: "2026-712",
      ministry: "기관 A", law_name: "공급망 안정화 업무 위탁기관 지정고시", title, ends_on: null };
    const input = { ...row, noticeNo: "제2026-712호", ministry: "기관A" };
    const plan = await planNotices(db([{ ...old, id: 3, notice_no: "2026-422" }, old]), [input]);
    expect(plan.lines[0]).toMatchObject({ id: 7, fillGazette: true, notice: { endsOn: row.endsOn } });
    const ambiguous = await planNotices(db([old, { ...old, id: 4, ministry: "기관B" }]), [{ ...input, ministry: "" }]);
    expect(ambiguous.lines[0].id).toBeNull();
  });
  it("위탁기관 지정고시와 재입법예고를 찾는다", () => {
    expect(matchNoticeLaw(row)?.name).toBe("공급망 안정화 업무 위탁기관 지정고시");
    expect(matchNoticeLaw({ kind: "입법", title: "재입법예고 「대외무역법 시행령」 일부개정령안" })?.name).toBe("대외무역법 시행령");
  });
  it.each(["지정 취소에 관한 행정예고", "철회 절차 폐지안 입법예고", "행정예고 취소 절차"])("%s 자체는 취소가 아니다", (t) => {
    expect(trackedStatus(t, "")).toBe("");
  });
  it("제목 표지와 재예고를 구별한다", () => {
    expect(noticeEvent("［철회］" + title)).toBe("취소");
    expect(noticeEvent(title + " 기간 연장")).toBe("기간 연장");
    expect(noticeEvent("재행정예고")).toBe("재예고");
    expect(noticeEvent("(정정)" + title)).toBe("정정");
    expect(trackedStatus(title, "", "취소")).toBe("취소");
  });
  it("목록 순서와 무관하게 철회를 한 번만 반영하고 기존 기한을 보존한다", async () => {
    const old = { kind: row.kind, notice_seq: row.seq, status: "", title, ends_on: row.endsOn };
    const closed = { ...row, title: title + " 철회", open: false, endsOn: null };
    for (const input of [[row, closed], [closed, row]]) {
      const plan = await planNotices(db([old]), input);
      expect(plan.lines).toHaveLength(1);
      expect(plan.lines[0]).toMatchObject({ correction: "취소됨", notice: { status: "취소", endsOn: row.endsOn } });
    }
    expect(noticeCorrection({ ...old, status: "취소" }, { ...old, status: "취소" })).toBeUndefined();
  });
  it("기관 예고 정정 때 게시일·부서·기한을 잃지 않는다", async () => {
    const old = { notice_seq: "a", id: 1, title, status: "", noticed_on: "2026-12-01", ends_on: row.endsOn, department: "예시" };
    const notice = { agency: "식약처" as const, title: "(정정)" + title, seq: "1", postedOn: null, endsOn: null, department: null, url: "" };
    const result = await planAgencyNotices(db([old]), { mfdsDetail: async () => notice } as never, [{ key: "a", notice, law: matchNoticeLaw(row)! }]);
    expect(result.lines[0]).toMatchObject({ correction: "정정", notice: { postedOn: old.noticed_on, endsOn: row.endsOn, department: "예시" } });
    expect(notice.endsOn).toBeNull();
  });
  it("다른 번호의 관보 정정은 사라지지 않고 재수집 때 중복되지 않는다", async () => {
    const item = { title: "예시부공고 제2026-2호(" + title + " 정정)", seqNo: "2", publishedOn: "2026-12-02", isCorrection: true };
    const old = { id: 1, law_name: matchNoticeLaw(row)!.name, noticed_on: "2026-12-01", notice_no: "2026-1", ministry: "예시부", kind: "행정" };
    const plan = await planGazetteNotices(db([old]), [item] as never);
    expect(gazetteNoticeAlerts(plan)[0]?.note).toBe("정정");
    expect(gazetteNoticeAlerts(await planGazetteNotices(db([{ ...old, notice_seq: "관보:2" }]), [item] as never))).toHaveLength(0);
  });
  it("당일은 D-0, 기한 누락은 확인 대상이다", () => {
    expect(noticeState(row, row.endsOn!)).toEqual({ kind: "open", dDay: 0 });
    expect(noticeState({ ...row, endsOn: null }, row.endsOn!).kind).toBe("check");
  });
  it("동일 명칭·종류, 마감 이후, 오늘 이내의 첫 공포만 연결한다", () => {
    const n = { ...row, lawName: "예시", noticedOn: "2026-12-01" } as unknown as NoticeView;
    const v = { name: n.lawName, kind: "admrul", promulgated_on: "2026-12-16", promulgation_no: "1", effective_on: null };
    const vs = [{ ...v, promulgated_on: "2026-12-17" }, { ...v, promulgated_on: row.endsOn! }, v];
    expect(nextPublication(n, vs, "2026-12-20")?.date).toBe(v.promulgated_on);
    expect(nextPublication(n, vs, "2026-12-15")).toBeUndefined();
    for (const other of [{ status: "취소" as const }, { lawName: "다름" }, { kind: "입법" as const }, { endsOn: null }]) {
      expect(nextPublication({ ...n, ...other }, vs, "2026-12-20")).toBeUndefined();
    }
  });
});
