import { describe, expect, it } from "vitest";
import { checkRunNote, loadToldFailures, mailedUpToOf } from "./check-run-record";
import { failureId, failuresToTell, toldIdsOf, toldMark } from "./failure-mail";
import { alertingStreaks, type RunRecord } from "./failure-streak";

const DAY = (d: number) => new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10);
const run = (d: number, error: string | null): RunRecord => ({ source: "regulation-gazette", startedAt: `${DAY(d)}T00:00:00Z`, success: error == null, error });
const TIMEOUT = "시간 초과";
const AUTH = "HTTP 401";

/** 하루씩 돌려 본다: errors[i] = i+1일의 결과(null = 성공). 메일이 나간 날과 그날 알린 원인을 돌려준다 */
function simulate(errors: (string | null)[], mailOn: (d: number) => boolean = () => true) {
  const told: { id: string; day: string }[] = [];
  const out: string[] = [];
  errors.forEach((_, i) => {
    const d = i + 1;
    const picked = failuresToTell(alertingStreaks(errors.slice(0, d).map((e, k) => run(k + 1, e))), told, DAY(d), DAY(1));
    if (!picked.length || !mailOn(d)) return;
    told.push(...picked.map((s) => ({ id: failureId(s), day: DAY(d) })));
    out.push(`${d}일 ${picked.map((s) => s.cause).join()}`);
  });
  return out;
}

describe("메일에 넣을 장애", () => {
  it("3일째에 한 번 알리고, 같은 이유로 이어지면 7일마다 한 번만 다시 넣는다", () => {
    expect(simulate(Array(18).fill(TIMEOUT))).toEqual(["3일 timeout", "10일 timeout", "17일 timeout"]);
  });
  it("이유가 바뀌면 바로 알리고, 7일 안에 알린 이유로 되돌아오면 다시 넣지 않는다", () => {
    expect(simulate([TIMEOUT, TIMEOUT, TIMEOUT, AUTH, TIMEOUT, TIMEOUT])).toEqual(["3일 timeout", "4일 auth"]);
  });
  it("회복했다가 다시 3일 실패하면 7일 안이어도 알린다", () => {
    expect(simulate([TIMEOUT, TIMEOUT, TIMEOUT, null, TIMEOUT, TIMEOUT, TIMEOUT])).toEqual(["3일 timeout", "7일 timeout"]);
  });
  it("메일이 나가지 않은 날은 알린 것으로 치지 않는다", () => {
    expect(simulate(Array(6).fill(TIMEOUT), (d) => d >= 5)).toEqual(["5일 timeout"]);
  });
  it("알린 날까지 기록을 거슬러 읽지 못했으면 회복한 것으로 보지 않는다", () => {
    const s = alertingStreaks([7, 8, 9].map((d) => run(d, TIMEOUT)));
    const told = [{ id: failureId(s[0]), day: DAY(5) }];
    expect(failuresToTell(s, told, DAY(9), DAY(7))).toEqual([]);
    expect(failuresToTell(s, told, DAY(9), null)).toEqual([]);
    expect(failuresToTell(s, told, DAY(9), DAY(1))).toHaveLength(1);
  });
  it("같은 출처·이유라도 품목이 다르면 따로 본다", () => {
    const base = { label: "출처", cause: "timeout" as const, firstDay: DAY(1) };
    const told = [{ id: failureId({ ...base, key: "A" }), day: DAY(3) }];
    expect(failuresToTell([{ ...base, key: "A" }, { ...base, key: "B" }], told, DAY(4), DAY(1)).map((s) => s.key)).toEqual(["B"]);
  });
});

describe("알린 장애 기록", () => {
  const ids = Array.from({ length: 140 }, (_, i) => failureId({ label: "출처", key: String(i), cause: "timeout" }));
  const note = (toldFailures: string[]) =>
    checkRunNote({ steps: [], totalSeconds: 90, mailNote: "알림 모의 발송 3건(받는 사람 2명)", mailedUpTo: 120, toldFailures, extra: "가".repeat(3000) });

  it("많아도 4000자 안에서 읽히고, 알린 것이 없으면 적지 않는다", () => {
    expect(toldIdsOf(note(ids).slice(0, 4000))).toEqual(ids);
    expect(toldMark([])).toBe("");
    expect(toldIdsOf(note([]))).toEqual([]);
    expect(toldIdsOf(null)).toEqual([]);
  });
  it("메일 줄 번호도 그대로 읽힌다", () => {
    expect(mailedUpToOf(note(ids.slice(0, 2)))).toBe(120);
  });
  it("묶음 기록에서 알린 장애와 서울 날짜를 읽는다", async () => {
    const data = [{ started_at: "2026-12-12T22:38:00Z", note: note(ids.slice(0, 2)) }, { started_at: "2026-12-11T22:38:00Z", note: "알림 없음" }];
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok) };
    for (const m of ["select", "eq", "gte", "lt", "like", "order", "limit"]) q[m] = () => q;
    expect(await loadToldFailures({ from: () => q } as never, new Date("2026-12-14T00:00:00Z"))).toEqual(ids.slice(0, 2).map((id) => ({ id, day: "2026-12-13" })));
  });
});
