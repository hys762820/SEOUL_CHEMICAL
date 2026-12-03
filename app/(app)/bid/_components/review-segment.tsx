"use client";

import { startTransition, useActionState } from "react";
import { setReviewAction, type ActionState } from "../_lib/actions";
import { REVIEW_STATUSES, type ReviewStatus } from "../_lib/format";

/** 옆 상세 패널에서 쓰는 검토 상태 단추 줄. 누르면 바로 저장한다. 메모는 바꾸지 않는다. */
export function ReviewSegment({ id, status }: { id: number; status: ReviewStatus }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(setReviewAction, null);

  return (
    <div>
      <div role="group" aria-label="검토 상태" className="grid auto-cols-fr grid-flow-col overflow-hidden rounded-lg border border-line">
        {REVIEW_STATUSES.map((s, index) => (
          <button
            key={s.value}
            type="button"
            aria-pressed={s.value === status}
            disabled={pending}
            onClick={() => {
              if (s.value === status) return;
              const formData = new FormData();
              formData.set("id", String(id));
              formData.set("status", s.value);
              startTransition(() => action(formData));
            }}
            className={`px-1 py-1.5 text-[12.5px] font-bold disabled:opacity-60 ${index > 0 ? "border-l border-line" : ""} ${
              s.value === status ? "bg-brand-navy text-white" : "bg-white text-muted hover:text-brand-navy"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      {state && !state.ok && <p className="mt-1 text-[12px] font-semibold text-red-700">{state.message}</p>}
    </div>
  );
}
