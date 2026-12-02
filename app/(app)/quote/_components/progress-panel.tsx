"use client";

// 견적서를 거래처에 보냈는지(견적서 발송), 거래처가 발주했는지(발주 확정) 체크하는 칸.
// 입력 화면은 ProgressChecks, 저장한 접수(이력, 상세, 견적서)는 바로 저장하는 SavedProgress 를 쓴다.

import { useOptimistic, useTransition } from "react";
import { changeProgressAction } from "../_lib/history-actions";
import { PROGRESS_CHANGES, PROGRESS_LABEL, type ProgressChange } from "../_lib/progress";

type Progress = { isQuoted: boolean; isOrdered: boolean };

type Look = {
  /** 여러 접수가 함께 보일 때 화면 낭독기에 알려 줄 접수 이름 */
  subject?: string;
  /** 좁은 표 칸에서는 이름을 줄여 한 줄에 놓는다. */
  compact?: boolean;
};

export function ProgressChecks({
  isQuoted,
  isOrdered,
  onChange,
  disabled = false,
  subject,
  compact = false,
}: Progress & Look & { onChange: (change: ProgressChange) => void; disabled?: boolean }) {
  const box = (label: (typeof PROGRESS_LABEL)[keyof typeof PROGRESS_LABEL], checked: boolean, on: ProgressChange, off: ProgressChange) => (
    <label title={label.help} className="flex cursor-pointer items-center gap-1.5 font-semibold whitespace-nowrap text-ink">
      <input
        type="checkbox"
        className="size-4 flex-none cursor-pointer accent-brand-navy disabled:cursor-default"
        checked={checked}
        disabled={disabled}
        aria-label={subject ? `${subject} ${label.name}` : label.name}
        onChange={(e) => onChange(e.target.checked ? on : off)}
      />
      {compact ? label.short : label.name}
    </label>
  );

  return (
    <span className={compact ? "inline-flex items-center gap-x-2 text-[12px] leading-[20px]" : "inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]"}>
      {box(PROGRESS_LABEL.quoted, isQuoted, "sent", "unsent")}
      {box(PROGRESS_LABEL.ordered, isOrdered, "ordered", "unordered")}
    </span>
  );
}

/** 저장한 접수의 체크. 한 번 확인한 뒤 바로 저장한다. */
export function SavedProgress({ receiptId, quoteNo, isQuoted, isOrdered, compact }: Progress & { receiptId: number; quoteNo: string; compact?: boolean }) {
  const [saving, startSaving] = useTransition();
  // 저장하는 동안에도 누른 모습이 보이게 한다. 실패하면 원래 값으로 돌아간다.
  const [shown, setShown] = useOptimistic<Progress>({ isQuoted, isOrdered });

  function change(next: ProgressChange) {
    const { set, confirm } = PROGRESS_CHANGES[next];
    if (saving || !window.confirm(`견적번호 ${quoteNo}\n${confirm}`)) return;
    startSaving(async () => {
      setShown({ isQuoted: set.is_quoted ?? isQuoted, isOrdered: set.is_ordered ?? isOrdered });
      try {
        const result = await changeProgressAction(receiptId, next);
        if (!result.ok) window.alert(result.message);
      } catch {
        window.alert("저장 요청에 실패했습니다.");
      }
    });
  }

  return <ProgressChecks {...shown} compact={compact} subject={quoteNo} disabled={saving} onChange={change} />;
}
