"use client";

import { startTransition, useActionState } from "react";
import { setReviewAction, type ActionState } from "../_lib/actions";
import { REVIEW_STATUSES, type ReviewStatus } from "../_lib/format";

const selectClass = "h-8 rounded-md border border-line bg-white px-2 text-[13px] text-ink disabled:opacity-60";

/** 목록에서 쓰는 검토 상태 선택. 고르면 바로 저장한다. */
export function ReviewSelect({ id, status }: { id: number; status: ReviewStatus }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setReviewAction, null);

  return (
    <span className="inline-flex items-center gap-1.5">
      <select
        aria-label="검토 상태"
        defaultValue={status}
        disabled={pending}
        className={selectClass}
        onChange={(event) => {
          const formData = new FormData();
          formData.set("id", String(id));
          formData.set("status", event.target.value);
          startTransition(() => action(formData));
        }}
      >
        {REVIEW_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
      {state && !state.ok && <span className="text-[12px] font-semibold text-red-700">{state.message}</span>}
    </span>
  );
}

/** 상세 화면에서 쓰는 검토 상태와 메모 입력 */
export function ReviewForm({ id, status, memo }: { id: number; status: ReviewStatus; memo: string | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setReviewAction, null);

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-[13px] text-muted">
        검토 상태
        <select name="status" defaultValue={status} disabled={pending} className={selectClass}>
          {REVIEW_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[13px] text-muted">
        메모
        <textarea
          name="memo"
          defaultValue={memo ?? ""}
          rows={3}
          maxLength={1000}
          placeholder="예: 지역 제한으로 참여 불가"
          className="rounded-md border border-line bg-white px-2 py-1.5 text-[13.5px] text-ink"
        />
      </label>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="h-8 rounded-md bg-brand-navy px-3 text-[13px] font-bold text-white hover:bg-brand-navy-hover disabled:opacity-60">
          {pending ? "저장 중…" : "저장"}
        </button>
        {state && (
          <span role="status" className={`text-[12.5px] ${state.ok ? "text-muted" : "font-semibold text-red-700"}`}>
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}
