"use client";

import { NOTICE_ERROR } from "@/lib/shared/notice-style";
import { WarnIcon } from "@/lib/shared/ui/warn-icon";
import { buttonClass } from "@/lib/shared/button-style";
import { startTransition, useActionState } from "react";
import { setReviewAction, type ActionState } from "../_lib/actions";
import { REVIEW_STATUSES, type ReviewStatus } from "../_lib/format";

const selectClass = "h-8 rounded-md border border-line bg-white px-2 text-body text-ink disabled:opacity-60";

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
      {state && !state.ok && (
        <span className={NOTICE_ERROR}>
          <WarnIcon />
          <span>{state.message}</span>
        </span>
      )}
    </span>
  );
}

/** 상세 화면에서 쓰는 검토 상태와 메모 입력 */
export function ReviewForm({ id, status, memo }: { id: number; status: ReviewStatus; memo: string | null }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setReviewAction, null);

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="flex items-center gap-2 text-body text-muted">
        검토 상태
        <select name="status" defaultValue={status} disabled={pending} className={selectClass}>
          {REVIEW_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-body text-muted">
        메모
        <textarea
          name="memo"
          defaultValue={memo ?? ""}
          rows={3}
          maxLength={1000}
          placeholder="예: 지역 제한으로 참여 불가"
          className="rounded-md border border-line bg-white px-2 py-1.5 text-body text-ink"
        />
      </label>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className={buttonClass("md", "primary")}>
          {pending ? "저장 중…" : "저장"}
        </button>
        {state && (
          <span role="status" className={state.ok ? "text-body text-muted" : NOTICE_ERROR}>
            {!state.ok && <WarnIcon />}
            <span>{state.message}</span>
          </span>
        )}
      </div>
    </form>
  );
}
