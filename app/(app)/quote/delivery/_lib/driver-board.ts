// 상황판 한 줄 (관리자 모드): 배송지 칩, n/m곳, 추정 위치, 상태.
// 추정 위치는 버튼 기록으로만 정한다. 실제 위치가 아니다.

import { hhmm, isCancelled } from "./driver-core";
import type { OfficeLinkView, OfficeMessage } from "./driver-view";

/** done 완료, here 도착해 있음, moving 가는 중, left 남음, failed 못 내림, skipped 빠짐(사무실이 뺌) */
export type Dot = "done" | "here" | "moving" | "left" | "failed" | "skipped";
export type BoardStatus = { kind: "ok" | "late" | "fail" | "auto" | "overdue" | "check"; text: string };
export type BoardLine = { dots: { kind: Dot; apt: string }[]; done: number; total: number; where: string; status: BoardStatus };

type LinkLike = Pick<OfficeLinkView, "departedAt" | "plannedStart" | "returnAt" | "allDone" | "stops"> & { endAt?: number };

/**
 * 끝나야 할 시각: 다음 운행이 있으면 창고 복귀, 그날 마지막 운행이면 마지막 곳 하차 끝(퇴근, 회사 답 2026-12-09).
 * last 를 모르는 옛 호출은 창고 복귀로 본다
 */
const dueOf = (l: Pick<LinkLike, "returnAt" | "endAt">, last: boolean) => (last && l.endAt != null ? l.endAt : l.returnAt);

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

/** 복귀(마지막 운행이면 퇴근) 예정 + 30분이 지났는데 남은 곳이 있다 (기사님이 버튼을 안 눌렀거나 무슨 일이 있음) */
export const isOverdue = (l: Pick<LinkLike, "allDone" | "returnAt" | "endAt">, now: number, last = false) => !l.allDone && now > dueOf(l, last) + OVERDUE_MIN * 60000;

/**
 * 지금 어디 한 줄 (관리자 모드 기사 머리줄, 출발 · 복귀 시각 옆에 붙는다).
 * 출발 · 복귀 시각은 머리줄에 이미 있으므로 여기서는 안 적는다. 출발 전이면 빈 글자.
 * 진행률(%)은 위치가 아니라 시간 어림이라 헷갈려서 안 보인다 (2026-12-08)
 */
export function whereText(l: LinkLike, now: number, last = false): string {
  if (isOverdue(l, now, last)) return `${last ? "끝" : "복귀"} 예정 ${hhmm(dueOf(l, last))} 지남 · ${l.departedAt == null ? "버튼 기록 없음" : "남은 곳 기록 없음"}`;
  if (l.departedAt == null) return "";
  // 마지막 운행은 창고로 안 돌아오고 퇴근
  if (l.allDone) return !last && now < l.returnAt ? "창고로 돌아가는 중" : "완료";
  const i = l.stops.findIndex((s) => s.current);
  const s = l.stops[i];
  if (!s) return "완료";
  if (s.status === "arrived") return `${s.apt} 하차 중 (${hhmm(s.arrivedAt!)} 도착)`;
  return `${s.apt}${ro(s.apt)} 가는 중${s.eta != null ? ` · ${hhmm(s.eta)} 도착 예정` : ""}`;
}

/** 받침 없거나 ㄹ 받침이면 '로', 아니면 '으로' (한글이 아니면 '로') */
function ro(word: string): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  if (c < 0xac00 || c > 0xd7a3) return "로";
  const jong = (c - 0xac00) % 28;
  return jong === 0 || jong === 8 ? "로" : "으로";
}

/** 상태: 시간 지남 > 늦음 > 못 내림 > 자동 완료 > 정상 */
export function boardStatus(l: LinkLike, now?: number, last = false): BoardStatus {
  if (now != null && isOverdue(l, now, last)) return { kind: "overdue", text: "시간 지남" };
  const check = now != null ? checkNeeded(l, now) : null;
  if (check) return { kind: "check", text: `확인 필요 · ${check}` };
  const late = l.stops.find((s) => s.lateMin != null);
  if (late) return { kind: "late", text: `늦음 ${late.lateMin}분` };
  if (l.stops.some((s) => s.status === "failed" && !isCancelled(s.failReason))) return { kind: "fail", text: "못 내림" };
  if (l.stops.some((s) => s.doneAuto)) return { kind: "auto", text: "자동 완료" };
  return { kind: "ok", text: "정상" };
}

/** last: 그 기사님의 그날 마지막 운행 (끝나면 퇴근) */
export function boardLine(l: LinkLike, now: number, last = false): BoardLine {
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
    where: whereText(l, now, last),
    status: boardStatus(l, now, last),
  };
}

// ── 관리자 모드 오른쪽 [고객 문자] 탭 (2026-12-11) ──

/** sent 보냄, mock 모의 발송, fail 못 보냄, optout 수신거부라 안 보냄, nonum 받는 번호 없음(010 아님) */
export type MsgState = "sent" | "mock" | "fail" | "optout" | "nonum";
export const MSG_STATE_LABEL: Record<MsgState, string> = { sent: "보냄", mock: "모의", fail: "못 보냄", optout: "수신거부라 안 보냄", nonum: "번호 없음" };

/** 문자 기록(deliver 결과)의 상태 */
export function messageState(m: Pick<OfficeMessage, "channel" | "ok" | "result">): MsgState {
  const r = m.result ?? "";
  if (r.startsWith("수신거부")) return "optout";
  if (r.includes("받는 번호 없음")) return "nonum";
  if (!m.ok) return "fail";
  return m.channel === "mock" ? "mock" : "sent";
}

/** 받는 곳 글('○○ 담당자 010-****-1234') → 배송지 이름과 번호 끝자리 (없으면 null) */
export function messageTo(toLabel: string): { apt: string; tail: string | null } {
  const i = toLabel.lastIndexOf(" 담당자 ");
  const apt = (i < 0 ? toLabel : toLabel.slice(0, i)).trim();
  const digits = (i < 0 ? "" : toLabel.slice(i)).replace(/\D/g, "");
  return { apt: apt || "(배송지)", tail: digits.length >= 4 ? digits.slice(-4) : null };
}
