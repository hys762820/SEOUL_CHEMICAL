// 점심이 휴식 범위 밖으로 밀렸을 때 한 줄 안내. 범위 안에서 쉬면 null (적지 않음)
// 예: "점심 14:20 (B아파트 12:30 약속 먼저)" / "점심 14:20 (11~14시 계속 운전 중)"

import { fromMinutes, type Rest, type RestIssue } from "./dispatch";
import type { TimeWindow } from "./time-window";

const hour = (m: number) => (m % 60 ? fromMinutes(m) : `${m / 60}`);

export function restNote(
  restFrom: number | null | undefined,
  issue: RestIssue | null | undefined,
  rule: Rest | null,
  stopOf: (trip: number, stop: number) => { apt: string; window?: TimeWindow | null } | undefined,
): string | null {
  if (restFrom == null || !issue || !rule) return null;
  const why =
    issue.kind === "promise"
      ? (() => {
          const s = stopOf(issue.trip, issue.stop);
          const w = s?.window;
          const at = w?.to != null ? ` ${fromMinutes(w.to)}` : w?.from != null ? ` ${fromMinutes(w.from)}` : "";
          return `${s?.apt ?? "다른 곳"}${at} 약속 먼저`;
        })()
      : `${hour(rule.from)}~${hour(rule.to)}시 계속 운전 중`;
  return `점심 ${fromMinutes(restFrom)} (${why})`;
}
