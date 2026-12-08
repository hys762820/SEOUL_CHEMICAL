// 상황판 한 줄 (관리자 모드): 배송지 칩, n/m곳, 추정 위치, 상태.
// 추정 위치는 버튼 기록으로만 정한다. 실제 위치가 아니다.

import { hhmm, isCancelled } from "./driver-core";
import type { OfficeLinkView } from "./driver-view";

/** done 완료, here 도착해 있음, moving 가는 중, left 남음, failed 못 내림, skipped 빠짐(사무실이 뺌) */
export type Dot = "done" | "here" | "moving" | "left" | "failed" | "skipped";
export type BoardStatus = { kind: "ok" | "late" | "fail" | "auto" | "overdue" | "check"; text: string };
export type BoardLine = { dots: { kind: Dot; apt: string }[]; done: number; total: number; where: string; status: BoardStatus };

type LinkLike = Pick<OfficeLinkView, "departedAt" | "plannedStart" | "returnAt" | "allDone" | "stops">;

/** 출발 예정·약속 시각이 이만큼 지나도 기록이 없으면 '확인 필요' (분) */
export const CHECK_MIN = 30;

/**
 * 버튼 기록이 없어 사무실이 확인해야 하는 것 (기사님이 깜빡했을 수도 있어 단정하지 않는다).
 * 출발 예정 + 30분이 지났는데 출발 기록 없음 / 약속 끝 시각이 지났는데 그곳 기록 없음 ([이대로 확정]한 곳은 뺀다)
 */
export function checkNeeded(l: LinkLike, now: number): string | null {
  if (l.allDone) return null;
  if (l.departedAt == null && now > l.plannedStart + CHECK_MIN * 60000) return "출발 기록 없음";
  const miss = l.stops.find((s) => s.status === "pending" && !s.lateOk && s.promiseTo != null && now > s.promiseTo);
  return miss ? `약속 시간 지남 (${miss.apt})` : null;
}

/** 복귀 예정이 이만큼 지나도 안 끝났으면 '시간 지남' (분) */
export const OVERDUE_MIN = 30;

/** 복귀 예정 + 30분이 지났는데 남은 곳이 있다 (기사님이 버튼을 안 눌렀거나 무슨 일이 있음) */
export const isOverdue = (l: Pick<OfficeLinkView, "allDone" | "returnAt">, now: number) => !l.allDone && now > l.returnAt + OVERDUE_MIN * 60000;

/** 이동 중 진행률: (지금 − 앞 곳 출발) / 구간 운전분, 0~95%. 구간 시간이 없으면 null */
export function legPercent(now: number, leftAt: number, driveMin: number): number | null {
  if (!(driveMin > 0)) return null;
  return Math.max(0, Math.min(95, Math.round(((now - leftAt) / (driveMin * 60000)) * 100)));
}

/** 추정 위치 한 줄 */
export function whereText(l: LinkLike, now: number): string {
  if (isOverdue(l, now)) return `복귀 예정 ${hhmm(l.returnAt)} 지남 · ${l.departedAt == null ? "버튼 기록 없음" : "남은 곳 기록 없음"}`;
  // 출발 예정 시각은 가운데 칸에 있으므로 여기서는 복귀 예정만 (같은 값을 두 번 안 보임)
  if (l.departedAt == null) return `창고 대기 · ${hhmm(l.returnAt)} 복귀 예정`;
  if (l.allDone) return now < l.returnAt ? `창고로 복귀 중 · ${hhmm(l.returnAt)} 예정` : "완료";
  const i = l.stops.findIndex((s) => s.current);
  const s = l.stops[i];
  if (!s) return "완료";
  if (s.status === "arrived") return `${s.apt}에 있음 (${hhmm(s.arrivedAt!)} 도착)`;
  const prev = i > 0 ? l.stops[i - 1] : null;
  const leftAt = prev ? (prev.doneAt ?? prev.failedAt ?? l.departedAt) : l.departedAt;
  const pct = legPercent(now, leftAt, s.driveMin);
  return `${prev ? prev.apt : "창고"} → ${s.apt} 이동 중${pct == null ? "" : ` · 약 ${pct}%`}${s.eta != null ? ` · ${hhmm(s.eta)} 예정` : ""}`;
}

/** 상태: 시간 지남 > 늦음 > 못 내림 > 자동 완료 > 정상 */
export function boardStatus(l: LinkLike, now?: number): BoardStatus {
  if (now != null && isOverdue(l, now)) return { kind: "overdue", text: "⚠ 시간 지남" };
  const check = now != null ? checkNeeded(l, now) : null;
  if (check) return { kind: "check", text: `⚠ 확인 필요 · ${check}` };
  const late = l.stops.find((s) => s.lateMin != null);
  if (late) return { kind: "late", text: `⚠ 늦음 ${late.lateMin}분` };
  if (l.stops.some((s) => s.status === "failed" && !isCancelled(s.failReason))) return { kind: "fail", text: "⚠ 못 내림" };
  if (l.stops.some((s) => s.doneAuto)) return { kind: "auto", text: "⚠ 자동 완료" };
  return { kind: "ok", text: "정상" };
}

export function boardLine(l: LinkLike, now: number): BoardLine {
  const started = l.departedAt != null;
  const dots = l.stops.map((s) => ({
    apt: s.apt,
    kind: (s.status === "done"
      ? "done"
      : s.status === "failed"
        ? isCancelled(s.failReason)
          ? "skipped"
          : "failed"
        : s.status === "arrived"
          ? "here"
          : s.current && started
            ? "moving"
            : "left") as Dot,
  }));
  return {
    dots,
    done: l.stops.filter((s) => s.status === "done" || s.status === "failed").length,
    total: l.stops.length,
    where: whereText(l, now),
    status: boardStatus(l, now),
  };
}
