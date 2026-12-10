import Link from "next/link";
import { Panel } from "@/app/(app)/page-frame";
import { readAlertsAction } from "../_lib/alert-actions";
import { ALERT_LABELS, type AlertRow } from "../_lib/alerts";
import { formatDate, formatDateTime } from "../_lib/format";
import { ActionButton } from "./action-button";

/** 확인하지 않은 알림. 밖으로 보내지 않는 모의 발송이다. */
export function AlertPanel({ rows, total }: { rows: AlertRow[]; total: number }) {
  if (total === 0) return null;
  return (
    <Panel>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="text-[14px] font-bold text-ink">알림 {total}건</h2>
        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[12px] font-bold text-amber-800 whitespace-nowrap">모의 발송</span>
        <span className="text-[12.5px] text-muted">메일·문자로는 보내지 않고 이 화면에만 보여 줍니다.</span>
        <span className="ml-auto">
          <ActionButton action={readAlertsAction} fields={{}} label="모두 확인" pendingLabel="저장 중…" />
        </span>
      </div>
      <ul className="divide-y divide-line-soft">
        {rows.map((row) => (
          <li key={row.id} className="py-2 text-[13.5px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`rounded px-1.5 py-0.5 text-[12px] font-bold ${row.kind === "new" ? "bg-brand-sky-pale text-brand-navy" : "bg-red-50 text-red-700"}`}>{ALERT_LABELS[row.kind]}</span>
            {row.notice ? (
              <Link href={`/bid/detail?id=${row.notice.id}`} className="font-semibold text-brand-navy hover:underline">
                {row.notice.notice_name}
              </Link>
            ) : (
              <span className="text-faint">지워진 공고</span>
            )}
            <span className="text-[12.5px] text-muted">
              {row.notice?.demand_inst_name ?? "-"} · 마감 {formatDate(row.notice?.bid_close_at ?? null)} · 알림 {formatDateTime(row.created_at)}
            </span>
            <span className="ml-auto">
              <ActionButton action={readAlertsAction} fields={{ id: row.id }} label="확인" pendingLabel="…" />
            </span>
            </div>
            {row.conditions.length > 0 && (
              <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
                {row.conditions.map((condition) => (
                  <div key={condition.label} className="flex gap-1">
                    <dt className="text-faint">{condition.label}</dt>
                    <dd className="font-semibold text-ink">{condition.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {row.notice && !row.summarized && <p className="mt-1 text-[12px] text-faint">공고서 요약 전이라 조달청이 준 값만 보입니다.</p>}
          </li>
        ))}
      </ul>
      {total > rows.length && <p className="mt-2 text-[12.5px] text-muted">최근 {rows.length}건만 보입니다. 확인하면 다음 알림이 올라옵니다.</p>}
    </Panel>
  );
}
