import { isDesignationField } from "./designation-view";
import { isHazmatField } from "./hazmat-view";

export const reviewStatuses = ["검토 중", "조치 필요", "조치 완료", "해당 없음", "재검토"];
export type ReviewTarget = "change" | "notice" | "overseas";
export type ReviewSignal = {
  target: ReviewTarget;
  due?: string | null;
  comment?: boolean;
  excluded?: boolean;
  canceled?: boolean;
  direct?: boolean;
  field?: string;
  corrected?: boolean;
};
export type Priority = { level: "긴급" | "중요" | "일반" | "참고"; reason: string; order: number; days: number };

export function priority(s: ReviewSignal, today: string): Priority {
  const days = s.due && /^\d{4}-\d{2}-\d{2}$/.test(s.due) && Number.isFinite(Date.parse(s.due)) &&
    new Date(s.due).toISOString().slice(0, 10) === s.due ? (Date.parse(s.due) - Date.parse(today)) / 86400000 : Infinity;
  const result = (level: Priority["level"], reason: string, order: number) => ({ level, reason, order, days });
  if (s.excluded) return result("참고", "참고 문서 또는 비해당", 3);
  if (s.canceled) return { ...result("중요", "취소·철회 확인", 1), days: Infinity };
  const comment = s.target === "notice" || s.comment;
  const dateLabel = comment ? "의견 마감" : "시행·적용";
  if (days >= 0 && days <= 7) return result("긴급", dateLabel + (days === 0 ? " 오늘" : " D-" + days), 0);
  if (s.corrected) return result("중요", "공고·기한 변경 확인", 1);
  if (comment && days < 0) return result("일반", "마감 경과 · 후속 공고 확인", 2);
  if (s.field && (isDesignationField(s.field) || isHazmatField(s.field))) return result("중요", "지정·분류 변경 확인", 1);
  if (comment && days === Infinity) return result("중요", "마감일 원문 확인", 1);
  if (days > 7 && days <= 30) return result("중요", dateLabel + " D-" + days, 1);
  if (s.direct) return result("중요", "직접 연결된 품목 검토", 1);
  return result("일반", "적용 범위 확인", 2);
}

export function comparePriority(a: Priority, b: Priority) {
  const upcoming = (p: Priority) => p.days >= 0 ? p.days : Infinity;
  const left = upcoming(a);
  const right = upcoming(b);
  return a.order - b.order || (left === right ? 0 : left - right);
}
