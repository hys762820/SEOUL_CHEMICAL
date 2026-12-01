"use client";

import { useActionState } from "react";
import type { ActionState } from "../_lib/actions";
import { saveCostAction } from "../_lib/cost-actions";

const inputClass = "h-8 w-32 rounded-md border border-line bg-white px-2 text-right text-[13px] text-ink";

/** 원가(톤당, 부가세 제외), 검토 단가, 메모를 넣는다. suggestedCost 는 같은 품목의 마지막 원가로, 저장해야 반영된다. */
export function CostForm({
  noticeId,
  cost,
  reviewPrice,
  memo,
  suggestedCost,
}: {
  noticeId: number;
  cost: number | null;
  reviewPrice: number | null;
  memo: string | null;
  suggestedCost: number | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveCostAction, null);
  const prefilled = cost === null && suggestedCost !== null;

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={noticeId} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-1.5 text-[13px] text-muted">
          원가
          <input name="cost" inputMode="numeric" defaultValue={cost ?? suggestedCost ?? ""} aria-label="원가(톤당, 부가세 제외)" className={inputClass} />원
        </label>
        <label className="flex items-center gap-1.5 text-[13px] text-muted">
          검토 단가(선택)
          <input name="review_price" inputMode="numeric" defaultValue={reviewPrice ?? ""} aria-label="검토 단가(톤당, 부가세 제외)" className={inputClass} />원
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input name="memo" defaultValue={memo ?? ""} maxLength={500} placeholder="메모(예: 운반비 포함)" aria-label="원가 메모" className="h-8 min-w-0 flex-1 rounded-md border border-line bg-white px-2 text-[13px] text-ink" />
        <button type="submit" disabled={pending} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60">
          {pending ? "저장 중…" : "저장"}
        </button>
        {state && (
          <span role="status" className={`text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
            {state.message}
          </span>
        )}
      </div>
      <p className="text-[12px] text-faint">
        모두 톤당 금액이고 부가세를 뺀 값입니다. 검토 단가는 이익을 미리 따져 보는 칸이며 실제 투찰 금액의 기록이 아닙니다.
        {prefilled && " 원가 칸에는 같은 품목에서 마지막으로 넣은 값을 채워 두었습니다. 저장해야 반영됩니다."}
      </p>
    </form>
  );
}
