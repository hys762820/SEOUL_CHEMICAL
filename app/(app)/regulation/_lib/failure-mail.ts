// 알림 메일의 수집 장애 반복 막기(2026-12-13). 화면 알림 창의 [닫기](failure-dismiss.ts)와 같은 생각이고, 여기서는 보낸 메일을 기준으로 본다.
// - 장애 하나 = 출처 이름 + 품목 열쇠 + 원인. 한 번 메일로 알렸으면 TELL_AGAIN_DAYS(7)일 동안 다시 넣지 않는다.
// - 원인이 바뀌면 다른 장애라 넣는다. 알린 날보다 뒤에 시작한 실패(회복 뒤 다시 3일)는 7일 안이어도 넣는다.
// - 알린 장애는 국내 확인 묶음 기록(collection_runs, source regulation-check)의 note 에 "알린 장애 1a2b3c4d,…"로 남긴다(표를 새로 만들지 않음).
//   품목별 실패가 100건을 넘을 수 있어 8자리로 줄인다. 실제로 보낸 메일(모의 발송 포함)만 남긴다.
// 3일 이상 이어진 실패만 고르는 것과 날 수 세기는 failure-streak.ts 그대로다.

import { createHash } from "node:crypto";
import type { FailureStreak } from "./failure-streak";

export const TELL_AGAIN_DAYS = 7;

/** 메일로 알린 장애 하나와 알린 날(서울 YYYY-MM-DD) */
export type ToldFailure = { id: string; day: string };

const MARK = /알린 장애 ([0-9a-f]{8}(?:,[0-9a-f]{8})*)/;

export const failureId = (f: Pick<FailureStreak, "label" | "key" | "cause">): string =>
  createHash("sha256").update([f.label, f.key, f.cause].join("|")).digest("hex").slice(0, 8);

/** note 에 남길 글자. 알린 것이 없으면 "" */
export const toldMark = (ids: readonly string[]): string => (ids.length ? `알린 장애 ${[...new Set(ids)].join(",")}` : "");

export const toldIdsOf = (note: string | null | undefined): string[] => MARK.exec(note ?? "")?.[1].split(",") ?? [];

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * 이번 메일에 넣을 장애만 고른다.
 * oldestDay = 실패를 세려고 읽은 실행 기록 중 가장 오래된 날. 알린 날까지 거슬러 읽지 못했으면 처음 실패한 날이 실제보다 늦게 보일 수 있어,
 * 회복한 것으로 보지 않는다(이어지는 실패로 본다).
 */
export function failuresToTell<T extends Pick<FailureStreak, "label" | "key" | "cause" | "firstDay">>(
  streaks: readonly T[],
  told: readonly ToldFailure[],
  today: string,
  oldestDay: string | null,
): T[] {
  const lastTold = new Map<string, string>();
  for (const t of told) if (t.day > (lastTold.get(t.id) ?? "")) lastTold.set(t.id, t.day);
  return streaks.filter((s) => {
    const day = lastTold.get(failureId(s));
    if (!day || daysBetween(day, today) >= TELL_AGAIN_DAYS) return true;
    return s.firstDay > day && oldestDay != null && oldestDay <= day;
  });
}
