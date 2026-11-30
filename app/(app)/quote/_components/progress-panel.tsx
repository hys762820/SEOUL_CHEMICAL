"use client";

// 저장한 접수의 진행 상태를 확인하고 반영한다. 접수 이력 상세와 견적서 화면에서 쓴다.

import { useState, useTransition } from "react";
import { changeProgressAction } from "../_lib/history-actions";
import { PROGRESS_CHANGES, type ProgressChange } from "../_lib/progress";
import { buttonClass, primaryButtonClass } from "./fields";

export function ProgressPanel({
  receiptId,
  label,
  isQuoted,
  isOrdered,
}: {
  receiptId: number;
  /** 여러 접수를 함께 보여 줄 때 어느 접수인지 알리는 말 */
  label?: string;
  isQuoted: boolean;
  isOrdered: boolean;
}) {
  const [saving, startSaving] = useTransition();
  const [message, setMessage] = useState("");

  function change(next: ProgressChange) {
    if (saving || !window.confirm(`${label ? `${label}\n` : ""}${PROGRESS_CHANGES[next].confirm}`)) return;
    setMessage("");
    startSaving(async () => {
      try {
        const result = await changeProgressAction(receiptId, next);
        setMessage(result.ok ? "" : result.message);
      } catch {
        setMessage("저장 요청에 실패했습니다.");
      }
    });
  }

  const summary = isOrdered ? "발주 확정" : isQuoted ? "발송 완료 · 발주 대기" : "발송 전";

  return (
    <section aria-label={`${label ?? ""} 진행 상태`} className="rounded-xl border border-line-soft p-3">
      <p className="mb-2 text-[12.5px] font-semibold text-muted">
        {label ?? "진행 상태"} · <strong className="text-brand-navy">{saving ? "저장 중" : summary}</strong>
      </p>
      <ol className="grid grid-cols-1 gap-2 min-[640px]:grid-cols-2">
        <Step
          number={1}
          title="견적 발송"
          done={isQuoted}
          waiting="거래처에 보냈는지 확인하세요."
          action="발송 완료로 표시"
          disabled={saving}
          // 발주를 먼저 취소해야 발송을 취소할 수 있다.
          undoBlocked={isOrdered ? "발주 확정을 먼저 취소하세요." : ""}
          onDone={() => change("sent")}
          onUndo={() => change("unsent")}
        />
        <Step
          number={2}
          title="발주 확정"
          done={isOrdered}
          waiting={isQuoted ? "거래처의 발주를 확인하세요." : "견적 발송 후에 표시할 수 있습니다."}
          action="발주 확정으로 표시"
          disabled={saving}
          actionBlocked={!isQuoted}
          onDone={() => change("ordered")}
          onUndo={() => change("unordered")}
        />
      </ol>
      {isOrdered && !isQuoted && (
        <p className="mt-2 text-[12.5px] font-semibold text-[#7a5200]">발송 기록 없이 발주로 저장된 접수입니다. 발송 여부를 확인하세요.</p>
      )}
      {message && (
        <p role="alert" className="mt-2 text-[12.5px] text-red-700">
          {message}
        </p>
      )}
    </section>
  );
}

function Step({
  number,
  title,
  done,
  waiting,
  action,
  disabled,
  actionBlocked = false,
  undoBlocked = "",
  onDone,
  onUndo,
}: {
  number: number;
  title: string;
  done: boolean;
  waiting: string;
  action: string;
  disabled: boolean;
  actionBlocked?: boolean;
  undoBlocked?: string;
  onDone: () => void;
  onUndo: () => void;
}) {
  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2.5 ${done ? "border-brand-sky bg-brand-sky-pale" : "border-line"}`}>
      <span
        aria-hidden
        className={`grid size-7 flex-none place-items-center rounded-full text-[13px] font-extrabold ${done ? "bg-brand-navy text-white" : "bg-[#f1f3f7] text-muted"}`}
      >
        {done ? "✓" : number}
      </span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="block font-bold">
          {title}
          {done && " 완료"}
        </span>
        <span className="block text-[12px] text-faint">{done ? undoBlocked : waiting}</span>
      </span>
      {done ? (
        <button type="button" className={buttonClass} disabled={disabled || undoBlocked !== ""} onClick={onUndo}>
          {title} 취소
        </button>
      ) : (
        <button type="button" className={primaryButtonClass} disabled={disabled || actionBlocked} onClick={onDone}>
          {action}
        </button>
      )}
    </li>
  );
}
