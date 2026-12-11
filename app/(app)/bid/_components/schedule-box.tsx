import { daysUntil } from "../_lib/format";
import { formatDateTime } from "@/lib/shared/date-format";
import type { NoticeRow } from "../_lib/queries";

type Step = { label: string; at: string; note?: string };

/**
 * 일정 상자. 공고의 날짜를 시간 순서대로 세로 줄에 늘어놓는다.
 * 지난 일정은 '완료', 다음 일정은 빨간 점, 남은 일정은 D-day 로 보여 준다. 날짜가 없는 일정은 뺀다.
 */
export function ScheduleBox({ notice, now }: { notice: Pick<NoticeRow, "notice_at" | "bid_begin_at" | "qualify_deadline" | "bid_close_at" | "open_at" | "notice_kind">; now: Date }) {
  const all: Array<{ label: string; at: string | null; note?: string }> = [
    { label: "공고", at: notice.notice_at },
    { label: "입찰 개시", at: notice.bid_begin_at },
    { label: "참가자격 등록 마감", at: notice.qualify_deadline, note: "이때까지 나라장터에 입찰참가자격이 등록돼 있어야 합니다." },
    { label: "입찰 마감", at: notice.bid_close_at },
    { label: "개찰", at: notice.open_at },
  ];
  const steps = all.filter((step): step is Step => !!step.at).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (steps.length === 0) return <p className="text-body text-faint">일정 정보가 없습니다.</p>;

  const cancelled = notice.notice_kind === "취소공고";
  const nextIndex = cancelled ? -1 : steps.findIndex((step) => Date.parse(step.at) >= now.getTime());
  const pill = "rounded-full px-2 py-px text-sub font-bold whitespace-nowrap";

  return (
    <ol className="isolate rounded-card border border-line px-3.5 py-3">
      {steps.map((step, index) => {
        const done = Date.parse(step.at) < now.getTime();
        const next = index === nextIndex;
        const days = daysUntil(step.at, now);
        const last = index === steps.length - 1;
        return (
          <li key={step.label} className={`relative grid grid-cols-[14px_minmax(0,1fr)_auto] items-start gap-2.5 ${last ? "" : "pb-3"}`}>
            {!last && <span aria-hidden className="absolute top-3.5 bottom-[-2px] left-[6px] w-0.5 bg-line" />}
            <span
              aria-hidden
              className={`relative z-10 mt-1 h-3 w-3 rounded-full border-2 ${
                next ? "border-red-700 bg-red-700 ring-[3px] ring-red-50" : done ? "border-emerald-700 bg-emerald-700" : "border-line bg-white"
              }`}
            />
            <div>
              <div className={`text-body ${next ? "font-bold text-ink" : done ? "text-faint" : "text-muted"}`}>{step.label}</div>
              <div className={`text-body ${done ? "text-faint" : "font-bold text-ink"}`}>{formatDateTime(step.at)}</div>
              {step.note && !done && <div className="mt-0.5 text-sub text-muted">{step.note}</div>}
            </div>
            {cancelled ? (
              <span className={`${pill} bg-line-soft text-faint`}>취소</span>
            ) : done ? (
              <span className={`${pill} bg-emerald-50 text-emerald-800`}>완료</span>
            ) : (
              <span className={`${pill} ${next || (days !== null && days <= 2) ? "bg-red-50 text-red-700" : "bg-brand-sky-pale text-brand-navy"}`}>{days === 0 ? "오늘" : `D-${days}`}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
