import { beforeEach, expect, it, vi } from "vitest";
import { recordReview, reviewHistory } from "./review-actions";

const { from, auth } = vi.hoisted(() => ({ from: vi.fn(), auth: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAllowedUser: auth }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ from }) }));

beforeEach(() => {
  from.mockReset();
  auth.mockReset().mockResolvedValue({ email: "reviewer@example.invalid" });
});

it("인증 실패 시 이력 조회·저장을 하지 않는다", async () => {
  auth.mockRejectedValue(new Error("인증 필요"));
  await expect(reviewHistory("change", 1)).rejects.toThrow("인증 필요");
  await expect(recordReview("change", 1, "검토 중", "확인")).rejects.toThrow("인증 필요");
  expect(from).not.toHaveBeenCalled();
});

it("잘못된 대상, 상태, 빈 메모와 글자 수 초과를 거부한다", async () => {
  expect((await reviewHistory("unknown" as never, 1)).error).toBeTruthy();
  expect((await recordReview("notice", 0, "조치 필요", "예시")).error).toBeTruthy();
  expect((await recordReview("notice", 2, "없는 상태", "예시")).error).toBeTruthy();
  for (const note of ["  ", "가".repeat(501)]) expect((await recordReview("change", 3, "조치 필요", note)).error).toBeTruthy();
  expect(from).not.toHaveBeenCalled();
});

it("없는 문서는 저장하지 않고 검토자는 로그인 정보에서 가져온다", async () => {
  const insert = vi.fn().mockReturnValue({ select: () => ({ single: () => ({ data: { id: 9 } }) }) });
  const source = (data: unknown) => ({ select: () => ({ eq: () => ({ maybeSingle: () => ({ data }) }) }) });
  from.mockReturnValueOnce(source(null)).mockReturnValueOnce(source({ id: 1 })).mockReturnValueOnce({ insert });
  expect((await recordReview("notice", 2, "조치 완료", "예시")).error).toBeTruthy();
  expect((await recordReview("overseas", 1, "검토 중", " 예시 ")).rows).toEqual([{ id: 9 }]);
  expect(from.mock.calls.map(c => c[0])).toEqual(["regulation_law_notices", "regulation_overseas_docs", "regulation_review_events"]);
  expect(insert).toHaveBeenCalledWith({ target: "overseas", target_id: 1, reviewer: "reviewer@example.invalid", status: "검토 중", note: "예시" });
});

it("미설치된 저장소를 빈 이력으로 표시하지 않는다", async () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => ({ error: { code: "42P01" } }) };
  from.mockReturnValue(q);
  expect((await reviewHistory("notice", 1)).error).toContain("준비되지");
});
